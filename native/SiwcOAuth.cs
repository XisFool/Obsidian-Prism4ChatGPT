using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

internal sealed class SiwcAuthException(string code) : Exception(code)
{
    public string Code { get; } = code;
}

// Credentials belong to this installation's own user-authorized SIWC client.
// They are never read from the ChatGPT or Codex application's credential store.
internal sealed class SiwcOAuth : IDisposable
{
    private const string Issuer = "https://auth.openai.com";
    private const string Resource = "https://api.openai.com/v1";
    private const string AuthorizeEndpoint = Issuer + "/api/accounts/authorize";
    private const string TokenEndpoint = Issuer + "/api/accounts/oauth/token";
    private const string DiscoveryEndpoint = Issuer + "/.well-known/openid-configuration";
    private const string JwksEndpoint = Issuer + "/.well-known/jwks.json";
    private const string RevokeEndpoint = Issuer + "/api/accounts/oauth/revoke";
    private const string RequiredScope = "chatgpt.tokens.use.direct";
    private const string Scopes = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
    private const int MaxStateBytes = 256 * 1024;
    private const int MaxReplyBytes = 128 * 1024;
    private static readonly byte[] Entropy = Encoding.UTF8.GetBytes("Prism.SIWC.CurrentUser.v1");
    private readonly string _directory;
    private readonly string _stateFile;
    private readonly string _lockFile;
    private readonly HttpClient _http;
    private readonly Action<Uri> _openBrowser;
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly CancellationTokenSource _lifetime = new();
    private volatile bool _disposed;

    public SiwcOAuth(string directory) : this(directory, CreateHttpClient(), OpenBrowser) { }

    // A supplied transport/browser is used only by isolated, fake-only tests.
    internal SiwcOAuth(string directory, HttpClient http, Action<Uri> openBrowser)
    {
        if (string.IsNullOrWhiteSpace(directory) || !Path.IsPathFullyQualified(directory) ||
            directory.StartsWith("\\\\", StringComparison.Ordinal)) throw new SiwcAuthException("local_state_unavailable");
        _directory = Path.TrimEndingDirectorySeparator(Path.GetFullPath(directory));
        if (string.Equals(_directory, Path.GetPathRoot(_directory), StringComparison.OrdinalIgnoreCase))
            throw new SiwcAuthException("local_state_unavailable");
        _stateFile = Path.Combine(_directory, "siwc-session.dpapi");
        _lockFile = Path.Combine(_directory, ".siwc-session.lock");
        _http = http ?? throw new ArgumentNullException(nameof(http));
        _openBrowser = openBrowser ?? throw new ArgumentNullException(nameof(openBrowser));
    }

    public bool Connected
    {
        get
        {
            if (_disposed) return false;
            try
            {
                StoredSession? session = ReadState();
                return session is not null && HasCredentials(session) && HasPlanScope(session.Scopes);
            }
            catch { return false; }
        }
    }

    public async Task SignInAsync(CancellationToken stop)
    {
        using var operation = CancellationTokenSource.CreateLinkedTokenSource(stop, _lifetime.Token);
        await EnterAsync(operation.Token).ConfigureAwait(false);
        try
        {
            StoredSession snapshot;
            await using (FileStream fileLock = await AcquireFileLockAsync(operation.Token).ConfigureAwait(false))
            {
                snapshot = ReadState() ?? new StoredSession
                {
                    HostId = "urn:uuid:" + Guid.NewGuid().ToString("D"),
                    Revision = Guid.NewGuid().ToString("N"),
                };
                if (!File.Exists(_stateFile)) WriteState(snapshot);
            }

            string state = RandomUrl(32), nonce = RandomUrl(32), verifier = RandomUrl(48);
            string challenge = Base64Url(SHA256.HashData(Encoding.ASCII.GetBytes(verifier)));
            bool registering = string.IsNullOrEmpty(snapshot.ClientId);
            string requestedClient = registering ? "dynamic_agent_client" : snapshot.ClientId!;
            using var deadline = CancellationTokenSource.CreateLinkedTokenSource(operation.Token);
            deadline.CancelAfter(TimeSpan.FromMinutes(5));
            var listener = new TcpListener(IPAddress.Loopback, 0);
            listener.Start(4);
            try
            {
                int port = ((IPEndPoint)listener.LocalEndpoint).Port;
                string redirect = $"http://127.0.0.1:{port}/auth/callback";
                Uri authorization = BuildAuthorization(requestedClient, registering, snapshot.HostId!, redirect, state, nonce, challenge);
                _openBrowser(authorization);
                Callback callback;
                try { callback = await WaitForCallbackAsync(listener, port, state, requestedClient, registering, deadline.Token).ConfigureAwait(false); }
                catch (OperationCanceledException) when (!operation.IsCancellationRequested) { throw new SiwcAuthException("authorization_expired"); }

                if (registering)
                {
                    // Retain the issued client ID even if the subsequent code
                    // exchange fails; never overwrite a concurrent session.
                    await using FileStream fileLock = await AcquireFileLockAsync(operation.Token).ConfigureAwait(false);
                    StoredSession latest = ReadState() ?? throw new SiwcAuthException("authorization_failed");
                    if (latest.Revision != snapshot.Revision || !string.IsNullOrEmpty(latest.ClientId))
                        throw new SiwcAuthException("authorization_failed");
                    latest.ClientId = callback.ClientId;
                    latest.Revision = Guid.NewGuid().ToString("N");
                    WriteState(latest);
                    snapshot = latest;
                }

                var fields = new Dictionary<string, string>
                {
                    ["grant_type"] = "authorization_code", ["client_id"] = callback.ClientId,
                    ["code"] = callback.Code, ["code_verifier"] = verifier,
                    ["redirect_uri"] = redirect, ["resource"] = Resource,
                };
                using JsonDocument token = await PostTokenAsync(fields, operation.Token).ConfigureAwait(false);
                TokenSet next = ParseTokens(token.RootElement, null);
                using JsonDocument jwks = await GetJsonAsync(JwksEndpoint, operation.Token).ConfigureAwait(false);
                string subject = ValidateIdToken(next.IdToken ?? throw new SiwcAuthException("authorization_failed"),
                    callback.ClientId, nonce, jwks.RootElement);
                if (snapshot.Subject is not null && snapshot.Subject != subject)
                    throw new SiwcAuthException("account_mismatch");
                // A declined plan/offline grant must not replace an existing
                // connection or leave newly issued renewable tokens on disk.
                if (!HasPlanScope(next.Scopes) || next.Access is null || next.Refresh is null)
                {
                    // Revocation can end a renewable session, so do not risk
                    // disturbing any previously connected registration.
                    if (next.Refresh is not null && !HasCredentials(snapshot) && snapshot.Pending is null)
                    {
                        try { await RevokeAsync(new StoredSession { ClientId = callback.ClientId, RefreshToken = next.Refresh }, operation.Token).ConfigureAwait(false); }
                        catch { }
                    }
                    throw new SiwcAuthException("inference_permission_missing");
                }

                await using (FileStream fileLock = await AcquireFileLockAsync(operation.Token).ConfigureAwait(false))
                {
                    StoredSession latest = ReadState() ?? throw new SiwcAuthException("authorization_failed");
                    if (latest.Revision != snapshot.Revision || latest.HostId != snapshot.HostId || latest.ClientId != callback.ClientId ||
                        latest.Subject is not null && latest.Subject != subject)
                        throw new SiwcAuthException("authorization_failed");
                    latest.Subject = subject;
                    latest.Issuer = Issuer;
                    latest.Pending = null;
                    ApplyTokens(latest, next);
                    latest.Revision = Guid.NewGuid().ToString("N");
                    WriteState(latest);
                }
            }
            finally { listener.Stop(); }
        }
        catch (SiwcAuthException) { throw; }
        catch (OperationCanceledException) when (stop.IsCancellationRequested) { throw; }
        catch (OperationCanceledException) { throw new SiwcAuthException("authorization_expired"); }
        catch { throw new SiwcAuthException("authorization_failed"); }
        finally { Exit(); }
    }

