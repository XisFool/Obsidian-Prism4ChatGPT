using System.Diagnostics;
using System.Globalization;
using System.Net.WebSockets;
using System.Text.Json;

internal static class CdpTransport
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static async Task<int> WaitForEndpointAsync(LocalHost host, CancellationToken stop)
    {
        var elapsed = Stopwatch.StartNew();
        while (!host.Exited && elapsed.Elapsed < TimeSpan.FromSeconds(30))
        {
            stop.ThrowIfCancellationRequested();
            if (PrivatePort(host) is int port) return port;
            await Task.Delay(250, stop);
        }
        throw new HostException("Prism 无法连接 ChatGPT 的本机调试端口。请完全退出 ChatGPT，再打开 ChatGPT + Prism。");
    }

    public static int? PrivatePort(LocalHost host)
    {
        if (!host.VerifyProcess()) return null;
        int? port = host.EndpointFile is { } file ? ReadPortFile(file) : TcpListenerOwner.SingleLoopbackPort(host.Pid);
        return port is > 0 and <= 65535 && TcpListenerOwner.IsLoopbackOnly(port.Value, host.Pid) ? port : null;
    }

    private static int? ReadPortFile(string path)
    {
        try
        {
            using var input = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            if (input.Length > 1024) return null;
            using var reader = new StreamReader(input);
            return int.TryParse(reader.ReadLine(), NumberStyles.None, CultureInfo.InvariantCulture, out int port) ? port : null;
        }
        catch (IOException) { return null; }
    }

    public static async Task<Uri?> FindPageAsync(HttpClient http, int port, CancellationToken stop)
    {
        string body = await http.GetStringAsync($"http://127.0.0.1:{port}/json/list", stop);
        using var document = JsonDocument.Parse(body);
        if (document.RootElement.ValueKind != JsonValueKind.Array) return null;
        Uri? endpoint = null;
        foreach (var target in document.RootElement.EnumerateArray())
        {
            if (target.ValueKind != JsonValueKind.Object || GetString(target, "type") != "page" ||
                !Uri.TryCreate(GetString(target, "url"), UriKind.Absolute, out var url) ||
                url.Scheme != "app" || url.Host != "-" || url.AbsolutePath != "/index.html") continue;
            if (endpoint is not null ||
                !Uri.TryCreate(GetString(target, "webSocketDebuggerUrl"), UriKind.Absolute, out endpoint) ||
                endpoint.Scheme != "ws" || endpoint.Host != "127.0.0.1" || endpoint.Port != port ||
                endpoint.UserInfo.Length != 0 || endpoint.Query.Length != 0 || endpoint.Fragment.Length != 0 ||
                !endpoint.AbsolutePath.StartsWith("/devtools/page/", StringComparison.Ordinal)) return null;
        }
        return endpoint;
    }

    public static string? GetString(JsonElement element, string field) =>
        element.TryGetProperty(field, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

    public static bool IsTransient(Exception exception) => exception is HttpRequestException or
        WebSocketException or IOException or JsonException or OperationCanceledException;

    internal sealed class Page(ClientWebSocket socket)
    {
        private readonly byte[] buffer = new byte[8192];
        private int requestId;
        private Task<ValueWebSocketReceiveResult>? pendingRead;
        private bool notified;

        public Task ListenForDockAsync(CancellationToken stop) =>
            RequestAsync("Runtime.addBinding", new { name = "__prismDockChanged" }, stop);

        // File changes and save completion can wake the loop before a socket event.
        // Keep a single read pending and consume it in the next request. Cancelling
        // ReceiveAsync on every heartbeat would abort the WebSocket.
        public Task Activity
        {
            get
            {
                if (!notified) return pendingRead ??= socket.ReceiveAsync(buffer.AsMemory(), CancellationToken.None).AsTask();
                notified = false;
                return Task.CompletedTask;
            }
        }

        public async Task<JsonElement> EvaluateAsync(string expression, CancellationToken stop = default, bool awaitPromise = false) => Value(await RequestAsync("Runtime.evaluate",
            new { expression, returnByValue = true, silent = true, awaitPromise }, stop));

        public async Task<string?> EvaluateHandleAsync(string expression)
        {
            var remote = await RequestAsync("Runtime.evaluate", new { expression, returnByValue = false, silent = true });
            return remote.ValueKind == JsonValueKind.Object ? GetString(remote, "objectId") : null;
        }

        public async Task<JsonElement> InvokeAsync(string objectId, string functionDeclaration, params object?[] arguments) =>
            Value(await RequestAsync("Runtime.callFunctionOn", new { objectId, functionDeclaration, returnByValue = true,
                silent = true, arguments = arguments.Select(value => new { value }).ToArray() }));

        public Task ReleaseAsync(string objectId) => RequestAsync("Runtime.releaseObject", new { objectId });

        public Task InsertTextAsync(string value) => RequestAsync("Input.insertText", new { text = value });

        private static JsonElement Value(JsonElement remote) =>
            remote.ValueKind == JsonValueKind.Object && remote.TryGetProperty("value", out var value) ? value : default;

        private async Task<JsonElement> RequestAsync(string method, object parameters, CancellationToken stop = default)
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(stop);
            timeout.CancelAfter(TimeSpan.FromSeconds(2));
            int id = ++requestId;
            byte[] request = JsonSerializer.SerializeToUtf8Bytes(new { id, method, @params = parameters }, Json);
            await socket.SendAsync(request.AsMemory(), WebSocketMessageType.Text, true, timeout.Token);

            while (true)
            {
                using var message = new MemoryStream();
                ValueWebSocketReceiveResult part;
                do
                {
                    if (pendingRead is { } read)
                    {
                        part = await read.WaitAsync(timeout.Token);
                        pendingRead = null;
                    }
                    else part = await socket.ReceiveAsync(buffer.AsMemory(), timeout.Token);
                    if (part.MessageType != WebSocketMessageType.Text || message.Length + part.Count > 256 * 1024)
                        throw new IOException("Invalid debugger response.");
                    message.Write(buffer, 0, part.Count);
                } while (!part.EndOfMessage);
                using var response = JsonDocument.Parse(message.GetBuffer().AsMemory(0, (int)message.Length));
                var body = response.RootElement;
                if (GetString(body, "method") == "Runtime.bindingCalled" &&
                    body.TryGetProperty("params", out var binding) && GetString(binding, "name") == "__prismDockChanged")
                    notified = true;
                if (!body.TryGetProperty("id", out var responseId) || responseId.GetInt32() != id) continue;
                if (!body.TryGetProperty("result", out var evaluation) || evaluation.TryGetProperty("exceptionDetails", out _))
                    throw new IOException("Renderer evaluation failed.");
                return evaluation.TryGetProperty("result", out var result) ? result.Clone() : default;
            }
        }
    }
}
