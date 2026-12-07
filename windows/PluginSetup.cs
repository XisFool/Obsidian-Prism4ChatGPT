using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Win32;

internal sealed class PluginSetup(string installPath)
{
    private const string Market = "prism-windows-preview";
    private const string Plugin = "prism@prism-windows-preview";
    private const string InstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\PrismChatGPTWindows";
    private string Catalog => Path.Combine(installPath, "marketplace");
    private string PluginRoot => Path.Combine(Catalog, "plugins", "prism");
    private string StateFile => Path.Combine(installPath, "prism-install.json");
    private string Launcher => Path.Combine(installPath, "Prism.Windows.exe");

    private sealed record Ownership(string CodexHome, string? Isolated, bool Marketplace, bool Plugin, bool Shortcut);

    public void Install(string? isolated)
    {
        var previous = ReadOwnership();
        string codexHome = isolated is null ? LocalHost.DefaultCodexHome() : Path.Combine(isolated, "codex");
        if (previous is not null && (!SamePath(previous.CodexHome, codexHome) || previous.Isolated != isolated))
            throw new HostException("此 Prism 安装已绑定另一个测试配置或 Codex 配置目录。");
        if (isolated is not null && File.Exists(BindingFile(codexHome)) && !OwnsBinding(codexHome))
            throw new HostException("此隔离配置已绑定另一份 Prism 安装。");
        Directory.CreateDirectory(codexHome);
        string codex = LocalHost.StoreCodexPath();
        var market = Marketplace(codex, codexHome, isolated);
        if (market.ValueKind != JsonValueKind.Undefined && !SamePath(Get(market, "root"), Catalog))
            throw new HostException("Codex 已注册另一份 Prism Local 市场。请先在 ChatGPT 插件管理中处理现有的 Prism 安装。");
        var plugin = InstalledPlugin(codex, codexHome, isolated);
        if (plugin.ValueKind != JsonValueKind.Undefined && !FromThisInstaller(plugin))
            throw new HostException("Codex 已启用来自另一安装目录的 Prism Tavern。");
        using var manifest = JsonDocument.Parse(File.ReadAllText(Path.Combine(PluginRoot, "plugin.json")));
        string version = Get(manifest.RootElement, "version") ?? throw new HostException("Prism 插件缺少版本信息。");

        string link = ShortcutPath(isolated);
        bool existingLink = File.Exists(link);
        if (existingLink && !ShortcutMatches(link, isolated))
            throw new HostException("已有同名的 ChatGPT + Prism 快捷方式指向其它程序。");
        var ownership = new Ownership(codexHome, isolated,
            previous?.Marketplace == true || market.ValueKind == JsonValueKind.Undefined,
            previous?.Plugin == true || plugin.ValueKind == JsonValueKind.Undefined,
            previous?.Shortcut == true || !existingLink);
        WriteOwnership(ownership);
        try
        {
            if (market.ValueKind == JsonValueKind.Undefined)
                _ = RunJson(codex, codexHome, isolated, "plugin", "marketplace", "add", Catalog, "--json");
            if (ownership.Plugin && !IsEnabledVersion(plugin, version))
                _ = RunJson(codex, codexHome, isolated, "plugin", "add", Plugin, "--json");

            var enabled = InstalledPlugin(codex, codexHome, isolated);
            if (!IsEnabledVersion(enabled, version))
                throw new HostException("Codex 没有启用本次安装的 Prism Tavern 版本。请检查插件权限或策略。");

            var runtime = RunJson(codex, codexHome, isolated, "mcp", "list", "--json").EnumerateArray()
                .FirstOrDefault(server => Get(server, "name") == "prism_windows_preview");
            string cache = Path.Combine(codexHome, "plugins", "cache", Market, "prism", version);
            string cachedNode = Path.Combine(cache, "runtime", "node.exe");
            string cachedServer = Path.Combine(cache, "dist", "server.cjs");
            if (!IsTrue(runtime, "enabled") || !runtime.TryGetProperty("transport", out var transport) ||
                !SamePath(Get(transport, "command"), cachedNode) || !File.Exists(cachedNode) ||
                !transport.TryGetProperty("args", out var arguments) || arguments.ValueKind != JsonValueKind.Array ||
                arguments.GetArrayLength() != 1 || arguments[0].ValueKind != JsonValueKind.String ||
                !SamePath(arguments[0].GetString(), cachedServer))
                throw new HostException("Codex 无法从插件缓存启动 Prism 内置的 Node 运行时。");
            if (!File.Exists(cachedServer) || !ServerMatchesPackage(cachedServer))
                throw new HostException("Codex 缓存中的 Prism 服务与安装包不一致，请重新安装 Prism Tavern。");

            _ = Run(cachedNode, codexHome, isolated, [cachedServer, "--initialize-preferences"]);
            if (ownership.Shortcut) WriteShortcut(link, isolated);
            if (isolated is not null) WriteJson(BindingFile(codexHome), new { InstallPath = Normalize(installPath) });
        }
        catch
        {
            if (previous is null)
            {
                try { Remove(); }
                catch (Exception) { /* Uninstall can retry using the ownership record. */ }
            }
            throw;
        }
    }