    public async Task<string> GetAccessTokenAsync(CancellationToken stop)
    {
        using var operation = CancellationTokenSource.CreateLinkedTokenSource(stop, _lifetime.Token);
        await EnterAsync(operation.Token).ConfigureAwait(false);
        try
        {
            await using FileStream fileLock = await AcquireFileLockAsync(operation.Token).ConfigureAwait(false);
            StoredSession session = ReadState() ?? throw new SiwcAuthException("sign_in_required");
            if (!HasCredentials(session)) throw new SiwcAuthException("sign_in_required");
            if (!HasPlanScope(session.Scopes)) throw new SiwcAuthException("inference_permission_missing");
            if (session.Pending is not null)
            {
                using var recovery = new CancellationTokenSource(TimeSpan.FromSeconds(60));
                await CompletePendingAsync(session, recovery.Token).ConfigureAwait(false);
                operation.Token.ThrowIfCancellationRequested();
            }
            long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            if (session.ExpiresAt > now + 60) return session.AccessToken!;
            if (session.EarliestRefreshAt > now)
            {
                if (session.ExpiresAt > now) return session.AccessToken!;
                throw new SiwcAuthException("refresh_not_ready");
            }

            var fields = new Dictionary<string, string>
            {
                ["grant_type"] = "refresh_token", ["client_id"] = session.ClientId!,
                ["refresh_token"] = session.RefreshToken!, ["resource"] = Resource,
            };
            operation.Token.ThrowIfCancellationRequested();
            // Once sent, finish and persist the rotation even if the caller
            // cancels; the server may already have invalidated the old token.
            using var refreshDeadline = new CancellationTokenSource(TimeSpan.FromSeconds(60));
            bool receivedUncheckpointed = false;
            try
            {
                using JsonDocument response = await PostTokenAsync(fields, refreshDeadline.Token).ConfigureAwait(false);
                receivedUncheckpointed = true;
                TokenSet next = ParseTokens(response.RootElement, session.Scopes);
                if (!HasPlanScope(next.Scopes) || next.Access is null || next.Refresh is null)
                {
                    if (next.Refresh is not null && next.Refresh != session.RefreshToken)
                    {
                        try { await RevokeAsync(new StoredSession { ClientId = session.ClientId, RefreshToken = next.Refresh }, refreshDeadline.Token).ConfigureAwait(false); }
                        catch { }
                    }
                    ClearTokens(session);
                    session.Revision = Guid.NewGuid().ToString("N");
                    WriteState(session);
                    receivedUncheckpointed = false;
                    throw new SiwcAuthException("inference_permission_missing");
                }
                session.Pending = new PendingTokens
                {
                    Access = next.Access, Refresh = next.Refresh, IdToken = next.IdToken,
                    Scopes = next.Scopes, ExpiresAt = next.ExpiresAt, EarliestRefreshAt = next.EarliestRefreshAt,
                };
                session.Revision = Guid.NewGuid().ToString("N");
                WriteState(session);
                receivedUncheckpointed = false;
                await CompletePendingAsync(session, refreshDeadline.Token).ConfigureAwait(false);
                operation.Token.ThrowIfCancellationRequested();
                if (session.ExpiresAt <= DateTimeOffset.UtcNow.ToUnixTimeSeconds())
                    throw new SiwcAuthException("refresh_not_ready");
                return session.AccessToken!;
            }
            catch (Exception error) when (receivedUncheckpointed || error is SiwcAuthException { Code: "sign_in_required" } && session.Pending is null)
            {
                ClearTokens(session);
                session.Revision = Guid.NewGuid().ToString("N");
                WriteState(session);
                throw new SiwcAuthException("sign_in_required");
            }
        }
        catch (SiwcAuthException) { throw; }
        catch (OperationCanceledException) when (stop.IsCancellationRequested) { throw; }
        catch { throw new SiwcAuthException("temporarily_unavailable"); }
        finally { Exit(); }
    }

