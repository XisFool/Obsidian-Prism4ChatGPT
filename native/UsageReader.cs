using System;
using System.Diagnostics;
using System.IO;
using System.Text.Json;

public readonly record struct ContextUsage(long Used, long Limit);

internal sealed class UsageReader
{
    // Codex writes one JSON object per line. These limits keep a damaged or
    // unexpectedly large session from making the UI poll unbounded data.
    private const int MaxDirectories = 16_384;
    private const int MaxCandidates = 64;
    private const int MaxHeaderBytes = 1024 * 1024;
    private const int MaxLineBytes = 4 * 1024 * 1024;
    private const int MaxTailBytes = 16 * 1024 * 1024;
    private const int MaxDiscoveryMilliseconds = 2_000;

    private static readonly EnumerationOptions Enumeration = new()
    {
        AttributesToSkip = 0,
        IgnoreInaccessible = false,
        MatchCasing = MatchCasing.CaseInsensitive,
        RecurseSubdirectories = false,
        ReturnSpecialDirectories = false,
    };

    private readonly string _sessions;
    private readonly object _gate = new();
    private CacheEntry? _cache;

    public UsageReader(string codexHome)
    {
        _sessions = Path.Combine(codexHome, "sessions");
    }

    public ContextUsage? Read(Guid activeId)
    {
        if (activeId == Guid.Empty)
            return null;

        lock (_gate)
        {
            try
            {
                if (!TryFindSession(activeId, out string? path, out FileStamp stamp) || path is null)
                {
                    _cache = null;
                    return null;
                }

                if (_cache is { } cached && cached.Id == activeId &&
                    string.Equals(cached.Path, path, StringComparison.OrdinalIgnoreCase) && cached.Stamp == stamp)
                {
                    if (GetStamp(path) == stamp) return cached.Usage;
                    _cache = null;
                    return null;
                }

                _cache = null;
                using var stream = OpenRead(path);
                // Verify again on the same handle used to read events: a file may
                // have been replaced after discovery.
                if (stream.Length != stamp.Length || ReadSessionId(stream, stamp.Length, activeId) != Identity.Match)
                    return null;

                ContextUsage? usage = ReadLatestUsage(stream, stamp.Length);
                if (stream.Length != stamp.Length || GetStamp(path) != stamp)
                {
                    _cache = null;
                    return null;
                }

                _cache = new CacheEntry(activeId, path, stamp, usage);
                return usage;
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or
                System.Security.SecurityException or ArgumentException or NotSupportedException or JsonException)
            {
                _cache = null;
                return null;
            }
        }
    }

    private bool TryFindSession(Guid activeId, out string? found, out FileStamp foundStamp)
    {
        found = null;
        foundStamp = default;
        if (!Directory.Exists(_sessions))
            return true;

        var clock = Stopwatch.StartNew();
        int directories = 0;
        int candidates = 0;
        string id = activeId.ToString("D");
        string pattern = $"*{id}*.jsonl";

        // Only inspect Codex's sessions/yyyy/mm/dd layout. File contents are
        // opened only after the filename has matched the active UUID.
        foreach (string year in Directory.EnumerateDirectories(_sessions, "*", Enumeration))
        {
            if (OverDiscoveryLimit(++directories, clock)) return false;
            if (!IsDatePart(year, 4, 1, 9999)) continue;
            if (IsReparsePoint(year)) return false;

            foreach (string month in Directory.EnumerateDirectories(year, "*", Enumeration))
            {
                if (OverDiscoveryLimit(++directories, clock)) return false;
                if (!IsDatePart(month, 2, 1, 12)) continue;
                if (IsReparsePoint(month)) return false;

                foreach (string day in Directory.EnumerateDirectories(month, "*", Enumeration))
                {
                    if (OverDiscoveryLimit(++directories, clock)) return false;
                    if (!IsDatePart(day, 2, 1, 31)) continue;
                    if (IsReparsePoint(day)) return false;

                    foreach (string path in Directory.EnumerateFiles(day, pattern, Enumeration))
                    {
                        if (++candidates > MaxCandidates || clock.ElapsedMilliseconds > MaxDiscoveryMilliseconds)
                            return false;
                        string filename = Path.GetFileName(path);
                        if (!filename.Contains(id, StringComparison.OrdinalIgnoreCase) ||
                            !filename.EndsWith(".jsonl", StringComparison.OrdinalIgnoreCase))
                            continue;

                        if (IsReparsePoint(path)) return false;
                        FileStamp before = GetStamp(path);
                        using var stream = OpenRead(path);
                        if (stream.Length != before.Length) return false;
                        Identity identity = ReadSessionId(stream, before.Length, activeId);
                        if (stream.Length != before.Length || GetStamp(path) != before) return false;
                        if (identity == Identity.Unknown) return false;
                        if (identity == Identity.Other) continue;
                        if (found is not null) return false;
                        found = path;
                        foundStamp = before;
                    }
                    if (clock.ElapsedMilliseconds > MaxDiscoveryMilliseconds) return false;
                }
            }
        }

        return true;
    }

