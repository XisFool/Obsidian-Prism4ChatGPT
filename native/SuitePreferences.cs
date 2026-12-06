using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Threading;

internal sealed class SuitePreferences
{
    private const int MaxFileBytes = 64 * 1024;
    private static readonly TimeSpan LockTimeout = TimeSpan.FromSeconds(10);
    private static readonly JsonSerializerOptions Json = new() { WriteIndented = true };
    private static readonly Dictionary<string, bool> BooleanDefaults = new(StringComparer.Ordinal)
    {
        ["enabled"] = true,
        ["reducedMotion"] = false,
        ["vial"] = true,
        ["rim"] = true,
        ["smoothCaret"] = true,
        ["compactComposer"] = false,
        ["fold"] = true,
        ["codeLigatures"] = false,
        ["homeRipple"] = true,
        ["directMenu"] = true,
        ["wallpaper"] = false,
        ["effortMemory"] = true,
    };
    // Each list starts with its default. Accent additionally permits #RRGGBB.
    private static readonly Dictionary<string, string[]> TextChoices = new(StringComparer.Ordinal)
    {
        ["theme"] = ["auto", "obsidian", "warm", "crystal", "alabaster"],
        ["darkAuraStyle"] = ["prism", "neon"],
        ["darkAura"] = ["balanced", "subtle", "vivid"],
        ["convRipple"] = ["subtle", "off", "medium", "full"],
        ["targetFps"] = ["180", "60", "120", "native"],
        ["bottomScroll"] = ["native", "inertia"],
        ["codeFont"] = ["system", "jetbrains", "cascadia", "sfmono"],
        ["radius"] = ["standard", "compact", "rounded"],
        ["accent"] = ["follow"],
    };

    private readonly string _directory;
    private readonly string _filename;
    private readonly string? _legacyFilename;
    private readonly string _mutexName;

    public SuitePreferences(string directory, string? legacyDirectory = null)
    {
        _directory = NormalizeDirectory(directory);
        _filename = Path.Combine(_directory, "preferences.json");
        _legacyFilename = legacyDirectory is null ? null : Path.Combine(NormalizeDirectory(legacyDirectory), "preferences.json");
        byte[] name = SHA256.HashData(Encoding.UTF8.GetBytes(_directory.ToUpperInvariant()));
        _mutexName = "Global\\Prism.SuitePreferences." + Convert.ToHexString(name);
    }

    public JsonObject Read() => WithLock(ReadCurrent);

    public JsonObject Apply(JsonElement patch)
    {
        // Validate before creating directories, migrating, or changing any file.
        ValidatePatch(patch);
        return WithLock(() =>
        {
            JsonObject state = ReadCurrent();
            JsonElement slots = default;
            foreach (JsonProperty field in patch.EnumerateObject())
            {
                if (field.NameEquals("rosterSlots"))
                {
                    slots = field.Value;
                    continue;
                }
                if (field.NameEquals("roster"))
                {
                    TryParseRoster(field.Value.GetString()!, out var roster);
                    state["roster"] = EncodeRoster(roster);
                }
                else if (field.NameEquals("ambient")) state[field.Name] = field.Value.GetInt32();
                else if (BooleanDefaults.ContainsKey(field.Name)) state[field.Name] = field.Value.GetBoolean();
                else state[field.Name] = NormalizeText(field.Name, field.Value.GetString()!);
            }

            if (slots.ValueKind == JsonValueKind.Object)
            {
                TryParseRoster(state["roster"]!.GetValue<string>(), out var roster);
                foreach (JsonProperty slot in slots.EnumerateObject())
                    roster[SlotIndex(slot.Name[0])] = slot.Value.GetBoolean();
                state["roster"] = EncodeRoster(roster);
            }

            WriteAtomic(state);
            return state;
        });
    }

    private T WithLock<T>(Func<T> operation)
    {
        using var mutex = new Mutex(false, _mutexName);
        bool acquired;
        try { acquired = mutex.WaitOne(LockTimeout); }
        catch (AbandonedMutexException) { acquired = true; }
        if (!acquired) throw new IOException("Prism preferences are busy.");
        try { return operation(); }
        finally { mutex.ReleaseMutex(); }
    }

    private JsonObject ReadCurrent()
    {
        RequireOrdinaryPath(_filename);
        if (File.Exists(_filename))
            return ReadSnapshot(_filename) ?? Defaults();

        if (_legacyFilename is not null)
        {
            RequireOrdinaryPath(_legacyFilename);
            if (File.Exists(_legacyFilename) && ReadSnapshot(_legacyFilename) is { } legacy)
            {
                // All writers hold the same mutex: once copied, the legacy file
                // is never read again, and it is never modified.
                WriteAtomic(legacy);
                return legacy;
            }
        }
        return Defaults();
    }

