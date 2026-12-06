using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

internal static partial class PrismTextModel
{
    private const int MaxConfigBytes = 64 * 1024;
    private const int MaxResponseBytes = 128 * 1024;

    public static bool IsConfigured(string codexHome)
    {
        try { _ = FindProvider(codexHome); return true; }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or DecoderFallbackException)
        {
            return false;
        }
    }

    // This adapter accepts only the explicit local, unauthenticated provider of
    // an isolated client. It never reads or uses ChatGPT account credentials.
    public static async Task<string> RunAsync(string codexHome, string prompt, CancellationToken cancellation, int outputLimit = 192)
    {
        if (string.IsNullOrWhiteSpace(prompt) || prompt.Length > 25_000 || outputLimit is < 1 or > 192)
            throw new ArgumentException("Invalid request text or limit.");
        var (endpoint, model) = FindProvider(codexHome);
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        timeout.CancelAfter(TimeSpan.FromSeconds(45));
        using var client = new HttpClient(new SocketsHttpHandler
        {
            AllowAutoRedirect = false, UseProxy = false, UseCookies = false,
        });
        using var request = new HttpRequestMessage(HttpMethod.Post, endpoint)
        {
            Content = JsonContent.Create(new { model, input = prompt, stream = false, max_output_tokens = outputLimit })
        };
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, timeout.Token);
        if (!response.IsSuccessStatusCode || response.Content.Headers.ContentLength > MaxResponseBytes)
            throw new IOException("The local text model did not return a usable response.");

        using var body = await response.Content.ReadAsStreamAsync(timeout.Token);
        using var buffer = new MemoryStream();
        var chunk = new byte[8192];
        int count;
        while ((count = await body.ReadAsync(chunk, timeout.Token)) != 0)
        {
            if (buffer.Length + count > MaxResponseBytes) throw new IOException("The model response is too large.");
            buffer.Write(chunk, 0, count);
        }

        using var json = JsonDocument.Parse(buffer.GetBuffer().AsMemory(0, (int)buffer.Length));
        var root = json.RootElement;
        if (Text(root, "status") != "completed" || !Array(root, "output", out var output))
            throw new IOException("The local model did not complete the response.");
        var answer = new StringBuilder();
        foreach (var item in output.EnumerateArray())
        {
            if (Text(item, "type") != "message" || Text(item, "role") != "assistant" || !Array(item, "content", out var content)) continue;
            foreach (var part in content.EnumerateArray())
                if (Text(part, "type") == "output_text" && Text(part, "text") is { } text) answer.Append(text);
        }
        if (answer.Length is < 1 or > 16_000 || string.IsNullOrWhiteSpace(answer.ToString()))
            throw new IOException("The local model did not return text.");
        return answer.ToString().Trim();
    }

    private static (Uri Endpoint, string Model) FindProvider(string directory)
    {
        if (!Path.IsPathFullyQualified(directory)) throw new IOException("An isolated Codex directory is required.");
        string home = Path.TrimEndingDirectorySeparator(Path.GetFullPath(directory));
        string? root = Path.GetDirectoryName(home);
        if (root is null || !string.Equals(Path.GetFileName(home), "codex", StringComparison.OrdinalIgnoreCase) ||
            !Directory.Exists(Path.Combine(root, "client")) || !Directory.Exists(Path.Combine(root, "electron")))
            throw new IOException("An isolated Codex directory is required.");

        string path = Path.Combine(home, "config.toml");
        for (string? component = path; component is not null; component = Path.GetDirectoryName(component))
            if (File.GetAttributes(component).HasFlag(FileAttributes.ReparsePoint))
                throw new IOException("Linked profiles are unsupported.");
        using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        if (file.Length > MaxConfigBytes) throw new IOException("The local model configuration is too large.");
        var bytes = new byte[(int)file.Length];
        file.ReadExactly(bytes);
        if (file.ReadByte() >= 0) throw new IOException("The local model configuration changed during reading.");
        string configuration = new UTF8Encoding(false, true).GetString(bytes).TrimStart('\uFEFF');

        string section = string.Empty;
        var values = new Dictionary<(string, string), string>();
        foreach (string raw in configuration.Split('\n'))
        {
            string line = raw.Trim();
            if (line.StartsWith('['))
            {
                section = line.EndsWith(']') ? line[1..^1] : "(unsupported)";
                continue;
            }
            if (section.Length != 0 && !ProviderSection().IsMatch(section)) continue;
            int equals = line.IndexOf('=');
            if (equals < 0) continue;
            string key = line[..equals].Trim();
            bool allowed = section.Length == 0 ? key is "model" or "model_provider" : key is "base_url" or "wire_api" or "requires_openai_auth";
            if (!allowed) continue;
            string value = line[(equals + 1)..].Trim();
            if (key == "requires_openai_auth")
            {
                if (value != "false") throw new IOException("The local provider must be unauthenticated.");
            }
            else
            {
                if (value.Length < 2 || value[0] != '"' || value[^1] != '"' || value[1..^1].Contains('"'))
                    throw new IOException("Unrecognized local model configuration.");
                value = value[1..^1];
            }
            if (!values.TryAdd((section, key), value)) throw new IOException("Ambiguous local model configuration.");
        }

        if (!values.TryGetValue((string.Empty, "model"), out string? model) || !ModelSlug().IsMatch(model) ||
            !values.TryGetValue((string.Empty, "model_provider"), out string? provider) || !ModelSlug().IsMatch(provider))
            throw new IOException("A local model and provider are required.");
        string selected = "model_providers." + provider;
        if (values.GetValueOrDefault((selected, "requires_openai_auth")) != "false" ||
            values.GetValueOrDefault((selected, "wire_api")) != "responses" ||
            !values.TryGetValue((selected, "base_url"), out string? url) || !LoopbackEndpoint().IsMatch(url) ||
            !Uri.TryCreate(url, UriKind.Absolute, out Uri? endpoint) || endpoint.Port is < 1 or > 65535)
            throw new IOException("A loopback Responses provider is required.");
        return (new Uri(endpoint.AbsoluteUri.TrimEnd('/') + "/responses"), model);
    }

    private static string? Text(JsonElement item, string name) =>
        item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out var field) && field.ValueKind == JsonValueKind.String
            ? field.GetString() : null;

    private static bool Array(JsonElement item, string name, out JsonElement array)
    {
        array = default;
        return item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out array) && array.ValueKind == JsonValueKind.Array;
    }

    [GeneratedRegex(@"\Amodel_providers\.[A-Za-z0-9_-]{1,80}\z", RegexOptions.CultureInvariant)]
    private static partial Regex ProviderSection();

    [GeneratedRegex(@"\A[A-Za-z0-9_.:/-]{1,120}\z", RegexOptions.CultureInvariant)]
    private static partial Regex ModelSlug();

    [GeneratedRegex(@"\Ahttps?://(?:127\.0\.0\.1|\[::1\]):[0-9]{1,5}(?:/v1)?/?\z", RegexOptions.CultureInvariant)]
    private static partial Regex LoopbackEndpoint();
}
