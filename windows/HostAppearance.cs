using System.Text.Json;
using static CdpTransport;

internal sealed class HostAppearance(string preferences)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly string filename = Path.Combine(Path.GetDirectoryName(preferences)!, "host-appearance.json");
    private record State(string? OriginalMode = null, string? RequestId = null, string? Status = null);
    private State? state;

    public async Task ApplyAsync(Page page, JsonElement snapshot, CancellationToken stop)
    {
        if (!snapshot.TryGetProperty("hostAppearanceRequest", out var request) || request.ValueKind != JsonValueKind.Object ||
            GetString(request, "id") is not { } id || !Guid.TryParseExact(id, "D", out _) ||
            GetString(request, "mode") is not ("light" or "dark" or "restore") ||
            !request.TryGetProperty("expiresAt", out var deadline) || deadline.ValueKind != JsonValueKind.Number ||
            !deadline.TryGetInt64(out long expiresAt) || Expired(expiresAt)) return;

        state ??= Load();
        if (state.RequestId == id) return;

        string mode = GetString(request, "mode")!;
        bool restore = mode == "restore";
        string? target = restore ? state.OriginalMode : mode;
        if (target is null)
        {
            await SaveAsync(new State(RequestId: id, Status: "applied"), stop);
            return;
        }

        string? current = await ReadOrWriteAsync(page, stop);
        if (current is null)
        {
            await SaveAsync(state with { RequestId = id, Status = "failed" }, stop);
            return;
        }

        if (Expired(expiresAt)) return;
        if (!restore && state.OriginalMode is null)
            await SaveAsync(state with { OriginalMode = current }, stop);

        bool applied = current == target || await ReadOrWriteAsync(page, stop, target) == target;
        await SaveAsync(new State(restore && applied ? null : state.OriginalMode, id, applied ? "applied" : "failed"), stop);
    }

    private static bool Expired(long expiresAt) => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() >= expiresAt;

    private static bool IsMode(string? value) => value is "system" or "light" or "dark";

    private static async Task<string?> ReadOrWriteAsync(Page page, CancellationToken stop, string? mode = null)
    {
        string argument = mode is null ? "" : JsonSerializer.Serialize(mode);
        var result = await page.EvaluateAsync($"({RendererBridge.AppPage}) ? {RendererBridge.Root}?.hostAppearance({argument}) : null", stop, awaitPromise: true);
        string? selected = result.ValueKind == JsonValueKind.String ? result.GetString() : null;
        return IsMode(selected) ? selected : null;
    }

    private State Load()
    {
        try
        {
            using var input = new FileStream(filename, FileMode.Open, FileAccess.Read, FileShare.Read);
            if (input.Length > 4096 || JsonSerializer.Deserialize<State>(input, Json) is not { } loaded ||
                loaded.OriginalMode is { } original && !IsMode(original)) throw new JsonException("Invalid previous ChatGPT appearance.");
            return loaded;
        }
        catch (FileNotFoundException) { return new State(); }
    }

    private async Task SaveAsync(State next, CancellationToken stop)
    {
        string temp = filename + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            File.WriteAllText(temp, JsonSerializer.Serialize(next, Json));
            // Windows can briefly deny replacement while MCP reads the previous receipt.
            for (int attempt = 0; ; attempt++)
            {
                try
                {
                    File.Move(temp, filename, overwrite: true);
                    break;
                }
                catch (Exception error) when (error is UnauthorizedAccessException or IOException)
                {
                    if (attempt >= 4) throw new IOException("Cannot replace the host appearance receipt.", error);
                    await Task.Delay(10 << attempt, stop);
                }
            }
            state = next;
        }
        finally { File.Delete(temp); }
    }
}