    private static bool OverDiscoveryLimit(int count, Stopwatch clock) =>
        count > MaxDirectories || clock.ElapsedMilliseconds > MaxDiscoveryMilliseconds;

    private static bool IsDatePart(string path, int width, int minimum, int maximum)
    {
        string name = Path.GetFileName(path);
        if (name.Length != width) return false;
        int value = 0;
        foreach (char c in name)
        {
            if (c < '0' || c > '9') return false;
            value = value * 10 + (c - '0');
        }
        return value >= minimum && value <= maximum;
    }

    private static bool IsReparsePoint(string path) =>
        (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0;

    private static FileStream OpenRead(string path) =>
        new(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);

    private static FileStamp GetStamp(string path)
    {
        var info = new FileInfo(path);
        info.Refresh();
        if (!info.Exists) throw new FileNotFoundException();
        return new FileStamp(info.Length, info.CreationTimeUtc, info.LastWriteTimeUtc);
    }

    private static Identity ReadSessionId(FileStream stream, long length, Guid activeId)
    {
        stream.Position = 0;
        using var line = new MemoryStream();
        var buffer = new byte[4096];
        long remaining = Math.Min(length, MaxHeaderBytes);
        while (remaining > 0)
        {
            int count = stream.Read(buffer, 0, (int)Math.Min(buffer.Length, remaining));
            if (count == 0) return Identity.Unknown;
            remaining -= count;
            int newline = Array.IndexOf(buffer, (byte)'\n', 0, count);
            int copy = newline < 0 ? count : newline;
            line.Write(buffer, 0, copy);
            if (newline < 0) continue;

            ReadOnlyMemory<byte> data = JsonLine(line);
            using JsonDocument json = JsonDocument.Parse(data);
            JsonElement root = json.RootElement;
            if (!TryProperty(root, "type", out JsonElement type) || type.ValueKind != JsonValueKind.String ||
                type.GetString() != "session_meta" ||
                !TryProperty(root, "payload", out JsonElement payload) ||
                !TryProperty(payload, "id", out JsonElement id) || id.ValueKind != JsonValueKind.String ||
                !Guid.TryParse(id.GetString(), out Guid sessionId))
                return Identity.Unknown;

            return sessionId == activeId ? Identity.Match : Identity.Other;
        }

        // A header without a newline may still be in the middle of an append.
        return Identity.Unknown;
    }

    private static ContextUsage? ReadLatestUsage(FileStream stream, long length)
    {
        var buffer = new byte[16 * 1024];
        using var line = new MemoryStream();
        long position = length;
        int budget = MaxTailBytes;
        bool foundEndOfCompleteLine = false;

        while (position > 0 && budget > 0)
        {
            int count = (int)Math.Min(Math.Min(position, buffer.Length), budget);
            position -= count;
            budget -= count;
            stream.Position = position;
            stream.ReadExactly(buffer, 0, count);

            for (int i = count - 1; i >= 0; i--)
            {
                byte current = buffer[i];
                if (!foundEndOfCompleteLine)
                {
                    // Discard a trailing partial line, even when it happens to
                    // be parseable JSON. Only a newline completes an append.
                    if (current == (byte)'\n') foundEndOfCompleteLine = true;
                    continue;
                }

                if (current == (byte)'\n')
                {
                    if (TryReadUsageLine(line, out ContextUsage? usage)) return usage;
                    line.SetLength(0);
                }
                else
                {
                    // A line that cannot be inspected may itself be the newest
                    // token event, so do not fall back to an older measurement.
                    if (line.Length >= MaxLineBytes) return null;
                    line.WriteByte(current);
                }
            }
        }

        if (position == 0 && foundEndOfCompleteLine && line.Length > 0 &&
            TryReadUsageLine(line, out ContextUsage? firstUsage))
            return firstUsage;
        return null;
    }

    // True means this line determines the result, including an invalid latest
    // token event. False means it is a complete, unrelated event.
    private static bool TryReadUsageLine(MemoryStream reversed, out ContextUsage? usage)
    {
        usage = null;
        int length = checked((int)reversed.Length);
        byte[] bytes = reversed.GetBuffer();
        Array.Reverse(bytes, 0, length);
        ReadOnlyMemory<byte> data = JsonLine(reversed);
        if (IsWhitespace(data.Span)) return false;

        using JsonDocument json = JsonDocument.Parse(data);
        JsonElement root = json.RootElement;
        if (!TryProperty(root, "type", out JsonElement type) || type.ValueKind != JsonValueKind.String)
            return true;
        if (type.GetString() != "event_msg") return false;
        if (!TryProperty(root, "payload", out JsonElement payload) ||
            !TryProperty(payload, "type", out JsonElement payloadType) || payloadType.ValueKind != JsonValueKind.String)
            return true;
        if (payloadType.GetString() != "token_count") return false;

        if (TryProperty(payload, "info", out JsonElement info) &&
            TryProperty(info, "last_token_usage", out JsonElement last) &&
            TryProperty(last, "total_tokens", out JsonElement total) && total.ValueKind == JsonValueKind.Number &&
            total.TryGetInt64(out long used) && used >= 0 &&
            TryProperty(info, "model_context_window", out JsonElement window) && window.ValueKind == JsonValueKind.Number &&
            window.TryGetInt64(out long limit) && limit > 0)
            usage = new ContextUsage(used, limit);
        return true;
    }

    private static ReadOnlyMemory<byte> JsonLine(MemoryStream line)
    {
        int start = 0;
        int length = checked((int)line.Length);
        byte[] bytes = line.GetBuffer();
        if (length >= 3 && bytes[0] == 0xef && bytes[1] == 0xbb && bytes[2] == 0xbf)
        {
            start = 3;
            length -= 3;
        }
        if (length > 0 && bytes[start + length - 1] == (byte)'\r') length--;
        return new ReadOnlyMemory<byte>(bytes, start, length);
    }

    private static bool IsWhitespace(ReadOnlySpan<byte> bytes)
    {
        foreach (byte value in bytes)
            if (value != (byte)' ' && value != (byte)'\t' && value != (byte)'\r') return false;
        return true;
    }

    private static bool TryProperty(JsonElement value, string name, out JsonElement property)
    {
        if (value.ValueKind == JsonValueKind.Object) return value.TryGetProperty(name, out property);
        property = default;
        return false;
    }

    private enum Identity { Unknown, Other, Match }
    private readonly record struct FileStamp(long Length, DateTime CreationTimeUtc, DateTime LastWriteTimeUtc);
    private sealed record CacheEntry(Guid Id, string Path, FileStamp Stamp, ContextUsage? Usage);
}