    private static JsonObject Defaults()
    {
        var result = new JsonObject { ["version"] = 1, ["roster"] = "quad" };
        foreach (var (name, value) in BooleanDefaults) result[name] = value;
        foreach (var (name, choices) in TextChoices) result[name] = choices[0];
        result["ambient"] = 100;
        return result;
    }

    private static JsonObject? ReadSnapshot(string filename)
    {
        try
        {
            using var input = new FileStream(filename, FileMode.Open, FileAccess.Read,
                FileShare.ReadWrite | FileShare.Delete);
            if (input.Length > MaxFileBytes) return null;
            int length = checked((int)input.Length);
            byte[] data = new byte[length];
            input.ReadExactly(data);
            if (input.Length != length) return null;
            using JsonDocument document = JsonDocument.Parse(data, new JsonDocumentOptions { MaxDepth = 8 });
            JsonElement root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !HasUniqueProperties(root)) return null;
            if (!root.TryGetProperty("version", out var version) || version.ValueKind != JsonValueKind.Number ||
                !version.TryGetInt32(out int versionValue) || versionValue != 1 ||
                !root.TryGetProperty("roster", out var rosterValue) || rosterValue.ValueKind != JsonValueKind.String ||
                !TryParseRoster(rosterValue.GetString()!, out var roster)) return null;

            JsonObject state = Defaults();
            state["roster"] = EncodeRoster(roster);
            foreach (var (name, _) in BooleanDefaults)
            {
                if (!root.TryGetProperty(name, out var value))
                {
                    if (name is "enabled" or "reducedMotion") return null;
                    continue;
                }
                if (value.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return null;
                state[name] = value.GetBoolean();
            }
            foreach (var (name, _) in TextChoices)
            {
                if (!root.TryGetProperty(name, out var value))
                {
                    if (name == "theme") return null;
                    continue;
                }
                if (value.ValueKind != JsonValueKind.String || !IsAllowedText(name, value.GetString()!)) return null;
                state[name] = NormalizeText(name, value.GetString()!);
            }
            if (root.TryGetProperty("ambient", out var ambient))
            {
                if (ambient.ValueKind != JsonValueKind.Number || !ambient.TryGetInt32(out int amount) || amount is < 0 or > 100)
                    return null;
                state["ambient"] = amount;
            }
            return state;
        }
        catch (JsonException) { return null; }
    }

