using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Text.Json;

// The isolated launcher runs a copy of this apphost named ChatGPT.exe. Never activate the Store app.
if (args.Any(a => a.StartsWith("--user-data-dir=")))
{
    if (args.Contains("--forward"))
    {
        await Task.Delay(400);
        return;
    }
    if (args.Contains("--listen") || args.Contains("--remote-debugging-port=0"))
    {
        if (!args.Contains("--listen") && !args.Contains("--remote-debugging-address=127.0.0.1"))
            throw new Exception("Missing loopback restriction");
        await Task.Delay(600);
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        string directory = args.Single(a => a.StartsWith("--user-data-dir="))["--user-data-dir=".Length..];
        File.WriteAllText(Path.Combine(directory, "DevToolsActivePort"), ((IPEndPoint)listener.LocalEndpoint).Port.ToString());
        await Task.Delay(TimeSpan.FromSeconds(45));
    }
    else await Task.Delay(TimeSpan.FromSeconds(45));
    return;
}

using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(50));
var stop = timeout.Token;
var root = Directory.CreateTempSubdirectory("prism-launch-");
string client = root.CreateSubdirectory("client").FullName;
string exe = Path.Combine(client, "ChatGPT.exe");
string profile = root.CreateSubdirectory("electron").FullName;
var children = new List<Process>();

Process Spawn(params string[] options)
{
    var start = new ProcessStartInfo(exe) { UseShellExecute = false, CreateNoWindow = true };
    foreach (string option in options) start.ArgumentList.Add(option);
    start.ArgumentList.Add("--user-data-dir=" + profile);
    var child = Process.Start(start)!;
    children.Add(child);
    return child;
}

static void Check(bool condition, string test)
{
    if (!condition) throw new Exception(test);
    Console.WriteLine("PASS " + test);
}

