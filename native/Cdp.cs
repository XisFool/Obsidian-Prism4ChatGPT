using System.Diagnostics;
using System.Net.WebSockets;
using System.Text.Json;
using System.Text.Json.Nodes;
using static CdpTransport;

internal static class Cdp
{
    private const string Vial = "globalThis.__prismNativeVialV1";
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static async Task RunAsync(LocalHost host, CancellationToken stop)
    {
        using var http = new HttpClient(new SocketsHttpHandler
        {
            UseProxy = false, AllowAutoRedirect = false, UseCookies = false
        }) { Timeout = TimeSpan.FromSeconds(2), MaxResponseContentBufferSize = 256 * 1024 };
        int port = await WaitForEndpointAsync(host, stop);
        var usage = new UsageReader(host.CodexHome);
        var preferences = new SuitePreferences(host.PreferenceDirectory, host.LegacyPreferenceDirectory);
        using var textModel = new TextRequest(host, stop);
        string renderer = ReadEmbedded("Prism.Renderer");
        const string HostPage = "location.protocol === 'app:' && location.hostname === '-' && location.pathname === '/index.html'";
        string suiteFactory = "(() => { if (!(" + HostPage + ")) return null;\n" + ReadEmbedded("Prism.Suite") +
            "\nreturn PrismSuiteBundle.createSuite(); })()";
        SuiteAck? acknowledgment = null;
        var startup = Stopwatch.StartNew();

        while (!host.Exited && !stop.IsCancellationRequested && TcpListenerOwner.IsLoopbackOnly(port, host.Pid))
        {
            using var socket = new ClientWebSocket();
            socket.Options.Proxy = null;
            try
            {
                var target = await FindPageAsync(http, port, stop);
                if (target is not null && host.VerifyProcess() && TcpListenerOwner.IsLoopbackOnly(port, host.Pid))
                {
                    using var connect = CancellationTokenSource.CreateLinkedTokenSource(stop);
                    connect.CancelAfter(TimeSpan.FromSeconds(2));
                    await socket.ConnectAsync(target, connect.Token);
                    if (!host.VerifyProcess() || !TcpListenerOwner.IsLoopbackOnly(port, host.Pid)) break;
                    var page = new Page(socket);
                    string? suite = null;
                    try
                    {
                        var selection = Stopwatch.StartNew();
                        while (!host.Exited && !stop.IsCancellationRequested)
                        {
                            if (selection.Elapsed >= TimeSpan.FromSeconds(2))
                            {
                                if (await FindPageAsync(http, port, stop) != target) break;
                                selection.Restart();
                            }
                            var active = await page.EvaluateAsync($"{Vial} ? {Vial}.readActive() : false");
                            if (active.ValueKind == JsonValueKind.False)
                            {
                                active = await page.EvaluateAsync("if (" + HostPage + ") {\n" + renderer + "\n}\n" + Vial + "?.readActive()");
                            }
                            suite ??= await page.EvaluateHandleAsync(suiteFactory);
                            if (active.ValueKind is JsonValueKind.Null or JsonValueKind.String) startup.Stop();
                            string? id = active.ValueKind == JsonValueKind.String ? active.GetString() : null;
                            ContextUsage? context = Guid.TryParseExact(id, "D", out var session) ? usage.Read(session) : null;
                            await page.EvaluateAsync($"{Vial}?.render({JsonSerializer.Serialize(id)}, {JsonSerializer.Serialize(context, Json)})");
                            if (suite is not null)
                            {
                                var edit = await page.InvokeAsync(suite,
                                    "function(snapshot, ack, capabilities) { return this.exchange(snapshot, ack, capabilities); }",
                                    preferences.Read(), acknowledgment, textModel.GetCapabilities());
                                if (edit.ValueKind == JsonValueKind.False)
                                {
                                    await page.ReleaseAsync(suite);
                                    suite = null;
                                }
                                acknowledgment = await ApplyEditAsync(preferences, host.CodexHome, textModel,
                                    edit, acknowledgment, page, suite);
                            }
                            await Task.Delay(450, stop);
                        }
                    }
                    finally
                    {
                        if (socket.State == WebSocketState.Open)
                        {
                            try
                            {
                                if (suite is not null) await page.InvokeAsync(suite, "function() { this.dispose(); }");
                            }
                            catch (Exception ex) when (IsTransient(ex)) { }
                            try { await page.EvaluateAsync($"{Vial}?.dispose()"); }
                            catch (Exception ex) when (IsTransient(ex)) { }
                        }
                    }
                }
            }
            catch (Exception ex) when (!stop.IsCancellationRequested && IsTransient(ex)) { }
            if (startup.IsRunning && startup.Elapsed > TimeSpan.FromSeconds(45))
                throw new HostException("Prism could not attach to a unique ChatGPT window. Close the window and reopen ChatGPT normally to continue without Prism.");
            await Task.Delay(450, stop);
        }
    }

