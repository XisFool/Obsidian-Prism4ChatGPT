using System.Diagnostics;
using System.Net.WebSockets;
using System.Text.Json;
using static CdpTransport;

internal static class RendererBridge
{
    private const string Root = "globalThis.__prismChatGptWindows";
    private const string AppPage = "location.protocol === 'app:' && location.hostname === '-' && location.pathname === '/index.html'";

    public static async Task RunAsync(LocalHost host, string preferences, CancellationToken stop)
    {
        using var http = new HttpClient(new SocketsHttpHandler { UseProxy = false, AllowAutoRedirect = false, UseCookies = false })
            { Timeout = TimeSpan.FromSeconds(2), MaxResponseContentBufferSize = 256 * 1024 };
        int port = await WaitForEndpointAsync(host, stop);
        using var resource = typeof(RendererBridge).Assembly.GetManifestResourceStream("Prism.Windows.Renderer")
            ?? throw new HostException("Prism 安装缺少界面资源。");
        using var reader = new StreamReader(resource);
        string mount = $"(() => {{ if (!({AppPage}) || !document.body) return false;\n{reader.ReadToEnd()}\nreturn !!PrismWindowsBundle.mount(); }})()";
        var startup = Stopwatch.StartNew();

        bool Verified() => !host.Exited && host.VerifyProcess() && TcpListenerOwner.IsLoopbackOnly(port, host.Pid);

        while (!stop.IsCancellationRequested && Verified())
        {
            using var socket = new ClientWebSocket();
            socket.Options.Proxy = null;
            try
            {
                var target = await FindPageAsync(http, port, stop);
                if (target is not null && Verified())
                {
                    using var connect = CancellationTokenSource.CreateLinkedTokenSource(stop);
                    connect.CancelAfter(TimeSpan.FromSeconds(2));
                    await socket.ConnectAsync(target, connect.Token);
                    var page = new Page(socket);
                    var selection = Stopwatch.StartNew();
                    try
                    {
                        while (!stop.IsCancellationRequested && Verified())
                        {
                            if (selection.ElapsedMilliseconds >= 2000)
                            {
                                if (await FindPageAsync(http, port, stop) != target) break;
                                selection.Restart();
                            }
                            string snapshot = ReadSnapshot(preferences);
                            var refreshed = await page.EvaluateAsync($"({AppPage}) && {Root}?.refresh({snapshot}) === true");
                            if (refreshed.ValueKind == JsonValueKind.True ||
                                (await page.EvaluateAsync(mount)).ValueKind == JsonValueKind.True) startup.Stop();
                            await Task.Delay(500, stop);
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
            catch (Exception error) when (!stop.IsCancellationRequested && IsTransient(error)) { }
            if (startup.IsRunning && startup.Elapsed > TimeSpan.FromSeconds(35))
                throw new HostException("Prism 无法识别刚启动的 ChatGPT 窗口。可以继续使用 ChatGPT，退出后可重新尝试。");
            await Task.Delay(500, stop);
        }
    }

    private static string ReadSnapshot(string filename)
    {
        try
        {
            using var file = new FileStream(filename, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            if (file.Length is <= 0 or > 65_536) return "null";
            using var value = JsonDocument.Parse(file, new JsonDocumentOptions { MaxDepth = 6 });
            if (value.RootElement.ValueKind != JsonValueKind.Object) return "null";
            return JsonSerializer.Serialize(value.RootElement);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException) { return "null"; }
    }
}
