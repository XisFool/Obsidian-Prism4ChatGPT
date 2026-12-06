using System.Buffers;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

// The code and optional metadata are deliberately limited to known values;
// server messages, request text, and authorization material are never included.
internal sealed class SiwcInferenceException : Exception
{
    public string Code { get; }
    public int? Status { get; }
    public string? Parameter { get; }
    public string? RequestId { get; }
    public string? BodyShape { get; }

    internal SiwcInferenceException(string code, int? status = null, string? parameter = null,
        string? requestId = null, string? bodyShape = null)
        : base("ChatGPT plan inference failed: " + RedactCode(code))
    {
        Code = RedactCode(code);
        Status = status;
        Parameter = parameter;
        RequestId = requestId;
        BodyShape = bodyShape;
    }

    private static string RedactCode(string? code) => code switch
    {
        "subscription_sharing_user_not_eligible" or "subscription_sharing_usage_limit_exceeded" or
        "subscription_sharing_usage_unavailable" or "subscription_sharing_unsupported_capability" or
        "subscription_sharing_route_not_supported" or "subscription_sharing_invalid_user" or
        "subscription_sharing_user_unavailable" or "chatpass_v2_scope_not_authorized" or
        "chatpass_v2_invalid_authorization_context" or "unauthorized" or "forbidden" or
        "rate_limited" or "service_unavailable" or "model_unavailable" or "invalid_response" or
        "response_incomplete" or "stream_interrupted" or "timeout" or "transport_error" or "service_error" => code,
        _ => "service_error",
    };
}

internal sealed class SiwcResponses : IDisposable
{
    private static readonly Uri ModelsEndpoint = new("https://api.openai.com/v1/models");
    private static readonly Uri ResponsesEndpoint = new("https://api.openai.com/v1/responses");
    private const int MaxModelsBytes = 1024 * 1024;
    private const int MaxErrorBytes = 64 * 1024;
    private const int MaxStreamBytes = 2 * 1024 * 1024;
    private const int MaxLineBytes = 256 * 1024;
    private const int MaxEventCharacters = 256 * 1024;
    private static readonly UTF8Encoding StrictUtf8 = new(false, true);
    private readonly HttpClient _client;
    private bool _disposed;

    public SiwcResponses() : this(new SocketsHttpHandler
    {
        AllowAutoRedirect = false,
        UseCookies = false,
        PooledConnectionLifetime = TimeSpan.Zero,
    }) { }

    // The handler seam is internal and only changes transport, never the
    // production URLs. It permits offline tests without real credentials.
    internal SiwcResponses(HttpMessageHandler handler)
    {
        ArgumentNullException.ThrowIfNull(handler);
        _client = new HttpClient(handler, disposeHandler: true) { Timeout = Timeout.InfiniteTimeSpan };
    }

