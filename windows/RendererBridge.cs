using System.Diagnostics;
using System.Net.WebSockets;
using System.Text.Json;
using static CdpTransport;

internal static class RendererBridge
{
    internal const string Root = "globalThis.__prismChatGptWindows";
    internal const string AppPage = "location.protocol === 'app:' && location.hostname === '-' && location.pathname === '/index.html'";

    public static async Task RunAsync(LocalHost host, string preferences, CancellationToken stop)
    {
        using var http = new HttpClient(new SocketsHttpHandler { UseProxy = false, AllowAutoRedirect = false, UseCookies = false })
            { Timeout = TimeSpan.FromSeconds(2), MaxResponseContentBufferSize = 256 * 1024 };
        int port = await WaitForEndpointAsync(host, stop);
        using var resource = typeof(RendererBridge).Assembly.GetManifestResourceStream("Prism.Windows.Renderer")
            ?? throw new HostException("Prism 安装缺少界面资源。");
        using var reader = new StreamReader(resource);
        string mount = $"(() => {{ if (!({AppPage}) || !document.body) return false;\n{reader.ReadToEnd()}\nreturn !!PrismWindowsBundle.mount(); }})()";
        using var startup = CancellationTokenSource.CreateLinkedTokenSource(stop);
        startup.CancelAfter(TimeSpan.FromSeconds(35));
        var activeStop = startup.Token;
        var appearance = new HostAppearance(preferences);
        using var requestStop = CancellationTokenSource.CreateLinkedTokenSource(stop);
        await using var dock = new DockPreferences(preferences);
        var requests = new DockPreferences.Requests(dock.SubmitAsync, requestStop.Token);
        var changed = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        using var watcher = WatchPreferences(preferences, () => Volatile.Read(ref changed).TrySetResult());

        bool Verified() => !host.Exited && host.VerifyProcess() && TcpListenerOwner.IsLoopbackOnly(port, host.Pid);

        try
        {
            while (!activeStop.IsCancellationRequested && Verified())
            {
                if (requests.Completion.IsCompleted) await dock.CloseIfIdleAsync();
                using var socket = new ClientWebSocket();
                socket.Options.Proxy = null;
                try
                {
                    var target = await FindPageAsync(http, port, activeStop);
                    if (target is not null && Verified())
                    {
                        using var connect = CancellationTokenSource.CreateLinkedTokenSource(activeStop);
                        connect.CancelAfter(TimeSpan.FromSeconds(2));
                        await socket.ConnectAsync(target, connect.Token);
                        var page = new Page(socket);
                        await page.ListenForDockAsync(activeStop);
                        var selection = Stopwatch.StartNew();
                        bool selectionChanged = false;
                        string? requestId = null;
                        async Task<bool> SameTargetAsync()
                        {
                            var selected = await FindPageAsync(http, port, activeStop);
                            selectionChanged = selected != target;
                            return !selectionChanged;
                        }
                        try
                        {
                            while (!activeStop.IsCancellationRequested && Verified())
                            {
                                if (selection.ElapsedMilliseconds >= 2000)
                                {
                                    if (!await SameTargetAsync()) break;
                                    selection.Restart();
                                }
                                // Never wait for a preference write in the polling loop. A theme save
                                // itself waits for ApplyAsync below to acknowledge the requested mode.
                                var completed = requests.FindReply(target, requestId);
                                var reply = completed is not null ? await completed : null;
                                if (requests.Completion.IsCompleted) await dock.CloseIfIdleAsync();
                                if (changed.Task.IsCompleted)
                                    Interlocked.Exchange(ref changed, new(TaskCreationOptions.RunContinuationsAsynchronously));
                                var snapshot = ReadSnapshot(preferences);
                                string exchange = $"api.dockRequest?.({JsonSerializer.Serialize(reply)}) ?? true";
                                var refreshed = await page.EvaluateAsync($"({AppPage}) && ((api) => api?.refresh({JsonSerializer.Serialize(snapshot)}) === true && ({exchange}))({Root})", activeStop);
                                bool mounted = refreshed.ValueKind is JsonValueKind.True or JsonValueKind.Object ||
                                    (await page.EvaluateAsync(mount, activeStop)).ValueKind == JsonValueKind.True;
                                requestId = refreshed.ValueKind == JsonValueKind.Object ? GetString(refreshed, "id") : null;
                                if (Guid.TryParseExact(requestId, "D", out _) && requests.CanSubmit(target, requestId!) && Verified())
                                {
                                    if (!await SameTargetAsync()) break;
                                    selection.Restart();
                                    if (Verified()) requests.Submit(target, requestId!, refreshed);
                                }
                                if (mounted && activeStop == startup.Token)
                                {
                                    activeStop.ThrowIfCancellationRequested();
                                    startup.CancelAfter(Timeout.InfiniteTimeSpan);
                                    activeStop = stop;
                                }
                                if (mounted && snapshot is { } settings) await appearance.ApplyAsync(page, settings, activeStop);
                                // Notifications only shorten the heartbeat. Every wake still goes
                                // through process, page, snapshot and request validation above.
                                var heartbeat = Task.Delay(500, activeStop);
                                var pending = requests.Completion;
                                if (pending.IsCompleted && requests.FindReply(target, requestId) is null)
                                    await Task.WhenAny(heartbeat, changed.Task, page.Activity);
                                else
                                    await Task.WhenAny(heartbeat, changed.Task, page.Activity, pending);
                            }
                        }
                        finally
                        {
                            if ((selectionChanged || activeStop.IsCancellationRequested) && socket.State == WebSocketState.Open && Verified())
                            {
                                try { await page.EvaluateAsync($"({AppPage}) && {Root}?.dispose()"); }
                                catch (Exception error) when (IsTransient(error)) { }
                            }
                        }
                    }
                }
                catch (Exception error) when (IsTransient(error)) { activeStop.ThrowIfCancellationRequested(); }
                await Task.Delay(500, activeStop);
            }
            activeStop.ThrowIfCancellationRequested();
        }
        catch (OperationCanceledException) when (activeStop == startup.Token && startup.IsCancellationRequested && !stop.IsCancellationRequested)
        {
            throw new HostException("Prism 无法识别当前 ChatGPT 窗口。请完全退出 ChatGPT，再打开 ChatGPT + Prism。");
        }
        finally
        {
            requestStop.Cancel();
            await requests.Completion;
        }
    }

    private static FileSystemWatcher? WatchPreferences(string filename, Action notify)
    {
        FileSystemWatcher? watcher = null;
        try
        {
            var directory = Path.GetDirectoryName(filename)!;
            Directory.CreateDirectory(directory);
            watcher = new FileSystemWatcher(directory, Path.GetFileName(filename));
            watcher.Renamed += (_, _) => notify();
            watcher.Created += (_, _) => notify();
            watcher.Changed += (_, _) => notify();
            watcher.Deleted += (_, _) => notify();
            watcher.EnableRaisingEvents = true;
            return watcher;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException)
        {
            watcher?.Dispose();
            return null;
        }
    }

    private static JsonElement? ReadSnapshot(string filename)
    {
        try
        {
            using var file = new FileStream(filename, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            if (file.Length is <= 0 or > 65_536) return null;
            using var value = JsonDocument.Parse(file, new JsonDocumentOptions { MaxDepth = 6 });
            return value.RootElement.ValueKind == JsonValueKind.Object ? value.RootElement.Clone() : null;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException) { return null; }
    }
}
