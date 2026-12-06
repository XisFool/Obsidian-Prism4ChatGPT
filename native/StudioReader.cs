using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

internal static class StudioReader
{
    private const int MaxDirectories = 8_192;
    private const int MaxFiles = 1_000;
    private const int MaxHeaderBytes = 256 * 1024;
    private const int MaxTotalHeaderBytes = 8 * 1024 * 1024;
    private const int MaxMilliseconds = 4_000;
    private const string UnknownWorkspace = "未指定工作区";

    public static JsonObject Read(string codexHome)
    {
        if (string.IsNullOrWhiteSpace(codexHome) || !Path.IsPathFullyQualified(codexHome) ||
            codexHome.StartsWith("\\\\", StringComparison.Ordinal))
            throw new ArgumentException("Studio requires a local Codex directory.");

        string root = Path.Combine(Path.GetFullPath(codexHome), "sessions");
        var rows = new Dictionary<Guid, Session>();
        var scan = new Scan();
        FileAttributes attributes;
        try { attributes = File.GetAttributes(root); }
        catch (FileNotFoundException) { return Result(rows, false); }
        catch (DirectoryNotFoundException) { return Result(rows, false); }
        if ((attributes & FileAttributes.Directory) == 0) throw new IOException("Studio sessions location is not a directory.");
        RequireOrdinaryPath(root);

        foreach (string year in DateDirectories(root, 4, 1, 9999, scan))
        {
            if (scan.Stop) break;
            foreach (string month in DateDirectories(year, 2, 1, 12, scan))
            {
                if (scan.Stop) break;
                foreach (string day in DateDirectories(month, 2, 1, 31, scan))
                {
                    if (scan.Stop) break;
                    foreach (string file in CandidateFiles(day, scan))
                    {
                        if (scan.Stop) break;
                        try
                        {
                            if (IsReparse(file)) { scan.Truncated = true; continue; }
                            string name = Path.GetFileNameWithoutExtension(file);
                            if (name.Length < 36 || !Guid.TryParseExact(name[^36..], "D", out Guid id)) continue;
                            using var stream = new FileStream(file, FileMode.Open, FileAccess.Read,
                                FileShare.ReadWrite | FileShare.Delete, 1, FileOptions.SequentialScan);
                            Header? header = ReadHeader(stream, id, scan);
                            if (scan.Stop) break;
                            if (header is null) { scan.Truncated = true; continue; }
                            if (header.Value.IsChild) continue;
                            DateTime updated = File.GetLastWriteTimeUtc(file);
                            if (updated.Year < 2000 || updated > DateTime.UtcNow.AddMinutes(5))
                            {
                                scan.Truncated = true;
                                continue;
                            }
                            var session = new Session(updated, header.Value.Workspace);
                            if (!rows.TryGetValue(id, out var previous) || previous.UpdatedAt < updated)
                                rows[id] = session;
                        }
                        catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException)
                        {
                            scan.Truncated = true;
                        }
                    }
                    if (scan.FileLimit) { scan.Stop = true; break; }
                }
            }
        }
        return Result(rows, scan.Truncated);
    }

    private static JsonObject Result(Dictionary<Guid, Session> rows, bool truncated)
    {
        var items = new List<Session>(rows.Values);
        items.Sort((left, right) => right.UpdatedAt.CompareTo(left.UpdatedAt));
        var sessions = new JsonArray();
        foreach (Session item in items)
        {
            sessions.Add(new JsonObject
            {
                ["updatedAt"] = item.UpdatedAt.ToString("O", CultureInfo.InvariantCulture),
                ["workspace"] = item.Workspace,
            });
        }
        return new JsonObject { ["sessions"] = sessions, ["truncated"] = truncated };
    }

    private static List<string> DateDirectories(string parent, int width, int minimum, int maximum, Scan scan)
    {
        var result = new List<string>();
        foreach (string path in Directory.EnumerateDirectories(parent))
        {
            if (++scan.Directories > MaxDirectories || scan.Expired()) { scan.Limit(); break; }
            string name = Path.GetFileName(path);
            if (!IsDatePart(name, width, minimum, maximum)) continue;
            try
            {
                if (IsReparse(path)) { scan.Truncated = true; continue; }
                result.Add(path);
            }
            catch (IOException) { scan.Truncated = true; }
        }
        result.Sort((left, right) => string.CompareOrdinal(right, left));
        return result;
    }

    private static List<string> CandidateFiles(string day, Scan scan)
    {
        var result = new List<string>();
        foreach (string file in Directory.EnumerateFiles(day, "*.jsonl"))
        {
            if (scan.Expired()) { scan.Limit(); break; }
            string name = Path.GetFileNameWithoutExtension(file);
            if (name.Length < 36 || !Guid.TryParseExact(name[^36..], "D", out _)) continue;
            if (++scan.Files > MaxFiles) { scan.FileLimit = true; scan.Truncated = true; break; }
            result.Add(file);
        }
        result.Sort((left, right) => string.CompareOrdinal(right, left));
        return result;
    }

    private static bool IsDatePart(string name, int width, int minimum, int maximum)
    {
        if (name.Length != width) return false;
        int value = 0;
        foreach (char c in name)
        {
            if (c < '0' || c > '9') return false;
            value = value * 10 + c - '0';
        }
        return value >= minimum && value <= maximum;
    }

    private static bool IsReparse(string path) => (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0;

    private static void RequireOrdinaryPath(string path)
    {
        for (string? current = path; current is not null; current = Path.GetDirectoryName(current))
            if (IsReparse(current)) throw new IOException("Studio cannot read a linked sessions directory.");
    }

    private static Header? ReadHeader(FileStream stream, Guid expectedId, Scan scan)
    {
        // Disable FileStream read-ahead and stop exactly at the first newline:
        // later records can contain conversation text and are never read.
        using var header = new MemoryStream();
        while (header.Length < MaxHeaderBytes && scan.Bytes < MaxTotalHeaderBytes)
        {
            if ((scan.Bytes & 1023) == 0 && scan.Expired()) { scan.Limit(); return null; }
            int value = stream.ReadByte();
            if (value < 0) return null;
            scan.Bytes++;
            if (value == '\n') return ParseHeader(header, expectedId);
            header.WriteByte((byte)value);
        }
        if (scan.Bytes >= MaxTotalHeaderBytes) scan.Limit();
        return null;
    }

    private static Header? ParseHeader(MemoryStream buffer, Guid expectedId)
    {
        int length = checked((int)buffer.Length);
        byte[] bytes = buffer.GetBuffer();
        int offset = length >= 3 && bytes[0] == 0xef && bytes[1] == 0xbb && bytes[2] == 0xbf ? 3 : 0;
        if (length > offset && bytes[length - 1] == '\r') length--;
        using JsonDocument document = JsonDocument.Parse(bytes.AsMemory(offset, length - offset),
            new JsonDocumentOptions { MaxDepth = 32 });
        JsonElement root = document.RootElement;
        if (!Property(root, "type", out var type) || type.ValueKind != JsonValueKind.String || type.GetString() != "session_meta" ||
            !Property(root, "payload", out var payload) || !Property(payload, "id", out var id) ||
            id.ValueKind != JsonValueKind.String || !Guid.TryParse(id.GetString(), out Guid actualId) || actualId != expectedId)
            return null;

        bool child = Property(payload, "parent_thread_id", out var parent) && parent.ValueKind == JsonValueKind.String;
        if (Property(payload, "source", out var source))
            child |= source.ValueKind == JsonValueKind.String && source.GetString() == "subagent" ||
                source.ValueKind == JsonValueKind.Object && source.TryGetProperty("subagent", out _);
        if (Property(payload, "thread_source", out var kind) && kind.ValueKind == JsonValueKind.String)
            child |= kind.GetString() is "subagent" or "guardian_review";

        string workspace = UnknownWorkspace;
        if (Property(payload, "cwd", out var cwd) && cwd.ValueKind == JsonValueKind.String)
            workspace = WorkspaceLabel(cwd.GetString());
        return new Header(child, workspace);
    }

    private static bool Property(JsonElement element, string name, out JsonElement value)
    {
        if (element.ValueKind == JsonValueKind.Object) return element.TryGetProperty(name, out value);
        value = default;
        return false;
    }

    private static string WorkspaceLabel(string? cwd)
    {
        if (string.IsNullOrWhiteSpace(cwd)) return UnknownWorkspace;
        string path = cwd.TrimEnd('/', '\\');
        int slash = Math.Max(path.LastIndexOf('/'), path.LastIndexOf('\\'));
        string name = path[(slash + 1)..].Trim();
        if (name.Length == 0 || name is "." or ".." || name.Contains(':')) return UnknownWorkspace;
        var safe = new StringBuilder(Math.Min(name.Length, 64));
        foreach (char c in name)
        {
            if (char.IsControl(c) || c is >= '\u202a' and <= '\u202e' or >= '\u2066' and <= '\u2069') continue;
            if (safe.Length == 64) break;
            safe.Append(c);
        }
        if (safe.Length > 0 && char.IsHighSurrogate(safe[^1])) safe.Length--;
        string result = safe.ToString().Trim();
        return result.Length == 0 ? UnknownWorkspace : result;
    }

    private sealed class Scan
    {
        private readonly Stopwatch _clock = Stopwatch.StartNew();
        public int Directories;
        public int Files;
        public int Bytes;
        public bool Stop;
        public bool FileLimit;
        public bool Truncated;
        public bool Expired() => _clock.ElapsedMilliseconds >= MaxMilliseconds;
        public void Limit() { Stop = true; Truncated = true; }
    }

    private readonly record struct Header(bool IsChild, string Workspace);
    private readonly record struct Session(DateTime UpdatedAt, string Workspace);
}
