using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;

internal sealed class LocalHost(Process process, string executable, string codexHome, string? endpointFile,
    string preferenceDirectory, string? legacyPreferenceDirectory = null, string? packageName = null) : IDisposable
{
    internal const string PackageFamily = "OpenAI.Codex_2p2nqsd0c76g0";

    public int Pid => process.Id;
    public long StartedAt => process.StartTime.ToUniversalTime().Ticks;
    public string CodexHome => codexHome;
    public string? EndpointFile => endpointFile;
    public string PreferenceDirectory => preferenceDirectory;
    public string? LegacyPreferenceDirectory => legacyPreferenceDirectory;
    public bool Exited => process.HasExited;
    public bool VerifyProcess() => Matches(process, executable) && (packageName is null || PackageOf(process.Id) == packageName);

    public static LocalHost Launch(string? isolated) => isolated is null ? LaunchStore() : LaunchIsolated(isolated);

    public static LocalHost StartWindows(string? isolated, bool restartingFromPlugin) => isolated is null
        ? LaunchStore(checkExisting: false, restartingFromPlugin: restartingFromPlugin)
        : LaunchIsolated(isolated, restartingFromPlugin);

    public static List<LocalHost> OpenWindowsCandidates(string? isolated)
    {
        var package = isolated is null ? StorePackage() : default;
        string path = isolated is null ? Path.Combine(package.Path, "app", "ChatGPT.exe") : IsolatedExecutable(isolated);
        using var current = Process.GetCurrentProcess();
        int session = current.SessionId;
        var hosts = new List<LocalHost>();
        foreach (var candidate in Process.GetProcessesByName("ChatGPT"))
        {
            bool retain = false;
            try
            {
                if (!Matches(candidate, path) || candidate.SessionId != session ||
                    PackageOf(candidate.Id) != package.Name) continue;
                hosts.Add(isolated is null ? StoreHost(candidate, path, package.Name!) :
                    new LocalHost(candidate, path, Path.Combine(isolated, "codex"),
                        Path.Combine(isolated, "electron", "DevToolsActivePort"), Path.Combine(isolated, "prism")));
                retain = true;
            }
            catch (InvalidOperationException) { }
            finally
            {
                if (!retain) candidate.Dispose();
            }
        }
        return hosts;
    }

    public Task WaitForExitAsync(CancellationToken stop) => process.WaitForExitAsync(stop);

    public static string IsolationRoot(string path)
    {
        if (!Path.IsPathFullyQualified(path) || path.StartsWith("\\\\", StringComparison.Ordinal))
            throw new HostException("Use a dedicated local folder for the isolated client.");
        string root = Path.TrimEndingDirectorySeparator(Path.GetFullPath(path));
        if (root == Path.GetPathRoot(root) || !Directory.Exists(Path.Combine(root, "client")))
            throw new HostException("Use a dedicated local folder containing the isolated client.");
        RequireOrdinaryPath(root);
        return root;
    }

    public static string StoreCodexPath()
    {
        var package = StorePackage();
        string path = Path.Combine(package.Path, "app", "resources", "codex.exe");
        return File.Exists(path) ? path : throw new HostException("未找到 ChatGPT 商店版内置的 Codex CLI。");
    }

    private static (string Name, string Path) StorePackage()
    {
        uint count = 0, length = 0;
        if (GetPackagesByPackageFamily(PackageFamily, ref count, IntPtr.Zero, ref length, IntPtr.Zero) != 122 ||
            count is 0 or > 64 || length is 0 or > 32_768)
            throw new HostException("请先为当前 Windows 用户安装 Microsoft Store 版 ChatGPT x64。");
        var names = Marshal.AllocHGlobal(checked((int)count * IntPtr.Size));
        var buffer = Marshal.AllocHGlobal(checked((int)length * sizeof(char)));
        try
        {
            if (GetPackagesByPackageFamily(PackageFamily, ref count, names, ref length, buffer) != 0)
                throw new HostException("暂时无法读取 ChatGPT 商店包。请在应用更新结束后重试。");
            string? selected = null;
            Version? latest = null;
            for (int i = 0; i < count; i++)
            {
                string? name = Marshal.PtrToStringUni(Marshal.ReadIntPtr(names, i * IntPtr.Size));
                if (name?.Split('_') is ["OpenAI.Codex", var rawVersion, "x64", "", "2p2nqsd0c76g0"] &&
                    Version.TryParse(rawVersion, out var version) && (latest is null || version > latest))
                {
                    selected = name;
                    latest = version;
                }
            }
            length = 0;
            if (selected is null || GetPackagePathByFullName(selected, ref length, null) != 122 || length == 0)
                throw new HostException("未找到已注册的 ChatGPT x64 商店包。");
            var path = new StringBuilder((int)length);
            if (GetPackagePathByFullName(selected, ref length, path) != 0)
                throw new HostException("无法定位 ChatGPT 商店包。");
            return (selected, path.ToString());
        }
        finally
        {
            Marshal.FreeHGlobal(buffer);
            Marshal.FreeHGlobal(names);
        }
    }

    private static string? PackageOf(int pid)
    {
        using var handle = OpenProcess(0x1000, false, pid);
        return handle.IsInvalid ? null : PackageOf(handle);
    }

    private static string? PackageOf(SafeProcessHandle handle)
    {
        uint length = 0;
        if (GetPackageFullName(handle, ref length, null) != 122 || length == 0) return null;
        var name = new StringBuilder((int)length);
        return GetPackageFullName(handle, ref length, name) == 0 ? name.ToString() : null;
    }

    private static bool HasStoreProcess()
    {
        using var current = Process.GetCurrentProcess();
        int session = current.SessionId;
        bool running = false;
        foreach (var candidate in Process.GetProcessesByName("ChatGPT"))
        {
            using (candidate)
            {
                try
                {
                    running |= !candidate.HasExited && candidate.SessionId == session &&
                        PackageOf(candidate.Id) is { } name && name.StartsWith("OpenAI.Codex_", StringComparison.Ordinal) &&
                        name.EndsWith("_2p2nqsd0c76g0", StringComparison.Ordinal);
                }
                catch (InvalidOperationException) { }
            }
        }
        return running;
    }

    private static void RequireNoCompetingClient(string path, string? packageName)
    {
        using var current = Process.GetCurrentProcess();
        int session = current.SessionId;
        bool found = false;
        foreach (var candidate in Process.GetProcessesByName("ChatGPT"))
        {
            using (candidate)
            {
                try
                {
                    if (candidate.SessionId != session) continue;
                    using var handle = OpenProcess(0x1000, false, candidate.Id);
                    if (handle.IsInvalid) continue;
                    uint length = (uint)path.Length + 1;
                    var image = new StringBuilder((int)length);
                    if (QueryFullProcessImageNameW(handle, 0, image, ref length) &&
                        image.ToString().Equals(path, StringComparison.OrdinalIgnoreCase) && PackageOf(handle) == packageName &&
                        !IsChromiumChild(handle) && !candidate.HasExited) found = true;
                }
                catch (InvalidOperationException) { }
            }
        }
        if (found) throw new HostException("ChatGPT 已通过另一个入口启动。需要时请在新窗口再次启用 Prism。");
    }

    private static bool IsChromiumChild(SafeProcessHandle process)
    {
        // Electron subprocesses can outlive the old browser briefly. An unreadable process still blocks restart.
        const int processCommandLineInformation = 60;
        _ = NtQueryInformationProcess(process, processCommandLineInformation, 0, 0, out int size);
        if (size < 2 * IntPtr.Size || size > 65536 + 2 * IntPtr.Size) return false;
        nint buffer = Marshal.AllocHGlobal(size);
        try
        {
            if (NtQueryInformationProcess(process, processCommandLineInformation, buffer, size, out _) != 0) return false;
            int length = (ushort)Marshal.ReadInt16(buffer);
            nint text = Marshal.ReadIntPtr(buffer, IntPtr.Size);
            long offset = (long)text - (long)buffer;
            if (length == 0 || length % 2 != 0 || offset < 2 * IntPtr.Size || offset + length > size) return false;
            string command = Marshal.PtrToStringUni(text, length / 2);
            nint arguments = CommandLineToArgvW(command, out int count);
            if (arguments == 0) return false;
            try
            {
                for (int i = 1; i < count; i++)
                {
                    string? argument = Marshal.PtrToStringUni(Marshal.ReadIntPtr(arguments, i * IntPtr.Size));
                    if (argument?.StartsWith("--type=", StringComparison.Ordinal) == true) return true;
                }
                return false;
            }
            finally { _ = LocalFree(arguments); }
        }
        finally { Marshal.FreeHGlobal(buffer); }
    }

    public static int ActivateStore(string arguments = "")
    {
        var managerType = Type.GetTypeFromCLSID(new Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C"), throwOnError: true)!;
        var manager = (IApplicationActivationManager)Activator.CreateInstance(managerType)!;
        try
        {
            manager.ActivateApplication(PackageFamily + "!App", arguments, 2, out int pid);
            return pid;
        }
        finally { Marshal.ReleaseComObject(manager); }
    }

    private static LocalHost LaunchStore(bool checkExisting = true, bool restartingFromPlugin = false)
    {
        var package = StorePackage();
        string path = Path.Combine(package.Path, "app", "ChatGPT.exe");
        if (checkExisting && HasStoreProcess())
        {
            _ = ActivateStore();
            throw new HostException("ChatGPT 已在运行。可继续使用当前窗口，有空时退出 ChatGPT，再从 ChatGPT + Prism 打开。");
        }

        string applicationData = LocalApplicationData(null);
        string alias = Path.Combine(applicationData, "Microsoft", "WindowsApps", PackageFamily, "chatgpt-desktop.exe");
        if (!File.Exists(alias))
            throw new HostException("未找到 ChatGPT 商店版的启动别名 chatgpt-desktop.exe。");

        // The package's execution alias passes command-line switches and retains package identity.
        var start = new ProcessStartInfo(alias) { UseShellExecute = false };
        start.ArgumentList.Add("--remote-debugging-port=0");
        start.ArgumentList.Add("--remote-debugging-address=127.0.0.1");
        if (restartingFromPlugin) RequireNoCompetingClient(path, package.Name);
        var activated = Process.Start(start) ?? throw new HostException("无法启动 ChatGPT 商店版。");
        if (!Matches(activated, path) || PackageOf(activated.Id) != package.Name)
        {
            activated.Dispose();
            throw new HostException("Prism did not receive a fresh ChatGPT process from Windows. Close ChatGPT and try again.");
        }

        return StoreHost(activated, path, package.Name);
    }

    private static LocalHost StoreHost(Process process, string path, string packageName)
    {
        string applicationData = LocalApplicationData(null);
        return new LocalHost(process, path, DefaultCodexHome(), null,
            Path.Combine(applicationData, "PrismNativeChatGPT"), Path.Combine(applicationData, "PrismChatGPT"), packageName);
    }

    public static string DefaultCodexHome() => Environment.GetEnvironmentVariable("CODEX_HOME") is { } configured &&
        Path.IsPathFullyQualified(configured) ? Path.GetFullPath(configured) :
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".codex");

    public static string LocalApplicationData(string? isolated) => isolated is null
        ? Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)
        : Profile(isolated, "user", "AppData", "Local");

    private static string IsolatedExecutable(string root)
    {
        string client = Path.Combine(root, "client");
        string[] executables = [Path.Combine(client, "ChatGPT.exe"), Path.Combine(client, "app", "ChatGPT.exe")];
        string[] present = executables.Where(File.Exists).ToArray();
        if (present.Length != 1) throw new HostException("The isolated folder must contain exactly one ChatGPT.exe.");
        RequireOrdinaryPath(present[0]);
        return present[0];
    }

    private static LocalHost LaunchIsolated(string root, bool restartingFromPlugin = false)
    {
        string path = IsolatedExecutable(root);
        string codex = Profile(root, "codex");
        string electron = Profile(root, "electron");
        string portFile = Path.Combine(electron, "DevToolsActivePort");
        string pidFile = Path.Combine(root, "prism-client.pid");
        RequireOrdinaryPath(portFile);
        RequireOrdinaryPath(pidFile);
        if (File.Exists(pidFile) && int.TryParse(File.ReadAllText(pidFile), out int previous))
        {
            Process? old = null;
            try { old = Process.GetProcessById(previous); }
            catch (ArgumentException) { }
            using (old)
                if (old is not null && Matches(old, path))
                    throw new HostException("Close the previous isolated ChatGPT instance before reopening it with Prism.");
        }
        var start = new ProcessStartInfo(path) { WorkingDirectory = Path.GetDirectoryName(path)!, UseShellExecute = false };
        start.ArgumentList.Add("--remote-debugging-port=0");
        start.ArgumentList.Add("--remote-debugging-address=127.0.0.1");
        start.ArgumentList.Add("--user-data-dir=" + electron);
        ConfigureIsolatedEnvironment(start, root);
        if (restartingFromPlugin) RequireNoCompetingClient(path, null);
        File.Delete(portFile);
        File.Delete(pidFile);
        File.Delete(Path.Combine(root, "prism-error.txt"));
        var clientProcess = Process.Start(start) ?? throw new HostException("The isolated client could not be started.");
        File.WriteAllText(pidFile, clientProcess.Id.ToString(CultureInfo.InvariantCulture));
        return new LocalHost(clientProcess, path, codex, portFile, Profile(root, "prism"));
    }

    public static void ConfigureIsolatedEnvironment(ProcessStartInfo start, string root)
    {
        string user = Profile(root, "user");
        string temp = Profile(root, "temp");
        start.Environment.Clear();
        foreach (string name in new[] { "SystemRoot", "WINDIR", "SystemDrive", "COMSPEC", "PATHEXT", "PROCESSOR_ARCHITECTURE" })
        {
            string? value = Environment.GetEnvironmentVariable(name);
            if (value is not null) start.Environment[name] = value;
        }
        start.Environment["PATH"] = Environment.GetFolderPath(Environment.SpecialFolder.System);
        start.Environment["CODEX_ELECTRON_USER_DATA_PATH"] = Profile(root, "electron");
        start.Environment["CODEX_HOME"] = Profile(root, "codex");
        start.Environment["CODEX_SQLITE_HOME"] = Profile(root, "sqlite");
        start.Environment["HOME"] = user;
        start.Environment["USERPROFILE"] = user;
        string volume = Path.GetPathRoot(user)!;
        start.Environment["HOMEDRIVE"] = volume.TrimEnd('\\');
        start.Environment["HOMEPATH"] = "\\" + user[volume.Length..];
        start.Environment["APPDATA"] = Profile(user, "AppData", "Roaming");
        start.Environment["LOCALAPPDATA"] = LocalApplicationData(root);
        start.Environment["TEMP"] = temp;
        start.Environment["TMP"] = temp;
    }

    private static string Profile(string root, params string[] subpath)
    {
        string path = Path.Combine([root, .. subpath]);
        RequireOrdinaryPath(path);
        Directory.CreateDirectory(path);
        return path;
    }

    private static void RequireOrdinaryPath(string path)
    {
        for (string? current = path; current is not null; current = Path.GetDirectoryName(current))
        {
            if (Path.Exists(current) && File.GetAttributes(current).HasFlag(FileAttributes.ReparsePoint))
                throw new HostException("The isolated client and its profiles must use ordinary local files and folders.");
        }
    }

    private static bool Matches(Process candidate, string expected)
    {
        try
        {
            return !candidate.HasExited && string.Equals(candidate.MainModule?.FileName, expected, StringComparison.OrdinalIgnoreCase);
        }
        catch (Exception exception) when (exception is Win32Exception or InvalidOperationException) { return false; }
    }

    public void Dispose() => process.Dispose();

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int GetPackagePathByFullName(string fullName, ref uint length, StringBuilder? path);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int GetPackagesByPackageFamily(string familyName, ref uint count, IntPtr names, ref uint length, IntPtr buffer);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int GetPackageFullName(SafeProcessHandle process, ref uint length, StringBuilder? name);

    [DllImport("kernel32.dll")]
    private static extern SafeProcessHandle OpenProcess(uint access, [MarshalAs(UnmanagedType.Bool)] bool inherit, int pid);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool QueryFullProcessImageNameW(SafeProcessHandle process, uint flags, StringBuilder image, ref uint length);

    [DllImport("ntdll.dll")]
    private static extern int NtQueryInformationProcess(SafeProcessHandle process, int informationClass,
        nint buffer, int length, out int returnedLength);

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern nint CommandLineToArgvW(string commandLine, out int argumentCount);

    [DllImport("kernel32.dll")]
    private static extern nint LocalFree(nint memory);

    [ComImport, Guid("2E941141-7F97-4756-BA1D-9DECDE894A3D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IApplicationActivationManager
    {
        void ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string appUserModelId,
            [MarshalAs(UnmanagedType.LPWStr)] string arguments, uint options, out int processId);
    }
}

internal sealed class HostException(string message) : Exception(message);