    private async Task CompletePendingAsync(StoredSession session, CancellationToken cancel)
    {
        PendingTokens pending = session.Pending ?? throw new SiwcAuthException("local_state_unavailable");
        if (pending.IdToken is not null)
        {
            using JsonDocument jwks = await GetJsonAsync(JwksEndpoint, cancel).ConfigureAwait(false);
            try
            {
                string subject = ValidateIdToken(pending.IdToken, session.ClientId!, null, jwks.RootElement);
                if (subject != session.Subject) throw new SiwcAuthException("account_mismatch");
            }
            catch (Exception error) when (error is JsonException or CryptographicException or ArgumentException or SiwcAuthException)
            {
                ClearTokens(session);
                session.Revision = Guid.NewGuid().ToString("N");
                WriteState(session);
                throw new SiwcAuthException("sign_in_required");
            }
        }
        ApplyTokens(session, new TokenSet(pending.Access, pending.Refresh, pending.IdToken,
            pending.Scopes, pending.ExpiresAt, pending.EarliestRefreshAt));
        session.Pending = null;
        session.Revision = Guid.NewGuid().ToString("N");
        WriteState(session);
    }

    public async Task SignOutAsync(CancellationToken stop)
    {
        using var operation = CancellationTokenSource.CreateLinkedTokenSource(stop, _lifetime.Token);
        await EnterAsync(operation.Token).ConfigureAwait(false);
        try
        {
            await using FileStream fileLock = await AcquireFileLockAsync(operation.Token).ConfigureAwait(false);
            StoredSession? session = ReadState();
            if (session is null) return;
            bool unconfirmed = false;
            string? refresh = session.Pending?.Refresh ?? session.RefreshToken;
            if (!string.IsNullOrEmpty(refresh) && !string.IsNullOrEmpty(session.ClientId))
            {
                try { await RevokeAsync(new StoredSession { ClientId = session.ClientId, RefreshToken = refresh }, operation.Token).ConfigureAwait(false); }
                catch { unconfirmed = true; }
            }
            ClearTokens(session);
            session.Revision = Guid.NewGuid().ToString("N");
            WriteState(session);
            if (unconfirmed) throw new SiwcAuthException("revocation_unconfirmed");
        }
        catch (SiwcAuthException) { throw; }
        catch (OperationCanceledException) when (stop.IsCancellationRequested) { throw; }
        catch { throw new SiwcAuthException("local_state_unavailable"); }
        finally { Exit(); }
    }

    private static HttpClient CreateHttpClient() => new(new SocketsHttpHandler
    {
        AllowAutoRedirect = false, UseCookies = false, UseProxy = false, ConnectTimeout = TimeSpan.FromSeconds(10),
    }) { Timeout = TimeSpan.FromSeconds(60) };

    private static void OpenBrowser(Uri uri)
    {
        if (uri.Scheme != Uri.UriSchemeHttps || uri.Host != "auth.openai.com" || uri.AbsolutePath != "/api/accounts/authorize")
            throw new SiwcAuthException("authorization_failed");
        _ = Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
    }

    private static Uri BuildAuthorization(string client, bool registering, string host, string redirect, string state, string nonce, string challenge)
    {
        var values = new Dictionary<string, string>
        {
            ["client_id"] = client, ["ext_agent_host_id"] = host, ["response_type"] = "code",
            ["redirect_uri"] = redirect, ["scope"] = Scopes, ["resource"] = Resource,
            ["state"] = state, ["nonce"] = nonce, ["code_challenge_method"] = "S256", ["code_challenge"] = challenge,
        };
        if (registering) values["agent_name_hint"] = "Prism for ChatGPT";
        var parts = new List<string>();
        foreach (var (key, value) in values) parts.Add(Uri.EscapeDataString(key) + "=" + Uri.EscapeDataString(value));
        return new Uri(AuthorizeEndpoint + "?" + string.Join('&', parts));
    }

