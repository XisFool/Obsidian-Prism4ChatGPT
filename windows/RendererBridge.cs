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

        bool Verified() => !host.Exited && host.VerifyProcess() && TcpListenerOwner.IsLoopbackOnly(port, host.Pid);

        try
        {
            while (!activeStop.IsCancellationRequested && Verified())
            {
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
                        var selection = Stopwatch.StartNew();
                        try
                        {
                            while (!activeStop.IsCancellationRequested && Verified())
                            {
                                if (selection.ElapsedMilliseconds >= 2000)
                                {
                                    if (await FindPageAsync(http, port, activeStop) != target) break;
                                    selection.Restart();
                                }
                                var snapshot = ReadSnapshot(preferences);
                                var refreshed = await page.EvaluateAsync($"({AppPage}) && {Root}?.refresh({JsonSerializer.Serialize(snapshot)}) === true", activeStop);
                                bool mounted = refreshed.ValueKind == JsonValueKind.True ||
                                    (await page.EvaluateAsync(mount, activeStop)).ValueKind == JsonValueKind.True;
                                if (mounted && activeStop == startup.Token)
                                {
                                    activeStop.ThrowIfCancellationRequested();
                                    startup.CancelAfter(Timeout.InfiniteTimeSpan);
                                    activeStop = stop;
                                }
                                if (mounted && snapshot is { } settings) await appearance.ApplyAsync(page, settings, activeStop);
                                await Task.Delay(500, activeStop);
                            }
                        }
                        finally
                        {
                            if (socket.State == WebSocketState.Open && Verified())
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
