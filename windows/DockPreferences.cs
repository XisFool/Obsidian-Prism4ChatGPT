using System.Diagnostics;
using System.Text;
using System.Text.Json;

// The page can only read preferences or submit a settings patch. The packaged MCP server owns validation,
// locking, migration and host appearance requests, just as it does for the Tavern.
internal sealed class DockPreferences(string preferences) : IAsyncDisposable
{
    private Process? server;
    private int nextId;
    private readonly Stopwatch idle = new();

    internal sealed record Reply(string id, JsonElement? structuredContent = null, bool uncertain = false);

    internal sealed class Requests(Func<JsonElement, CancellationToken, Task<Reply>> submit, CancellationToken stop)
    {
        private readonly Dictionary<(Uri Target, string Id), Task<Reply>> recent = new();
        private readonly Queue<(Uri Target, string Id)> order = new();
        public Task Completion { get; private set; } = Task.CompletedTask;

        public Task<Reply>? FindReply(Uri target, string? id) =>
            id is not null && recent.TryGetValue((target, id), out var reply) && reply.IsCompleted ? reply : null;

        public bool CanSubmit(Uri target, string id) => Completion.IsCompleted && !recent.ContainsKey((target, id));

        public void Submit(Uri target, string id, JsonElement request)
        {
            var key = (target, id);
            var pending = submit(request, stop);
            Completion = pending;
            recent.Add(key, pending);
            order.Enqueue(key);
            if (order.Count > 32) recent.Remove(order.Dequeue());
        }
    }

    // Requests serializes calls. Keep the initialized MCP connection for a burst of edits.
    internal async Task<Reply> SubmitAsync(JsonElement request, CancellationToken stop)
    {
        string? id = CdpTransport.GetString(request, "id");
        if (id is null || !Guid.TryParseExact(id, "D", out _) || request.GetRawText().Length > 2048 ||
            !request.TryGetProperty("patch", out var patch) || patch.ValueKind is not (JsonValueKind.Object or JsonValueKind.Null))
            return new Reply(id ?? "");

        bool read = patch.ValueKind == JsonValueKind.Null;
        var fields = new Dictionary<string, JsonElement>();
        if (!read)
        {
            foreach (var field in patch.EnumerateObject())
            {
                if (field.Name is not ("roster" or "rosterSlots" or "theme" or "reducedMotion" or "backgroundRipples" or
                    "desktopPets" or "ambientGlow" or "darkGlowRange" or "darkAuraStyle" or "accentTone" or "rippleStrength" or
                    "rippleTrigger" or "pointerAura" or "ignoreReducedMotion" or "targetFps") ||
                    !fields.TryAdd(field.Name, field.Value)) return new Reply(id);
            }
            if (fields.Count == 0) return new Reply(id);
            if (fields.ContainsKey("theme")) fields["syncHostAppearance"] = JsonSerializer.SerializeToElement(true);
        }

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(stop);
        // The save may spend about 12 seconds acquiring the file lock and writing before
        // the independently reported host appearance result is available (up to 6.5 seconds).
        timeout.CancelAfter(TimeSpan.FromSeconds(22));
        var token = timeout.Token;
        bool writeMayHaveStarted = false;
        bool reusable = false;
        try
        {
            token.ThrowIfCancellationRequested();
            if (server?.HasExited == true) await DisposeAsync();
            bool initialize = server is null;
            var child = server ??= StartServer();
            var input = child.StandardInput;
            async Task Send(object message) => await input.WriteLineAsync(JsonSerializer.Serialize(message).AsMemory(), token);
            async Task<JsonElement> Receive(int expected)
            {
                string? line = await child.StandardOutput.ReadLineAsync(token);
                if (line is null || line.Length > 65536) throw new IOException();
                using var document = JsonDocument.Parse(line);
                var response = document.RootElement;
                if (response.GetProperty("id").GetInt32() != expected || !response.TryGetProperty("result", out var result))
                    throw new IOException();
                return result.Clone();
            }
            if (initialize)
            {
                _ = child.StandardError.BaseStream.CopyToAsync(Stream.Null);
                await Send(new { jsonrpc = "2.0", id = ++nextId, method = "initialize", @params = new {
                    protocolVersion = "2025-11-25", capabilities = new { }, clientInfo = new { name = "PrismDock", version = "1" }
                } });
                await Receive(nextId);
                await Send(new { jsonrpc = "2.0", method = "notifications/initialized" });
            }
            writeMayHaveStarted = !read;
            await Send(new { jsonrpc = "2.0", id = ++nextId, method = "tools/call",
                @params = new { name = read ? "read_prism_preferences" : "save_prism_preferences", arguments = fields } });
            var saved = await Receive(nextId);
            reusable = true;
            idle.Restart();
            if (saved.TryGetProperty("isError", out var error) && error.ValueKind == JsonValueKind.True)
                return new Reply(id, uncertain: !read && saved.TryGetProperty("structuredContent", out var failure) &&
                    failure.ValueKind == JsonValueKind.Object && CdpTransport.GetString(failure, "reason") == "write-failed");
            if (saved.TryGetProperty("structuredContent", out var result) && result.TryGetProperty("state", out var state) &&
                state.ValueKind == JsonValueKind.Object)
                return new Reply(id, result);
        }
        catch (Exception error) when (error is IOException or OperationCanceledException or JsonException or
            System.ComponentModel.Win32Exception or InvalidOperationException or KeyNotFoundException or FormatException)
        {
            // If the transport failed after submission, the write may already be on disk.
        }
        finally
        {
            if (!reusable) await CloseAsync(false);
        }
        return new Reply(id, uncertain: writeMayHaveStarted);
    }

    private Process StartServer()
    {
        string plugin = Path.Combine(AppContext.BaseDirectory, "marketplace", "plugins", "prism");
        var info = new ProcessStartInfo(Path.Combine(plugin, "runtime", "node.exe"))
        {
            WorkingDirectory = plugin,
            UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardInputEncoding = new UTF8Encoding(false), StandardOutputEncoding = Encoding.UTF8,
        };
        info.ArgumentList.Add(Path.Combine(plugin, "dist", "server.cjs"));
        info.Environment["LOCALAPPDATA"] = Path.GetDirectoryName(Path.GetDirectoryName(preferences))!;
        info.Environment.Remove("NODE_OPTIONS");
        info.Environment.Remove("NODE_PATH");
        return Process.Start(info) ?? throw new IOException();
    }

    internal ValueTask CloseIfIdleAsync() => idle.Elapsed >= TimeSpan.FromSeconds(30) ? CloseAsync(true) : default;

    public ValueTask DisposeAsync() => CloseAsync(true);

    private async ValueTask CloseAsync(bool replied)
    {
        using var child = server;
        server = null;
        idle.Reset();
        if (child is null || child.HasExited) return;
        if (replied)
        {
            using var graceful = new CancellationTokenSource(TimeSpan.FromSeconds(1));
            try
            {
                child.StandardInput.Close();
                await child.WaitForExitAsync(graceful.Token);
                return;
            }
            catch (Exception error) when (error is IOException or InvalidOperationException or OperationCanceledException) { }
        }
        if (child.HasExited) return;
        try { child.Kill(); }
        catch (Exception error) when (error is InvalidOperationException or System.ComponentModel.Win32Exception) { }
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(2));
        try { await child.WaitForExitAsync(deadline.Token); }
        catch (Exception error) when (error is InvalidOperationException or OperationCanceledException) { }
    }
}