    private static async Task<Callback> WaitForCallbackAsync(TcpListener listener, int port, string state, string client, bool registering, CancellationToken stop)
    {
        for (int attempts = 0; attempts < 32; attempts++)
        {
            using TcpClient peer = await listener.AcceptTcpClientAsync(stop).ConfigureAwait(false);
            if (peer.Client.RemoteEndPoint is not IPEndPoint remote || !IPAddress.IsLoopback(remote.Address)) continue;
            using var readTimeout = CancellationTokenSource.CreateLinkedTokenSource(stop);
            readTimeout.CancelAfter(TimeSpan.FromSeconds(4));
            Callback? callback = null;
            string? error = null;
            try
            {
                string request = await ReadRequestAsync(peer.GetStream(), readTimeout.Token).ConfigureAwait(false);
                (callback, error) = ParseCallback(request, port, state, client, registering);
                await ReplyAsync(peer.GetStream(), callback is not null || error is not null, readTimeout.Token).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { throw; }
            catch (Exception e) when (e is IOException or SocketException or OperationCanceledException or FormatException) { }
            if (error is not null) throw new SiwcAuthException(error);
            if (callback is not null) return callback.Value;
        }
        throw new SiwcAuthException("authorization_failed");
    }

    private static async Task<string> ReadRequestAsync(Stream stream, CancellationToken cancel)
    {
        var bytes = new byte[16 * 1024];
        int count = 0;
        while (count < bytes.Length)
        {
            int read = await stream.ReadAsync(bytes.AsMemory(count, 1), cancel).ConfigureAwait(false);
            if (read == 0) throw new IOException();
            count += read;
            if (count >= 4 && bytes[count - 4] == '\r' && bytes[count - 3] == '\n' && bytes[count - 2] == '\r' && bytes[count - 1] == '\n')
                return Encoding.ASCII.GetString(bytes, 0, count);
        }
        throw new IOException();
    }

    private static (Callback? Callback, string? Error) ParseCallback(string request, int port, string expectedState, string requestedClient, bool registering)
    {
        string[] lines = request.Split("\r\n", StringSplitOptions.None);
        if (lines.Length < 3 || !lines[0].StartsWith("GET /auth/callback?", StringComparison.Ordinal) ||
            !(lines[0].EndsWith(" HTTP/1.1", StringComparison.Ordinal) || lines[0].EndsWith(" HTTP/1.0", StringComparison.Ordinal)))
            return (null, null);
        int hostCount = 0;
        foreach (string header in lines[1..])
        {
            if (header.Length == 0) break;
            int colon = header.IndexOf(':');
            if (colon <= 0) return (null, null);
            string name = header[..colon].Trim(), value = header[(colon + 1)..].Trim();
            if (name.Equals("Host", StringComparison.OrdinalIgnoreCase))
            {
                hostCount++;
                if (value != $"127.0.0.1:{port}") return (null, null);
            }
            if (name.Equals("Transfer-Encoding", StringComparison.OrdinalIgnoreCase) ||
                name.Equals("Content-Length", StringComparison.OrdinalIgnoreCase) && value != "0") return (null, null);
        }
        if (hostCount != 1) return (null, null);
        int queryEnd = lines[0].LastIndexOf(" HTTP/", StringComparison.Ordinal);
        string query = lines[0]["GET /auth/callback?".Length..queryEnd];
        if (query.Length > 8192) return (null, null);
        var parameters = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (string part in query.Split('&'))
        {
            if (parameters.Count >= 20) return (null, null);
            int equals = part.IndexOf('=');
            if (equals <= 0) return (null, null);
            string key = DecodeQuery(part[..equals]), value = DecodeQuery(part[(equals + 1)..]);
            if (!parameters.TryAdd(key, value)) return (null, null);
        }
        if (!parameters.TryGetValue("state", out string? actualState) || !FixedEquals(actualState, expectedState)) return (null, null);
        if (parameters.TryGetValue("error", out string? error))
            return (null, error == "access_denied" ? "authorization_denied" : "authorization_failed");
        if (!parameters.TryGetValue("code", out string? code) || !SafeOpaque(code, 2048)) return (null, null);
        parameters.TryGetValue("client_id", out string? suppliedClient);
        string? issued = registering ? suppliedClient : requestedClient;
        if (issued is null || !SafeClientId(issued) || issued == "dynamic_agent_client" ||
            !registering && suppliedClient is not null && suppliedClient != requestedClient) return (null, null);
        return (new Callback(code, issued), null);
    }

    private static string DecodeQuery(string value)
    {
        for (int i = 0; i < value.Length; i++)
        {
            if (value[i] != '%') continue;
            if (i + 2 >= value.Length || !Uri.IsHexDigit(value[i + 1]) || !Uri.IsHexDigit(value[i + 2])) throw new FormatException();
            i += 2;
        }
        return Uri.UnescapeDataString(value.Replace('+', ' '));
    }

    private static async Task ReplyAsync(Stream stream, bool completed, CancellationToken cancel)
    {
        // Remove the one-time authorization code from the browser's address
        // and history as soon as the callback has been received.
        const string script = "history.replaceState(null, '', '/auth/complete');";
        string scriptHash = Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(script)));
        string body = completed
            ? "<!doctype html><meta charset=\"utf-8\"><title>Prism</title><p>Authorization received. You can close this window.</p><script>" + script + "</script>"
            : "Request rejected.";
        byte[] text = Encoding.UTF8.GetBytes(body);
        string header = (completed ? "HTTP/1.1 200 OK\r\n" : "HTTP/1.1 400 Bad Request\r\n") +
            (completed ? "Content-Type: text/html; charset=utf-8\r\n" : "Content-Type: text/plain; charset=utf-8\r\n") +
            "Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\n" +
            "Content-Security-Policy: default-src 'none'; script-src 'sha256-" + scriptHash + "'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'\r\n" +
            "X-Content-Type-Options: nosniff\r\nConnection: close\r\nContent-Length: " + text.Length.ToString(CultureInfo.InvariantCulture) + "\r\n\r\n";
        await stream.WriteAsync(Encoding.ASCII.GetBytes(header), cancel).ConfigureAwait(false);
        await stream.WriteAsync(text, cancel).ConfigureAwait(false);
    }

    private async Task<JsonDocument> PostTokenAsync(Dictionary<string, string> fields, CancellationToken cancel)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, TokenEndpoint) { Content = new FormUrlEncodedContent(fields) };
        using HttpResponseMessage response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancel).ConfigureAwait(false);
        if ((int)response.StatusCode >= 500 || response.StatusCode == HttpStatusCode.TooManyRequests)
            throw new SiwcAuthException("temporarily_unavailable");
        JsonDocument body = await ReadJsonAsync(response, cancel).ConfigureAwait(false);
        if (response.IsSuccessStatusCode) return body;
        string? code = Text(body.RootElement, "error", 128);
        body.Dispose();
        if (code is "invalid_grant" or "invalid_refresh_token" or "token_expired" or "refresh_token_expired" or
            "refresh_token_invalidated" or "refresh_token_reused") throw new SiwcAuthException("sign_in_required");
        throw new SiwcAuthException(response.StatusCode >= HttpStatusCode.InternalServerError ? "temporarily_unavailable" : "authorization_failed");
    }

    private async Task<JsonDocument> GetJsonAsync(string endpoint, CancellationToken cancel)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, endpoint);
        using HttpResponseMessage response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancel).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode) throw new SiwcAuthException("temporarily_unavailable");
        return await ReadJsonAsync(response, cancel).ConfigureAwait(false);
    }

    private static async Task<JsonDocument> ReadJsonAsync(HttpResponseMessage response, CancellationToken cancel)
    {
        if (response.Content.Headers.ContentLength > MaxReplyBytes) throw new SiwcAuthException("authorization_failed");
        await using Stream input = await response.Content.ReadAsStreamAsync(cancel).ConfigureAwait(false);
        using var output = new MemoryStream();
        var buffer = new byte[8192];
        while (true)
        {
            int count = await input.ReadAsync(buffer, cancel).ConfigureAwait(false);
            if (count == 0) break;
            if (output.Length + count > MaxReplyBytes) throw new SiwcAuthException("authorization_failed");
            output.Write(buffer, 0, count);
        }
        try { return JsonDocument.Parse(output.ToArray(), new JsonDocumentOptions { MaxDepth = 32 }); }
        catch (JsonException) { throw new SiwcAuthException("authorization_failed"); }
    }

    private static TokenSet ParseTokens(JsonElement response, string[]? priorScopes)
    {
        if (response.ValueKind != JsonValueKind.Object || !Unique(response)) throw new SiwcAuthException("authorization_failed");
        string? access = Text(response, "access_token", 32768), refresh = Text(response, "refresh_token", 32768);
        string? id = Text(response, "id_token", 32768), tokenType = Text(response, "token_type", 32);
        string? scope = Text(response, "scope", 4096);
        string[] granted = scope is null ? priorScopes ?? [] : scope.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (granted.Length > 64) throw new SiwcAuthException("authorization_failed");
        if (access is not null && !SafeOpaque(access, 32768) || refresh is not null && !SafeOpaque(refresh, 32768) ||
            id is not null && !SafeOpaque(id, 32768)) throw new SiwcAuthException("authorization_failed");
        long expiresAt = 0;
        if (access is not null)
        {
            if (!string.Equals(tokenType, "Bearer", StringComparison.OrdinalIgnoreCase) ||
                !response.TryGetProperty("expires_in", out var expiry) || expiry.ValueKind != JsonValueKind.Number ||
                !expiry.TryGetInt64(out long seconds) || seconds is < 1 or > 86400)
                throw new SiwcAuthException("authorization_failed");
            expiresAt = DateTimeOffset.UtcNow.ToUnixTimeSeconds() + seconds;
        }
        if (HasPlanScope(granted) && (access is null || refresh is null))
            throw new SiwcAuthException("authorization_failed");
        long earliest = 0;
        if (response.TryGetProperty("earliest_refresh_at", out var firstRefresh) && firstRefresh.ValueKind != JsonValueKind.Null)
        {
            if (firstRefresh.ValueKind == JsonValueKind.Number && firstRefresh.TryGetInt64(out long numeric)) earliest = numeric;
            else if (firstRefresh.ValueKind == JsonValueKind.String && DateTimeOffset.TryParse(firstRefresh.GetString(),
                CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var timestamp)) earliest = timestamp.ToUnixTimeSeconds();
            else throw new SiwcAuthException("authorization_failed");
            if (earliest < 0 || earliest > DateTimeOffset.UtcNow.AddYears(1).ToUnixTimeSeconds())
                throw new SiwcAuthException("authorization_failed");
        }
        return new TokenSet(access, refresh, id, granted, expiresAt, earliest);
    }

    private static string ValidateIdToken(string token, string clientId, string? nonce, JsonElement jwks)
    {
        if (!SafeOpaque(token, 32768)) throw new SiwcAuthException("authorization_failed");
        string[] pieces = token.Split('.');
        if (pieces.Length != 3) throw new SiwcAuthException("authorization_failed");
        byte[] headerBytes = DecodeBase64Url(pieces[0], 4096), payloadBytes = DecodeBase64Url(pieces[1], 16384);
        byte[] signature = DecodeBase64Url(pieces[2], 1024);
        using JsonDocument header = JsonDocument.Parse(headerBytes, new JsonDocumentOptions { MaxDepth = 8 });
        using JsonDocument payload = JsonDocument.Parse(payloadBytes, new JsonDocumentOptions { MaxDepth = 8 });
        JsonElement h = header.RootElement, p = payload.RootElement;
        if (h.ValueKind != JsonValueKind.Object || p.ValueKind != JsonValueKind.Object || !Unique(h) || !Unique(p) ||
            Text(h, "alg", 16) != "RS256" || Text(h, "kid", 256) is not { } kid ||
            h.TryGetProperty("crit", out _) || h.TryGetProperty("jku", out _) || h.TryGetProperty("x5u", out _))
            throw new SiwcAuthException("authorization_failed");
        if (jwks.ValueKind != JsonValueKind.Object || !Unique(jwks) || !jwks.TryGetProperty("keys", out var keys) ||
            keys.ValueKind != JsonValueKind.Array || keys.GetArrayLength() > 64) throw new SiwcAuthException("authorization_failed");
        RSAParameters? chosen = null;
        foreach (JsonElement key in keys.EnumerateArray())
        {
            if (key.ValueKind != JsonValueKind.Object || !Unique(key)) throw new SiwcAuthException("authorization_failed");
            if (Text(key, "kid", 256) != kid) continue;
            if (chosen is not null || Text(key, "kty", 16) != "RSA" || Text(key, "alg", 16) != "RS256" ||
                Text(key, "use", 16) is { } use && use != "sig") throw new SiwcAuthException("authorization_failed");
            byte[] modulus = DecodeBase64Url(Text(key, "n", 2048) ?? "", 1024);
            byte[] exponent = DecodeBase64Url(Text(key, "e", 32) ?? "", 8);
            if (modulus.Length is < 256 or > 1024 || exponent.Length == 0) throw new SiwcAuthException("authorization_failed");
            chosen = new RSAParameters { Modulus = modulus, Exponent = exponent };
        }
        if (chosen is null) throw new SiwcAuthException("authorization_failed");
        using RSA rsa = RSA.Create();
        rsa.ImportParameters(chosen.Value);
        if (!rsa.VerifyData(Encoding.ASCII.GetBytes(pieces[0] + "." + pieces[1]), signature, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1))
            throw new SiwcAuthException("authorization_failed");
        long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        if (Text(p, "iss", 256) != Issuer || !AudienceMatches(p, clientId) ||
            !p.TryGetProperty("exp", out var expires) || !expires.TryGetInt64(out long exp) || exp <= now ||
            p.TryGetProperty("nbf", out var notBefore) && (!notBefore.TryGetInt64(out long nbf) || nbf > now + 60) ||
            !p.TryGetProperty("iat", out var issued) || !issued.TryGetInt64(out long iat) || iat > now + 60 ||
            nonce is not null && !FixedEquals(Text(p, "nonce", 256), nonce) ||
            Text(p, "sub", 512) is not { } subject || !SafeOpaque(subject, 512))
            throw new SiwcAuthException("authorization_failed");
        return subject;
    }

    private static bool AudienceMatches(JsonElement payload, string expected)
    {
        if (!payload.TryGetProperty("aud", out var aud)) return false;
        if (payload.TryGetProperty("azp", out var authorizedParty) &&
            (authorizedParty.ValueKind != JsonValueKind.String || authorizedParty.GetString() != expected)) return false;
        if (aud.ValueKind == JsonValueKind.String) return aud.GetString() == expected;
        if (aud.ValueKind != JsonValueKind.Array || aud.GetArrayLength() is < 1 or > 16) return false;
        bool found = false;
        foreach (JsonElement item in aud.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.String) return false;
            if (item.GetString() == expected) found = true;
        }
        return found && (aud.GetArrayLength() == 1 || Text(payload, "azp", 256) == expected);
    }

    private async Task RevokeAsync(StoredSession session, CancellationToken cancel)
    {
        using JsonDocument discovery = await GetJsonAsync(DiscoveryEndpoint, cancel).ConfigureAwait(false);
        if (!Unique(discovery.RootElement) || Text(discovery.RootElement, "issuer", 256) != Issuer ||
            Text(discovery.RootElement, "revocation_endpoint", 256) != RevokeEndpoint)
            throw new SiwcAuthException("revocation_unconfirmed");
        for (int attempt = 0; attempt < 3; attempt++)
        {
            try
            {
                using var request = new HttpRequestMessage(HttpMethod.Post, RevokeEndpoint)
                {
                    Content = new FormUrlEncodedContent(new Dictionary<string, string>
                    {
                        ["token"] = session.RefreshToken!, ["token_type_hint"] = "refresh_token", ["client_id"] = session.ClientId!,
                    }),
                };
                using HttpResponseMessage response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancel).ConfigureAwait(false);
                if (response.StatusCode == HttpStatusCode.OK) return;
                if ((int)response.StatusCode < 500) throw new SiwcAuthException("revocation_unconfirmed");
            }
            catch (HttpRequestException) when (attempt < 2) { }
            if (attempt < 2) await Task.Delay(250 * (attempt + 1), cancel).ConfigureAwait(false);
        }
        throw new SiwcAuthException("revocation_unconfirmed");
    }

    private async Task EnterAsync(CancellationToken cancel)
    {
        if (_disposed) throw new SiwcAuthException("temporarily_unavailable");
        await _gate.WaitAsync(cancel).ConfigureAwait(false);
        if (_disposed)
        {
            _gate.Release();
            throw new SiwcAuthException("temporarily_unavailable");
        }
    }

    private void Exit()
    {
        _gate.Release();
        if (_disposed) _http.Dispose();
    }

    private async Task<FileStream> AcquireFileLockAsync(CancellationToken cancel)
    {
        RequireOrdinaryPath(_lockFile);
        Directory.CreateDirectory(_directory);
        RequireOrdinaryPath(_lockFile);
        var time = Stopwatch.StartNew();
        while (time.Elapsed < TimeSpan.FromSeconds(10))
        {
            cancel.ThrowIfCancellationRequested();
            try { return new FileStream(_lockFile, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None); }
            catch (IOException) { await Task.Delay(50, cancel).ConfigureAwait(false); }
        }
        throw new SiwcAuthException("temporarily_unavailable");
    }

    private StoredSession? ReadState()
    {
        RequireOrdinaryPath(_stateFile);
        if (!File.Exists(_stateFile)) return null;
        using var stream = new FileStream(_stateFile, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        if (stream.Length is < 1 or > MaxStateBytes) throw new SiwcAuthException("local_state_unavailable");
        byte[] encrypted = new byte[checked((int)stream.Length)];
        stream.ReadExactly(encrypted);
        if (stream.Length != encrypted.Length) throw new SiwcAuthException("local_state_unavailable");
        byte[] plain = Dpapi(encrypted, false);
        try
        {
            StoredSession? session = JsonSerializer.Deserialize<StoredSession>(plain);
            if (session is null || !ValidState(session)) throw new SiwcAuthException("local_state_unavailable");
            return session;
        }
        finally { CryptographicOperations.ZeroMemory(plain); }
    }

    private void WriteState(StoredSession state)
    {
        if (!ValidState(state)) throw new SiwcAuthException("local_state_unavailable");
        RequireOrdinaryPath(_stateFile);
        Directory.CreateDirectory(_directory);
        RequireOrdinaryPath(_stateFile);
        byte[] plain = JsonSerializer.SerializeToUtf8Bytes(state);
        byte[] encrypted;
        try { encrypted = Dpapi(plain, true); }
        finally { CryptographicOperations.ZeroMemory(plain); }
        string temp = Path.Combine(_directory, ".siwc-" + Guid.NewGuid().ToString("N") + ".tmp");
        try
        {
            using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None, 4096, FileOptions.WriteThrough))
            {
                output.Write(encrypted); output.Flush(flushToDisk: true);
            }
            RequireOrdinaryPath(_stateFile);
            for (int attempt = 0; ; attempt++)
            {
                try { File.Move(temp, _stateFile, true); break; }
                catch (IOException) when (attempt < 4) { Thread.Sleep(30 * (attempt + 1)); }
            }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(encrypted);
            if (File.Exists(temp)) File.Delete(temp);
        }
    }

    private static bool ValidState(StoredSession state)
    {
        return state.HostId is not null && state.HostId.StartsWith("urn:uuid:", StringComparison.Ordinal) &&
            Guid.TryParseExact(state.HostId[9..], "D", out _) && Guid.TryParseExact(state.Revision, "N", out _) &&
            (state.ClientId is null || SafeClientId(state.ClientId)) &&
            (state.Subject is null || SafeOpaque(state.Subject, 512)) &&
            (state.Issuer is null || state.Issuer == Issuer) &&
            (state.AccessToken is null || SafeOpaque(state.AccessToken, 32768)) &&
            (state.RefreshToken is null || SafeOpaque(state.RefreshToken, 32768)) &&
            (state.IdToken is null || SafeOpaque(state.IdToken, 32768)) &&
            state.Scopes is not null && state.Scopes.Length <= 64 &&
            (state.Pending is null || ValidPending(state.Pending));
    }

    private static bool ValidPending(PendingTokens pending) =>
        SafeOpaque(pending.Access, 32768) && SafeOpaque(pending.Refresh, 32768) &&
        (pending.IdToken is null || SafeOpaque(pending.IdToken, 32768)) &&
        pending.Scopes is not null && pending.Scopes.Length <= 64 && HasPlanScope(pending.Scopes) &&
        pending.ExpiresAt > 0 && pending.EarliestRefreshAt >= 0;

    private static bool HasCredentials(StoredSession state) =>
        state.Issuer == Issuer && !string.IsNullOrEmpty(state.Subject) && !string.IsNullOrEmpty(state.ClientId) &&
        !string.IsNullOrEmpty(state.AccessToken) && !string.IsNullOrEmpty(state.RefreshToken);

    private static void ApplyTokens(StoredSession state, TokenSet tokens)
    {
        state.AccessToken = tokens.Access; state.RefreshToken = tokens.Refresh;
        if (tokens.IdToken is not null) state.IdToken = tokens.IdToken;
        state.Scopes = tokens.Scopes; state.ExpiresAt = tokens.ExpiresAt; state.EarliestRefreshAt = tokens.EarliestRefreshAt;
    }

    private static void ClearTokens(StoredSession state)
    {
        state.AccessToken = state.RefreshToken = state.IdToken = null;
        state.Scopes = []; state.ExpiresAt = 0; state.EarliestRefreshAt = 0; state.Pending = null;
    }

    private static bool HasScope(string[]? scopes, string scope) => scopes is not null && Array.IndexOf(scopes, scope) >= 0;
    private static bool HasPlanScope(string[]? scopes) => HasScope(scopes, "resource.invoke") &&
        HasScope(scopes, RequiredScope) && HasScope(scopes, "offline_access");
    private static bool SafeClientId(string value) => Regex.IsMatch(value, @"\A[A-Za-z0-9._~-]{1,256}\z");
    private static bool SafeOpaque(string? value, int max)
    {
        if (string.IsNullOrEmpty(value) || value.Length > max) return false;
        foreach (char c in value) if (c < 0x21 || c > 0x7e) return false;
        return true;
    }

    private static bool FixedEquals(string? left, string right)
    {
        if (left is null || left.Length > 512 || right.Length > 512) return false;
        return CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(left), Encoding.UTF8.GetBytes(right));
    }

    private static bool Unique(JsonElement obj)
    {
        if (obj.ValueKind != JsonValueKind.Object) return false;
        var names = new HashSet<string>(StringComparer.Ordinal);
        foreach (var property in obj.EnumerateObject()) if (!names.Add(property.Name)) return false;
        return true;
    }

    private static string? Text(JsonElement obj, string name, int max)
    {
        if (obj.ValueKind != JsonValueKind.Object || !obj.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.String) return null;
        string? text = value.GetString();
        return text is not null && text.Length <= max ? text : null;
    }

    private static string RandomUrl(int bytes) => Base64Url(RandomNumberGenerator.GetBytes(bytes));
    private static string Base64Url(byte[] value) => Convert.ToBase64String(value).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    private static byte[] DecodeBase64Url(string value, int maximum)
    {
        if (value.Length == 0 || value.Length > maximum * 2 || !Regex.IsMatch(value, @"\A[A-Za-z0-9_-]+\z"))
            throw new SiwcAuthException("authorization_failed");
        try
        {
            string padded = value.Replace('-', '+').Replace('_', '/');
            padded += new string('=', (4 - padded.Length % 4) % 4);
            byte[] decoded = Convert.FromBase64String(padded);
            if (decoded.Length > maximum || Base64Url(decoded) != value) throw new SiwcAuthException("authorization_failed");
            return decoded;
        }
        catch (FormatException) { throw new SiwcAuthException("authorization_failed"); }
    }

    private static void RequireOrdinaryPath(string path)
    {
        for (string? current = path; current is not null; current = Path.GetDirectoryName(current))
            if (Path.Exists(current) && (File.GetAttributes(current) & FileAttributes.ReparsePoint) != 0)
                throw new SiwcAuthException("local_state_unavailable");
    }

    private static byte[] Dpapi(byte[] input, bool protect)
    {
        if (!OperatingSystem.IsWindows()) throw new SiwcAuthException("local_state_unavailable");
        DATA_BLOB data = Blob(input), entropy = Blob(Entropy), output = default;
        try
        {
            bool ok = protect
                ? CryptProtectData(ref data, IntPtr.Zero, ref entropy, IntPtr.Zero, IntPtr.Zero, 1, out output)
                : CryptUnprotectData(ref data, IntPtr.Zero, ref entropy, IntPtr.Zero, IntPtr.Zero, 1, out output);
            if (!ok || output.cbData < 0 || output.cbData > MaxStateBytes) throw new SiwcAuthException("local_state_unavailable");
            byte[] result = new byte[output.cbData];
            Marshal.Copy(output.pbData, result, 0, result.Length);
            return result;
        }
        finally
        {
            FreeBlob(data, false); FreeBlob(entropy, false); FreeBlob(output, true);
        }
    }

    private static DATA_BLOB Blob(byte[] bytes)
    {
        IntPtr pointer = Marshal.AllocHGlobal(bytes.Length);
        Marshal.Copy(bytes, 0, pointer, bytes.Length);
        return new DATA_BLOB { cbData = bytes.Length, pbData = pointer };
    }

    private static void FreeBlob(DATA_BLOB blob, bool local)
    {
        if (blob.pbData == IntPtr.Zero) return;
        if (blob.cbData > 0 && blob.cbData <= MaxStateBytes) Marshal.Copy(new byte[blob.cbData], 0, blob.pbData, blob.cbData);
        if (local) _ = LocalFree(blob.pbData); else Marshal.FreeHGlobal(blob.pbData);
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct DATA_BLOB { public int cbData; public IntPtr pbData; }
    [DllImport("crypt32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool CryptProtectData(ref DATA_BLOB data, IntPtr description, ref DATA_BLOB entropy,
        IntPtr reserved, IntPtr prompt, uint flags, out DATA_BLOB output);
    [DllImport("crypt32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool CryptUnprotectData(ref DATA_BLOB data, IntPtr description, ref DATA_BLOB entropy,
        IntPtr reserved, IntPtr prompt, uint flags, out DATA_BLOB output);
    [DllImport("kernel32.dll")]
    private static extern IntPtr LocalFree(IntPtr memory);

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        _lifetime.Cancel();
        if (_gate.Wait(0))
        {
            try { _http.Dispose(); }
            finally { _gate.Release(); }
        }
    }

    private sealed class StoredSession
    {
        public string? HostId { get; set; }
        public string? Revision { get; set; }
        public string? ClientId { get; set; }
        public string? Issuer { get; set; }
        public string? Subject { get; set; }
        public string? IdToken { get; set; }
        public string? AccessToken { get; set; }
        public string? RefreshToken { get; set; }
        public string[] Scopes { get; set; } = [];
        public long ExpiresAt { get; set; }
        public long EarliestRefreshAt { get; set; }
        public PendingTokens? Pending { get; set; }
    }

    private sealed class PendingTokens
    {
        public string? Access { get; set; }
        public string? Refresh { get; set; }
        public string? IdToken { get; set; }
        public string[] Scopes { get; set; } = [];
        public long ExpiresAt { get; set; }
        public long EarliestRefreshAt { get; set; }
    }

    private readonly record struct Callback(string Code, string ClientId);
    private readonly record struct TokenSet(string? Access, string? Refresh, string? IdToken, string[] Scopes, long ExpiresAt, long EarliestRefreshAt);
}
