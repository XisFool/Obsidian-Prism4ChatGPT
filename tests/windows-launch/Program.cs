using System.Diagnostics;
using System.Net;
using System.Net.Sockets;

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

using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(25));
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