    public async Task<string> RunAsync(string accessToken, string instructions, string message, int outputLimit, CancellationToken stop)
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        if (!ValidToken(accessToken) || string.IsNullOrWhiteSpace(instructions) || instructions.Length > 8_000 ||
            string.IsNullOrWhiteSpace(message) || message.Length > 25_000 || outputLimit is < 1 or > 192)
            throw new ArgumentException("Invalid SIWC inference request.");

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(stop);
        deadline.CancelAfter(TimeSpan.FromSeconds(120));
        try
        {
            string model = await SelectModelAsync(accessToken, deadline.Token).ConfigureAwait(false);
            using var request = Request(HttpMethod.Post, ResponsesEndpoint, accessToken);
            request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("text/event-stream"));
            request.Content = JsonContent.Create(new
            {
                model,
                instructions,
                input = new[] { new { role = "user", content = message } },
                stream = true,
                store = false,
            });
            using var response = await _client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, deadline.Token).ConfigureAwait(false);
            if (!response.IsSuccessStatusCode) throw await HttpErrorAsync(response, accessToken, deadline.Token).ConfigureAwait(false);
            if (!string.Equals(response.Content.Headers.ContentType?.MediaType, "text/event-stream", StringComparison.OrdinalIgnoreCase))
                throw new SiwcInferenceException("invalid_response", (int)response.StatusCode, requestId: RequestId(response, accessToken), bodyShape: "unexpected_content_type");

            // SIWC preview does not accept max_output_tokens. Limit the stream
            // locally with a character allowance larger than the caller's hint.
            int maxCharacters = Math.Min(16_000, Math.Max(512, outputLimit * 16));
            return await ReadStreamAsync(response, maxCharacters, accessToken, deadline.Token).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (!stop.IsCancellationRequested)
        {
            throw new SiwcInferenceException("timeout");
        }
        catch (HttpRequestException)
        {
            throw new SiwcInferenceException("transport_error");
        }
        catch (IOException)
        {
            throw new SiwcInferenceException("stream_interrupted");
        }
        catch (JsonException)
        {
            throw new SiwcInferenceException("invalid_response");
        }
        catch (DecoderFallbackException)
        {
            throw new SiwcInferenceException("invalid_response");
        }
    }

    private async Task<string> SelectModelAsync(string token, CancellationToken stop)
    {
        using var request = Request(HttpMethod.Get, ModelsEndpoint, token);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        using var response = await _client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, stop).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode) throw await HttpErrorAsync(response, token, stop).ConfigureAwait(false);
        byte[] data = await ReadBoundedAsync(response.Content, MaxModelsBytes, stop).ConfigureAwait(false);
        using var json = JsonDocument.Parse(data);
        if (!TryArray(json.RootElement, "models", out var models)) throw new SiwcInferenceException("invalid_response", (int)response.StatusCode);
        foreach (JsonElement item in models.EnumerateArray())
        {
            if (Text(item, "visibility") != "list") continue;
            string? slug = Text(item, "slug");
            if (ValidSlug(slug)) return slug!;
        }
        throw new SiwcInferenceException("model_unavailable", (int)response.StatusCode);
    }

    private static HttpRequestMessage Request(HttpMethod method, Uri uri, string token)
    {
        var request = new HttpRequestMessage(method, uri)
        {
            Version = HttpVersion.Version11,
            VersionPolicy = HttpVersionPolicy.RequestVersionExact,
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Headers.ConnectionClose = true;
        return request;
    }

    private static async Task<byte[]> ReadBoundedAsync(HttpContent content, int limit, CancellationToken stop)
    {
        if (content.Headers.ContentLength is long length && length > limit) throw new SiwcInferenceException("invalid_response", bodyShape: "oversized");
        await using var stream = await content.ReadAsStreamAsync(stop).ConfigureAwait(false);
        using var buffer = new MemoryStream();
        byte[] block = ArrayPool<byte>.Shared.Rent(8192);
        try
        {
            int count;
            while ((count = await stream.ReadAsync(block.AsMemory(0, 8192), stop).ConfigureAwait(false)) != 0)
            {
                if (buffer.Length + count > limit) throw new SiwcInferenceException("invalid_response", bodyShape: "oversized");
                buffer.Write(block, 0, count);
            }
            return buffer.ToArray();
        }
        finally { ArrayPool<byte>.Shared.Return(block, clearArray: true); }
    }

    private static async Task<SiwcInferenceException> HttpErrorAsync(HttpResponseMessage response, string token, CancellationToken stop)
    {
        int status = (int)response.StatusCode;
        string? code = null, parameter = null;
        string shape = "empty";
        try
        {
            byte[] data = await ReadBoundedAsync(response.Content, MaxErrorBytes, stop).ConfigureAwait(false);
            if (data.Length > 0)
            {
                using var json = JsonDocument.Parse(data);
                if (TryObject(json.RootElement, "error", out var error))
                {
                    shape = "error";
                    code = Text(error, "code");
                    parameter = SafeParameter(Text(error, "param"), token);
                }
                else shape = json.RootElement.ValueKind == JsonValueKind.Object && json.RootElement.TryGetProperty("detail", out _) ? "detail" : "other";
            }
        }
        catch (SiwcInferenceException) { shape = "oversized"; }
        catch (JsonException) { shape = "unparseable"; }
        catch (IOException) { shape = "interrupted"; }
        return new SiwcInferenceException(MapCode(code, status), status, parameter, RequestId(response, token), shape);
    }

    private static async Task<string> ReadStreamAsync(HttpResponseMessage response, int maxCharacters, string token, CancellationToken stop)
    {
        if (response.Content.Headers.ContentLength is long length && length > MaxStreamBytes)
            throw new SiwcInferenceException("invalid_response", (int)response.StatusCode, bodyShape: "oversized");
        await using var stream = await response.Content.ReadAsStreamAsync(stop).ConfigureAwait(false);
        byte[] block = ArrayPool<byte>.Shared.Rent(8192);
        using var line = new MemoryStream();
        var eventData = new StringBuilder();
        var answer = new StringBuilder();
        bool firstLine = true, completed = false;
        long total = 0;
        string? requestId = RequestId(response, token);
        try
        {
            while (!completed)
            {
                int count = await stream.ReadAsync(block.AsMemory(0, 8192), stop).ConfigureAwait(false);
                if (count == 0) break;
                total += count;
                if (total > MaxStreamBytes) throw new SiwcInferenceException("invalid_response", (int)response.StatusCode, requestId: requestId, bodyShape: "oversized");
                for (int i = 0; i < count && !completed; i++)
                {
                    if (block[i] != (byte)'\n')
                    {
                        if (line.Length >= MaxLineBytes) throw new SiwcInferenceException("invalid_response", (int)response.StatusCode, requestId: requestId, bodyShape: "oversized");
                        line.WriteByte(block[i]);
                        continue;
                    }
                    ProcessLine();
                }
            }
            if (!completed && line.Length > 0) ProcessLine();
            if (!completed && eventData.Length > 0) DispatchEvent();
            if (!completed) throw new SiwcInferenceException("stream_interrupted", (int)response.StatusCode, requestId: requestId);
            string result = answer.ToString().Trim();
            if (result.Length == 0) throw new SiwcInferenceException("invalid_response", (int)response.StatusCode, requestId: requestId, bodyShape: "empty_text");
            return result;
        }
        finally { ArrayPool<byte>.Shared.Return(block, clearArray: true); }

        void ProcessLine()
        {
            int length = (int)line.Length;
            byte[] bytes = line.GetBuffer();
            if (length > 0 && bytes[length - 1] == (byte)'\r') length--;
            string text = StrictUtf8.GetString(bytes, 0, length);
            line.SetLength(0);
            line.Position = 0;
            if (firstLine) { firstLine = false; text = text.TrimStart('\uFEFF'); }
            if (text.Length == 0) { DispatchEvent(); return; }
            if (text[0] == ':') return;
            int colon = text.IndexOf(':');
            string field = colon < 0 ? text : text[..colon];
            if (field != "data") return;
            string value = colon < 0 ? "" : text[(colon + 1)..];
            if (value.StartsWith(' ')) value = value[1..];
            if (eventData.Length + value.Length + 1 > MaxEventCharacters)
                throw new SiwcInferenceException("invalid_response", (int)response.StatusCode, requestId: requestId, bodyShape: "oversized");
            if (eventData.Length > 0) eventData.Append('\n');
            eventData.Append(value);
        }

        void DispatchEvent()
        {
            if (eventData.Length == 0) return;
            string payload = eventData.ToString();
            eventData.Clear();
            if (payload == "[DONE]") return;
            using var json = JsonDocument.Parse(payload);
            JsonElement root = json.RootElement;
            string? type = Text(root, "type");
            switch (type)
            {
                case "response.output_text.delta":
                    string? delta = Text(root, "delta");
                    if (delta is null) throw new SiwcInferenceException("invalid_response", (int)response.StatusCode, requestId: requestId);
                    Append(delta);
                    break;
                case "response.completed":
                    if (TryObject(root, "response", out var finished))
                    {
                        string? status = Text(finished, "status");
                        if (status is not null && status != "completed") throw new SiwcInferenceException("response_incomplete", (int)response.StatusCode, requestId: requestId);
                        if (answer.Length == 0) AppendCompletedText(finished);
                    }
                    completed = true;
                    break;
                case "response.failed":
                case "response.incomplete":
                case "error":
                    JsonElement error = default;
                    if (TryObject(root, "response", out var failed)) TryObject(failed, "error", out error);
                    if (error.ValueKind != JsonValueKind.Object) TryObject(root, "error", out error);
                    string? errorCode = Text(error, "code") ?? Text(root, "code");
                    string? param = SafeParameter(Text(error, "param") ?? Text(root, "param"), token);
                    string fallback = type == "response.incomplete" ? "response_incomplete" : "service_error";
                    throw new SiwcInferenceException(MapCode(errorCode, null, fallback), (int)response.StatusCode, param, requestId, "stream_error");
                case null:
                    throw new SiwcInferenceException("invalid_response", (int)response.StatusCode, requestId: requestId);
            }
        }

        void AppendCompletedText(JsonElement finished)
        {
            if (!TryArray(finished, "output", out var output)) return;
            foreach (var item in output.EnumerateArray())
            {
                if (Text(item, "type") != "message" || Text(item, "role") != "assistant" || !TryArray(item, "content", out var content)) continue;
                foreach (var part in content.EnumerateArray())
                    if (Text(part, "type") == "output_text" && Text(part, "text") is { } text) Append(text);
            }
        }

        void Append(string text)
        {
            if (text.Length > maxCharacters - answer.Length)
                throw new SiwcInferenceException("invalid_response", (int)response.StatusCode, requestId: requestId, bodyShape: "oversized_text");
            answer.Append(text);
        }
    }

    private static string MapCode(string? code, int? status, string fallback = "service_error") => code switch
    {
        "subscription_sharing_user_not_eligible" or "subscription_sharing_usage_limit_exceeded" or
        "subscription_sharing_usage_unavailable" or "subscription_sharing_unsupported_capability" or
        "subscription_sharing_route_not_supported" or "subscription_sharing_invalid_user" or
        "subscription_sharing_user_unavailable" or "chatpass_v2_scope_not_authorized" or
        "chatpass_v2_invalid_authorization_context" => code,
        _ => status switch { 401 => "unauthorized", 403 => "forbidden", 429 => "rate_limited", 503 => "service_unavailable", _ => fallback },
    };

    private static string? RequestId(HttpResponseMessage response, string token)
    {
        if (!response.Headers.TryGetValues("x-request-id", out var values)) return null;
        string? value = values.FirstOrDefault();
        return value is not null && value.StartsWith("req_", StringComparison.Ordinal) && value.Length <= 128 &&
            value.All(c => char.IsAsciiLetterOrDigit(c) || c is '_' or '-') && !value.Contains(token, StringComparison.Ordinal) ? value : null;
    }

    private static string? SafeParameter(string? value, string token)
    {
        if (string.IsNullOrEmpty(value) || value.Length > 96 || value.Contains(token, StringComparison.Ordinal)) return null;
        int separator = value.IndexOfAny(['.', '[']);
        string root = separator < 0 ? value : value[..separator];
        if (root is not ("model" or "instructions" or "input" or "tools" or "tool_choice" or "text" or "stream" or "store" or "service_tier" or "max_output_tokens" or "reasoning")) return null;
        return value.All(c => char.IsAsciiLetterOrDigit(c) || c is '_' or '-' or '.' or '[' or ']') ? value : null;
    }

    private static bool ValidToken(string? token) => !string.IsNullOrWhiteSpace(token) && token.Length <= 16_384 &&
        token.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_' or '.' or '~' or '+' or '/' or '=');

    private static bool ValidSlug(string? value) => !string.IsNullOrEmpty(value) && value.Length <= 120 &&
        value.All(c => char.IsAsciiLetterOrDigit(c) || c is '_' or '-' or '.' or ':' or '/');

    private static string? Text(JsonElement item, string name) =>
        item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out var field) && field.ValueKind == JsonValueKind.String ? field.GetString() : null;

    private static bool TryArray(JsonElement item, string name, out JsonElement value)
    {
        value = default;
        return item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out value) && value.ValueKind == JsonValueKind.Array;
    }

    private static bool TryObject(JsonElement item, string name, out JsonElement value)
    {
        value = default;
        return item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out value) && value.ValueKind == JsonValueKind.Object;
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        _client.Dispose();
    }
}