    private static string ReadEmbedded(string name)
    {
        using var resource = typeof(Cdp).Assembly.GetManifestResourceStream(name)
            ?? throw new HostException("The Prism installation is missing a UI resource.");
        using var reader = new StreamReader(resource);
        return reader.ReadToEnd();
    }

    private static async Task<SuiteAck?> ApplyEditAsync(SuitePreferences preferences, string codexHome, TextRequest textModel,
        JsonElement edit, SuiteAck? previous, Page page, string? suite)
    {
        if (edit.ValueKind is JsonValueKind.Undefined or JsonValueKind.Null) return null;
        if (edit.ValueKind != JsonValueKind.Object ||
            !Guid.TryParseExact(GetString(edit, "epoch"), "D", out var epoch) ||
            !edit.TryGetProperty("sequence", out var counter) || counter.ValueKind != JsonValueKind.Number ||
            !counter.TryGetInt32(out int sequence) || sequence < 1)
            return previous;

        string epochText = epoch.ToString("D");
        if (previous.HasValue && previous.Value.Epoch == epochText && previous.Value.Sequence >= sequence) return previous;
        try
        {
            string? kind = GetString(edit, "kind");
            if (kind == "studio") return new SuiteAck(epochText, sequence, true, StudioReader.Read(codexHome));
            if (kind == "text" && edit.TryGetProperty("patch", out var input) && input.ValueKind == JsonValueKind.Object)
                return textModel.Poll(epochText, sequence, input);
            if (kind == "subscription" && edit.TryGetProperty("patch", out var action) && action.ValueKind == JsonValueKind.Object)
                return new SuiteAck(epochText, sequence, textModel.ChangeSubscription(GetString(action, "action")));
            if (kind == "title-fill")
            {
                if (!textModel.Available || suite is null || !edit.TryGetProperty("patch", out var fields) ||
                    fields.ValueKind != JsonValueKind.Object || GetString(fields, "message") is not { } title ||
                    string.IsNullOrWhiteSpace(title) || title.Length > 60 || title.Any(char.IsControl))
                    return new SuiteAck(epochText, sequence, false);
                var allowed = await page.InvokeAsync(suite, "function(sequence) { return this.canFillTitle(sequence); }", sequence);
                if (allowed.ValueKind != JsonValueKind.True) return new SuiteAck(epochText, sequence, false);
                await page.InsertTextAsync(title);
                return new SuiteAck(epochText, sequence, true);
            }
            if (kind != "patch" || !edit.TryGetProperty("patch", out var patch) || patch.ValueKind != JsonValueKind.Object)
                return new SuiteAck(epochText, sequence, false);
            preferences.Apply(patch);
        }
        catch (Exception error) when (error is ArgumentException or IOException or UnauthorizedAccessException or TimeoutException or JsonException)
        {
            return new SuiteAck(epochText, sequence, false);
        }
        return new SuiteAck(epochText, sequence, true);
    }

    private readonly record struct SuiteAck(string Epoch, int Sequence, bool Ok, JsonObject? Data = null);

    private sealed class TextRequest : IDisposable
    {
        private readonly CancellationTokenSource cancellation;
        private readonly string codexHome;
        private readonly bool localAvailable;
        private readonly SiwcOAuth authorization;
        private readonly SiwcResponses responses = new();
        private Task<string>? request;
        private Task? subscriptionChange;
        private string? subscriptionAction;
        private string? subscriptionError;
        private string? owner;
        private int ticket;

        public TextRequest(LocalHost host, CancellationToken stop)
        {
            codexHome = host.CodexHome;
            localAvailable = host.EndpointFile is not null && PrismTextModel.IsConfigured(codexHome);
            authorization = new SiwcOAuth(host.PreferenceDirectory);
            cancellation = CancellationTokenSource.CreateLinkedTokenSource(stop);
        }

        public bool Available => subscriptionChange is null && (authorization.Connected || localAvailable);