    private bool ServerMatchesPackage(string cachedServer)
    {
        using var packaged = File.OpenRead(Path.Combine(PluginRoot, "dist", "server.cjs"));
        using var installed = File.OpenRead(cachedServer);
        return packaged.Length == installed.Length &&
            SHA256.HashData(packaged).AsSpan().SequenceEqual(SHA256.HashData(installed));
    }

    public void Remove()
    {
        var owned = ReadOwnership();
        if (owned is null) return;
        if (owned.Plugin || owned.Marketplace)
        {
            string codex = LocalHost.StoreCodexPath();
            var market = Marketplace(codex, owned.CodexHome, owned.Isolated);
            if (SamePath(Get(market, "root"), Catalog))
            {
                var plugin = InstalledPlugin(codex, owned.CodexHome, owned.Isolated);
                bool pluginPresent = plugin.ValueKind != JsonValueKind.Undefined;
                bool removePlugin = owned.Plugin && pluginPresent && FromThisInstaller(plugin);
                if (removePlugin)
                    _ = RunJson(codex, owned.CodexHome, owned.Isolated, "plugin", "remove", Plugin, "--json");
                if (owned.Marketplace && (!pluginPresent || removePlugin))
                    _ = RunJson(codex, owned.CodexHome, owned.Isolated, "plugin", "marketplace", "remove", Market, "--json");
            }
        }
        string link = ShortcutPath(owned.Isolated);
        if (owned.Shortcut && File.Exists(link) && ShortcutMatches(link, owned.Isolated)) File.Delete(link);
        if (owned.Isolated is not null && OwnsBinding(owned.CodexHome)) File.Delete(BindingFile(owned.CodexHome));
        File.Delete(StateFile);
    }

    public (string CodexHome, string? Isolated) EnableInstallation()
    {
        var owned = ReadOwnership() ?? throw new HostException("找不到 Prism 安装记录，请重新安装 Prism。");
        if (owned.Isolated is not null)
        {
            string root = LocalHost.IsolationRoot(owned.Isolated);
            if (SamePath(owned.CodexHome, Path.Combine(root, "codex")) && OwnsBinding(owned.CodexHome))
                return (owned.CodexHome, root);
        }
        else
        {
            using var key = Registry.CurrentUser.OpenSubKey(InstallKey);
            if (SamePath(key?.GetValue("InstallLocation") as string, installPath))
                return (owned.CodexHome, null);
        }
        throw new HostException("Prism 安装与当前配置不匹配，请检查安装后重试。");
    }

    private static string BindingFile(string codexHome) => Path.Combine(codexHome, "prism-windows-install.json");

    private bool OwnsBinding(string codexHome)
    {
        try
        {
            using var binding = JsonDocument.Parse(File.ReadAllText(BindingFile(codexHome)));
            return SamePath(Get(binding.RootElement, "InstallPath"), installPath);
        }
        catch (Exception error) when (error is FileNotFoundException or DirectoryNotFoundException or JsonException) { return false; }
    }

    private JsonElement Marketplace(string codex, string home, string? isolated) =>
        RunJson(codex, home, isolated, "plugin", "marketplace", "list", "--json").GetProperty("marketplaces")
            .EnumerateArray().FirstOrDefault(item => Get(item, "name") == Market);

    private JsonElement InstalledPlugin(string codex, string home, string? isolated) =>
        RunJson(codex, home, isolated, "plugin", "list", "--marketplace", Market, "--json").GetProperty("installed")
            .EnumerateArray().FirstOrDefault(item => Get(item, "pluginId") == Plugin);

    private bool FromThisInstaller(JsonElement plugin) => plugin.TryGetProperty("source", out var source) &&
        SamePath(Get(source, "path"), PluginRoot);

    private static bool IsEnabledVersion(JsonElement plugin, string version) =>
        IsTrue(plugin, "installed") && IsTrue(plugin, "enabled") && Get(plugin, "version") == version;