    private void WriteAtomic(JsonObject state)
    {
        RequireOrdinaryPath(_filename);
        Directory.CreateDirectory(_directory);
        RequireOrdinaryPath(_filename);
        string temp = Path.Combine(_directory, ".preferences-" + Guid.NewGuid().ToString("N") + ".tmp");
        try
        {
            byte[] data = Encoding.UTF8.GetBytes(state.ToJsonString(Json) + "\n");
            using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None,
                4096, FileOptions.WriteThrough))
            {
                output.Write(data);
                output.Flush(flushToDisk: true);
            }
            RequireOrdinaryPath(_filename);
            // Windows can temporarily deny a replace while another process has
            // the prior snapshot open. Keep the original intact and retry only
            // briefly, as in the existing preference writer.
            for (int attempt = 0; ; attempt++)
            {
                try
                {
                    File.Move(temp, _filename, overwrite: true);
                    break;
                }
                catch (Exception error) when (attempt < 4 && (error is IOException or UnauthorizedAccessException))
                {
                    Thread.Sleep(30 * (attempt + 1));
                }
            }
        }
        finally
        {
            if (File.Exists(temp)) File.Delete(temp);
        }
    }

    private static void ValidatePatch(JsonElement patch)
    {
        if (patch.ValueKind != JsonValueKind.Object || !HasUniqueProperties(patch))
            throw new ArgumentException("Invalid Prism preferences patch.");
        int count = 0;
        foreach (JsonProperty field in patch.EnumerateObject())
        {
            count++;
            if (field.NameEquals("roster"))
            {
                if (field.Value.ValueKind != JsonValueKind.String || !TryParseRoster(field.Value.GetString()!, out _))
                    throw new ArgumentException("Invalid Prism roster.");
            }
            else if (field.NameEquals("rosterSlots"))
            {
                JsonElement slots = field.Value;
                if (slots.ValueKind != JsonValueKind.Object || !HasUniqueProperties(slots))
                    throw new ArgumentException("Invalid Prism roster slots.");
                int slotCount = 0;
                foreach (JsonProperty slot in slots.EnumerateObject())
                {
                    slotCount++;
                    if (slot.Name.Length != 1 || SlotIndex(slot.Name[0]) < 0 ||
                        slot.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                        throw new ArgumentException("Invalid Prism roster slots.");
                }
                if (slotCount == 0) throw new ArgumentException("Invalid Prism roster slots.");
            }
            else if (BooleanDefaults.ContainsKey(field.Name))
            {
                if (field.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                    throw new ArgumentException("Invalid Prism preference.");
            }
            else if (TextChoices.ContainsKey(field.Name))
            {
                if (field.Value.ValueKind != JsonValueKind.String || !IsAllowedText(field.Name, field.Value.GetString()!))
                    throw new ArgumentException("Invalid Prism preference.");
            }
            else if (field.NameEquals("ambient"))
            {
                if (field.Value.ValueKind != JsonValueKind.Number || !field.Value.TryGetInt32(out int value) || value is < 0 or > 100)
                    throw new ArgumentException("Invalid Prism preference.");
            }
            else throw new ArgumentException("Unknown Prism preference.");
        }
        if (count == 0) throw new ArgumentException("Empty Prism preferences patch.");
    }

    private static bool HasUniqueProperties(JsonElement obj)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (JsonProperty property in obj.EnumerateObject())
            if (!seen.Add(property.Name)) return false;
        return true;
    }

    private static bool IsAllowedText(string name, string value)
    {
        if (name == "accent" && Regex.IsMatch(value, @"\A#[0-9a-fA-F]{6}\z")) return true;
        foreach (string option in TextChoices[name])
            if (value == option) return true;
        return false;
    }

    private static string NormalizeText(string name, string value) =>
        name == "accent" && value.StartsWith('#') ? value.ToUpperInvariant() : value;

    // Slot order is the same as the original rig's canonical roster order.
    private static int SlotIndex(char slot) => slot switch { 'c' => 0, 'k' => 1, 'd' => 2, 'w' => 3, 'm' => 4, _ => -1 };

    private static bool TryParseRoster(string value, out bool[] roster)
    {
        roster = new bool[5];
        if (value.Length > 48) return false;
        switch (value)
        {
            case "off": return true;
            case "crab":
            case "dual": roster[0] = roster[1] = true; return true;
            case "minis": roster[0] = roster[1] = roster[4] = true; return true;
            case "quad": roster[0] = roster[1] = roster[2] = roster[3] = true; return true;
            case "quad-minis": roster[0] = roster[1] = roster[2] = roster[3] = roster[4] = true; return true;
        }
        if (!value.StartsWith("r:", StringComparison.Ordinal) || value.Length <= 2) return false;
        string rest = value[2..];
        if (rest.EndsWith("+m", StringComparison.Ordinal))
        {
            roster[4] = true;
            rest = rest[..^2];
        }
        int rawTotal = 0;
        var seen = new bool[4];
        if (rest.Length == 0) return roster[4];
        foreach (string token in rest.Split(','))
        {
            if (token.Length != 2 || token[1] < '0' || token[1] > '4') return false;
            int index = SlotIndex(token[0]);
            if (index is < 0 or > 3 || seen[index]) return false;
            seen[index] = true;
            int count = token[1] - '0';
            rawTotal += count;
            roster[index] = count > 0;
        }
        return rawTotal <= 6;
    }

    private static string EncodeRoster(bool[] roster)
    {
        bool c = roster[0], k = roster[1], d = roster[2], w = roster[3], m = roster[4];
        if (!c && !k && !d && !w && !m) return "off";
        if (c && k && !d && !w) return m ? "minis" : "crab";
        if (c && k && d && w) return m ? "quad-minis" : "quad";
        var parts = new List<string>(4);
        if (c) parts.Add("c1");
        if (k) parts.Add("k1");
        if (d) parts.Add("d1");
        if (w) parts.Add("w1");
        return "r:" + string.Join(',', parts) + (m ? "+m" : "");
    }

    private static string NormalizeDirectory(string directory)
    {
        if (string.IsNullOrWhiteSpace(directory) || !Path.IsPathFullyQualified(directory) ||
            directory.StartsWith("\\\\", StringComparison.Ordinal))
            throw new ArgumentException("Prism preferences require a local absolute directory.", nameof(directory));
        string full = Path.TrimEndingDirectorySeparator(Path.GetFullPath(directory));
        if (string.Equals(full, Path.GetPathRoot(full), StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Prism preferences require a dedicated directory.", nameof(directory));
        return full;
    }

    private static void RequireOrdinaryPath(string path)
    {
        for (string? current = path; current is not null; current = Path.GetDirectoryName(current))
        {
            if (Path.Exists(current) && (File.GetAttributes(current) & FileAttributes.ReparsePoint) != 0)
                throw new IOException("Prism preferences require ordinary local files and directories.");
        }
    }
}