try
{
    var queued = new TaskCompletionSource<DockPreferences.Reply>();
    int submissions = 0;
    var requests = new DockPreferences.Requests((request, _) =>
    {
        submissions++;
        return queued.Task;
    }, stop);
    var target = new Uri("ws://127.0.0.1/devtools/page/main");
    var another = new Uri("ws://127.0.0.1/devtools/page/another");
    string id = Guid.NewGuid().ToString("D");
    var message = JsonSerializer.SerializeToElement(new { id, patch = new { desktopPets = false } });
    Check(requests.CanSubmit(target, id) && requests.FindReply(target, id) is null,
        "Dock can accept a repeated request after page verification disconnects");
    requests.Submit(target, id, message);
    Check(!requests.CanSubmit(target, id) && !requests.CanSubmit(another, id) && requests.FindReply(target, id) is null,
        "Dock serializes accepted requests across a debugger disconnect");
    var reply = new DockPreferences.Reply(id);
    queued.SetResult(reply);
    Check(!requests.CanSubmit(target, id) && requests.CanSubmit(another, id) && submissions == 1 &&
        await requests.FindReply(target, id)! == reply && await requests.FindReply(target, id)! == reply &&
        requests.FindReply(another, id) is null, "Dock replays a lost acknowledgment only to the original debugger page");

    if (Environment.GetEnvironmentVariable("PRISM_WINDOWS_PLUGIN") is { Length: > 0 })
    {
        string file = Path.Combine(root.FullName, "PrismChatGPTWindows", "preferences.json");
        await using var dock = new DockPreferences(file);
        Task<DockPreferences.Reply> Patch(object patch, CancellationToken? cancellation = null) => dock.SubmitAsync(
            JsonSerializer.SerializeToElement(new { id = Guid.NewGuid(), patch }), cancellation ?? stop);
        var blocked = await Patch(new { command = "enable_prism" });
        var invalid = await Patch(new { ambientGlow = 12 });
        Check(blocked.structuredContent is null && invalid.structuredContent is null && !File.Exists(file),
            "Dock rejects unknown fields and invalid values");
        var read = await dock.SubmitAsync(
            JsonSerializer.SerializeToElement(new { id = Guid.NewGuid(), patch = (object?)null }), stop);
        Check(read.structuredContent?.GetProperty("state").GetProperty("ambientGlow").GetInt32() == 35 && File.Exists(file),
            "Dock initializes a missing preferences file with defaults through MCP");
        string packagedNode = Path.Combine(AppContext.BaseDirectory, "marketplace", "plugins", "prism", "runtime", "node.exe");
        var nodes = Process.GetProcessesByName("node");
        using var session = nodes.Single(process =>
        {
            try { return string.Equals(process.MainModule?.FileName, packagedNode, StringComparison.OrdinalIgnoreCase); }
            catch (Exception error) when (error is System.ComponentModel.Win32Exception or InvalidOperationException) { return false; }
        });
        foreach (var node in nodes) if (node != session) node.Dispose();
        var saved = await Patch(new { ambientGlow = 70, rosterSlots = new { w = false } });
        Check(!session.HasExited, "Dock reuses the initialized MCP server between edits");
        Check(saved.structuredContent?.GetProperty("state").GetProperty("ambientGlow").GetInt32() == 70 &&
            File.Exists(file), "Dock writes through the packaged MCP server");
        var themeSave = Patch(new { theme = "crystal" });
        while (!themeSave.IsCompleted)
        {
            using var state = JsonDocument.Parse(await File.ReadAllTextAsync(file, stop));
            if (state.RootElement.TryGetProperty("hostAppearanceRequest", out var request))
            {
                var response = new { requestId = request.GetProperty("id").GetString(), status = "applied" };
                await File.WriteAllTextAsync(Path.Combine(Path.GetDirectoryName(file)!, "host-appearance.json"),
                    JsonSerializer.Serialize(response), stop);
                break;
            }
            await Task.Delay(30, stop);
        }
        var themed = await themeSave;
        Check(themed.structuredContent?.GetProperty("hostAppearance").GetString() == "applied" &&
            themed.structuredContent.Value.GetProperty("state").GetProperty("ambientGlow").GetInt32() == 70,
            "Dock accepts appearance acknowledgment and preserves previous settings");

        string lockPath = file + ".lock";
        Directory.CreateDirectory(lockPath);
        var delayed = Patch(new { theme = "obsidian" });
        try { await Task.Delay(TimeSpan.FromSeconds(7), stop); }
        finally { Directory.Delete(lockPath); }
        var appearanceUnavailable = await delayed;
        Check(appearanceUnavailable.structuredContent?.GetProperty("state").GetProperty("theme").GetString() == "obsidian" &&
            appearanceUnavailable.structuredContent?.GetProperty("hostAppearance").GetString() == "unavailable",
            "Dock reports a local save after lock contention and a missing appearance acknowledgment");

        using var stopping = CancellationTokenSource.CreateLinkedTokenSource(stop);
        var interrupted = Patch(new { theme = "warm" }, stopping.Token);
        while (!interrupted.IsCompleted)
        {
            using var state = JsonDocument.Parse(await File.ReadAllTextAsync(file, stop));
            if (state.RootElement.GetProperty("theme").GetString() == "warm") break;
            await Task.Delay(30, stop);
        }
        stopping.Cancel();
        Check((await interrupted).uncertain && session.HasExited,
            "Dock waits for the saving child to exit on stop and marks a missing result as uncertain");
        Check((await Patch(new { ambientGlow = 35 })).structuredContent?.GetProperty("state").GetProperty("theme").GetString() == "warm",
            "Dock can save again and preserves the state committed before interruption");
    }
    foreach (string file in Directory.GetFiles(AppContext.BaseDirectory, "LaunchTests.*"))
        File.Copy(file, Path.Combine(client, Path.GetFileName(file)));
    File.Copy(Path.Combine(client, "LaunchTests.exe"), exe);

    var renderer = Spawn("--type=renderer");
    using var cold = await WindowsClient.OpenAsync(root.FullName, stop);
    var main = Process.GetProcessById(cold.Pid);
    children.Add(main);
    Check(cold.Pid != renderer.Id && !renderer.HasExited, "cold start ignores Chromium children");
    using var reused = await WindowsClient.OpenAsync(root.FullName, stop);
    Check(reused.Pid == cold.Pid, "repeated launch reuses the listener owner");

    var forwarder = Spawn("--forward");
    using var forwarded = await WindowsClient.WaitForHostAsync(root.FullName, forwarder.Id, stop);
    Check(forwarder.HasExited && forwarded.Pid == main.Id, "transient forwarding PID resolves to sole host");
    using var afterExit = await WindowsClient.WaitForHostAsync(root.FullName, forwarder.Id, stop);
    Check(afterExit.Pid == main.Id, "already exited forwarding PID resolves to sole host");

    var second = Spawn("--hidden");
    try
    {
        using var unexpected = await WindowsClient.OpenAsync(root.FullName, stop);
        throw new Exception("Selected a host despite two main processes");
    }
    catch (HostException error) when (error.Message.Contains("多个 ChatGPT"))
    {
        Check(!main.HasExited && !second.HasExited, "ambiguous clients left untouched");
    }
    try
    {
        using var unexpected = await WindowsClient.WaitForHostAsync(root.FullName, main.Id, stop);
        throw new Exception("Attached during persistent activation conflict");
    }
    catch (HostException error) when (error.Message.Contains("多个 ChatGPT"))
    {
        Check(!main.HasExited && !second.HasExited, "persistent activation conflict stops without closing either client");
    }
    main.Kill();
    await main.WaitForExitAsync(stop);
    File.Delete(Path.Combine(root.FullName, "prism-client.pid"));
    try
    {
        LocalHost.StartWindows(root.FullName);
        throw new Exception("Started a second client");
    }
    catch (HostException error) when (error.Message.Contains("另一个入口"))
    {
        Check(!second.HasExited, "windowless competing client blocks final launch");
    }

    using var cancel = new CancellationTokenSource(400);
    try
    {
        using var unexpected = await WindowsClient.OpenAsync(root.FullName, cancel.Token);
        throw new Exception("Did not cancel startup");
    }
    catch (OperationCanceledException) when (cancel.IsCancellationRequested)
    {
        Check(!second.HasExited && !File.Exists(Path.Combine(root.FullName, "prism-client.pid")),
            "cancellation preserves pending process without a restart");
    }
    second.Kill();
    await second.WaitForExitAsync(stop);

    var pending = Spawn("--listen");
    using var attached = await WindowsClient.OpenAsync(root.FullName, stop);
    Check(attached.Pid == pending.Id, "startup waits for a windowless listener");
}
finally
{
    foreach (var child in children)
    {
        if (!child.HasExited) child.Kill();
        await child.WaitForExitAsync();
        child.Dispose();
    }
    // Windows may still be releasing the executable mapping after WaitForExitAsync.
    for (int attempt = 0; ; attempt++)
    {
        try { root.Delete(recursive: true); break; }
        catch (Exception error) when (attempt < 20 && error is IOException or UnauthorizedAccessException)
        {
            await Task.Delay(100);
        }
    }
}