    private Ownership? ReadOwnership() => File.Exists(StateFile)
        ? JsonSerializer.Deserialize<Ownership>(File.ReadAllText(StateFile)) ?? throw new IOException("Invalid Prism installation record.")
        : null;

    private void WriteOwnership(Ownership state) => WriteJson(StateFile, state);

    private static void WriteJson<T>(string path, T value)
    {
        string temporary = path + ".tmp";
        try
        {
            File.WriteAllText(temporary, JsonSerializer.Serialize(value));
            File.Move(temporary, path, true);
        }
        finally { File.Delete(temporary); }
    }

    private static JsonElement RunJson(string executable, string home, string? isolated, params string[] args)
    {
        using var json = JsonDocument.Parse(Run(executable, home, isolated, args));
        return json.RootElement.Clone();
    }

    private static string Run(string executable, string home, string? isolated, string[] args)
    {
        var info = new ProcessStartInfo(executable)
        {
            WorkingDirectory = AppContext.BaseDirectory,
            CreateNoWindow = true,
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8,
        };
        if (isolated is not null) LocalHost.ConfigureIsolatedEnvironment(info, isolated);
        info.Environment["CODEX_HOME"] = home;
        foreach (string arg in args) info.ArgumentList.Add(arg);
        using var process = Process.Start(info) ?? throw new HostException("无法启动 Prism 安装所需的进程。");
        var stdout = process.StandardOutput.ReadToEndAsync();
        var stderr = process.StandardError.ReadToEndAsync();
        if (!process.WaitForExit(45_000))
        {
            try { process.Kill(entireProcessTree: true); }
            catch (InvalidOperationException) { }
            throw new HostException("Prism 安装或清理命令超时，请重试。");
        }
        _ = stderr.GetAwaiter().GetResult();
        if (process.ExitCode != 0)
        {
            // CLI configuration output can include paths or values from other plugins.
            string step = args[0] is "plugin" or "mcp" ? string.Join(' ', args.Take(3).Where(arg => !Path.IsPathFullyQualified(arg))) : "偏好初始化";
            throw new HostException($"Prism 的 {step} 步骤失败（退出码 {process.ExitCode}）。");
        }
        return stdout.GetAwaiter().GetResult();
    }

    private string ShortcutPath(string? isolated) => Path.Combine(isolated is null
        ? Environment.GetFolderPath(Environment.SpecialFolder.Programs) : installPath, "ChatGPT + Prism.lnk");

    private static string ShortcutArguments(string? isolated) => isolated is null ? "" : $"--isolated \"{isolated}\"";

    private bool ShortcutMatches(string path, string? isolated) => WithShortcut(path, shortcut =>
        SamePath((string)shortcut.TargetPath, Launcher) && (string)shortcut.Arguments == ShortcutArguments(isolated));

    private void WriteShortcut(string path, string? isolated) => WithShortcut(path, shortcut =>
    {
        shortcut.TargetPath = Launcher;
        shortcut.Arguments = ShortcutArguments(isolated);
        shortcut.WorkingDirectory = installPath;
        shortcut.Description = "ChatGPT + Prism";
        shortcut.Save();
        return true;
    });

    private static bool WithShortcut(string path, Func<dynamic, bool> action)
    {
        var type = Type.GetTypeFromProgID("WScript.Shell", throwOnError: true)!;
        dynamic shell = Activator.CreateInstance(type)!;
        try
        {
            dynamic shortcut = shell.CreateShortcut(path);
            try { return action(shortcut); }
            finally { Marshal.ReleaseComObject(shortcut); }
        }
        finally { Marshal.ReleaseComObject(shell); }
    }

    private static string? Get(JsonElement item, string name) => item.ValueKind == JsonValueKind.Object ? GetString(item, name) : null;
    private static bool IsTrue(JsonElement item, string name) => item.ValueKind == JsonValueKind.Object &&
        item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.True;
    private static string? GetString(JsonElement item, string name) => item.TryGetProperty(name, out var value) &&
        value.ValueKind == JsonValueKind.String ? value.GetString() : null;

    private static bool SamePath(string? first, string second) => first is not null && Path.IsPathFullyQualified(first) &&
        Normalize(first).Equals(Normalize(second), StringComparison.OrdinalIgnoreCase);

    private static string Normalize(string path) => Path.TrimEndingDirectorySeparator(Path.GetFullPath(
        path.StartsWith("\\\\?\\", StringComparison.Ordinal) ? path[4..] : path));
}