        public object GetCapabilities()
        {
            if (subscriptionChange is { IsCompleted: true } completed)
            {
                try { completed.GetAwaiter().GetResult(); }
                catch (SiwcAuthException error) { subscriptionError = error.Code; }
                catch (Exception) { subscriptionError = "temporarily_unavailable"; }
                subscriptionChange = null;
                subscriptionAction = null;
            }
            string status = subscriptionAction switch
            {
                "sign-in" => "connecting",
                "sign-out" => "disconnecting",
                _ => authorization.Connected ? "connected" : "signed_out",
            };
            bool available = subscriptionChange is null && (status == "connected" || localAvailable);
            string? textProvider = available ? status == "connected" ? "chatgpt" : "local" : null;
            return new { text = available, textProvider, subscriptionEnabled = true, subscription = status, subscriptionError };
        }

        public bool ChangeSubscription(string? action)
        {
            if (action == "manage-usage")
            {
                try
                {
                    using var browser = Process.Start(new ProcessStartInfo("https://chatgpt.com/settings/usage") { UseShellExecute = true });
                    return true;
                }
                catch (Exception error) when (error is System.ComponentModel.Win32Exception or InvalidOperationException) { return false; }
            }
            if (subscriptionChange is not null || request is { IsCompleted: false } ||
                action is not ("sign-in" or "sign-out") || (action == "sign-in") == authorization.Connected)
                return false;
            subscriptionAction = action;
            subscriptionError = null;
            var stop = cancellation.Token;
            subscriptionChange = Task.Run(() => action == "sign-in" ? authorization.SignInAsync(stop) : authorization.SignOutAsync(stop), stop);
            return true;
        }

        public SuiteAck? Poll(string epoch, int sequence, JsonElement input)
        {
            string? message = GetString(input, "message");
            string? task = GetString(input, "task");
            string? provider = GetString(input, "provider");
            if (string.IsNullOrWhiteSpace(message) || message.Length > 24000 || task is not ("chat" or "translate" or "title") ||
                provider is not ("chatgpt" or "local"))
                return new SuiteAck(epoch, sequence, false);

            if (request is not null && (owner != epoch || ticket != sequence))
            {
                if (!request.IsCompleted) return new SuiteAck(epoch, sequence, false);
                if (request.IsFaulted) _ = request.Exception;
                request = null;
            }
            if (request is null)
            {
                bool subscribed = authorization.Connected;
                if (subscriptionChange is not null || (provider == "chatgpt" ? !subscribed : subscribed || !localAvailable))
                    return TextFailure(epoch, sequence, provider == "chatgpt" && !subscribed ? "sign_in_required" : "temporarily_unavailable");
                owner = epoch;
                ticket = sequence;
                string instruction = task switch
                {
                    "title" => "Translate this one-line conversation title into Chinese. Return a short title only.",
                    "translate" => "Translate the supplied text into Chinese. Return only the translation.",
                    _ => "Answer the last user message in the supplied conversation. Do not claim to use tools.",
                };
                int outputLimit = task == "title" ? 64 : 192;
                request = subscribed
                    ? RunSubscribedAsync(instruction, message, outputLimit, cancellation.Token)
                    : PrismTextModel.RunAsync(codexHome, instruction + "\n" + message, cancellation.Token, outputLimit);
            }
            if (!request.IsCompleted) return null;
            try
            {
                return new SuiteAck(epoch, sequence, true, new JsonObject { ["text"] = request.GetAwaiter().GetResult() });
            }
            catch (SiwcAuthException error) { return TextFailure(epoch, sequence, error.Code); }
            catch (SiwcInferenceException error) { return TextFailure(epoch, sequence, error.Code); }
            catch (Exception) { return TextFailure(epoch, sequence, "temporarily_unavailable"); }
        }

        private async Task<string> RunSubscribedAsync(string instructions, string message, int outputLimit, CancellationToken stop)
        {
            var token = await authorization.GetAccessTokenAsync(stop);
            return await responses.RunAsync(token, instructions, message, outputLimit, stop);
        }

        private static SuiteAck TextFailure(string epoch, int sequence, string code) =>
            new(epoch, sequence, false, new JsonObject { ["code"] = code });

        public void Dispose()
        {
            cancellation.Cancel();
            responses.Dispose();
            authorization.Dispose();
            cancellation.Dispose();
        }
    }
}
