using System.Runtime.InteropServices;
using System.Text.Json;

internal sealed class PluginEnable
{
    private readonly string directory;
    private readonly string errorFile;
    private bool committed;

    public string? Isolated { get; }
    public WindowsClient.PluginTarget? Target { get; private set; }

    private PluginEnable(string id)
    {
        if (!Guid.TryParseExact(id, "N", out _)) throw new HostException("Prism 启用请求无效。");
        var (home, isolated) = new PluginSetup(AppContext.BaseDirectory).EnableInstallation();
        string requests = Path.Combine(home, "prism-windows-requests");
        directory = Path.Combine(requests, id);
        if (!Directory.Exists(directory) || IsLink(requests) || IsLink(directory))
            throw new HostException("Prism 启用请求已取消或过期。");
        errorFile = Path.Combine(requests, "last-error.txt");
        Isolated = isolated;
    }

    public static int Submit(string id)
    {
        PluginEnable? request = null;
        try
        {
            request = new PluginEnable(id);
            var target = WindowsClient.CapturePluginTarget(request.Isolated);
            WriteJson(Path.Combine(request.directory, "target.json"), target);
            StartFromExplorer(id);
            return 0;
        }
        catch (Exception error)
        {
            request?.Fail(error is HostException ? error.Message : "Windows 未能启动 Prism。请确认资源管理器正在运行后重试。");
            return 1;
        }
    }

    public static PluginEnable Open(string id)
    {
        var request = new PluginEnable(id);
        request.Target = JsonSerializer.Deserialize<WindowsClient.PluginTarget>(File.ReadAllText(Path.Combine(request.directory, "target.json")))
            ?? throw new HostException("Prism 启用请求缺少窗口信息。");
        return request;
    }

    public async Task AcceptAsync(CancellationToken stop)
    {
        var target = Target!;
        stop.ThrowIfCancellationRequested();
        WindowsClient.VerifyPluginTarget(Isolated, target);
        WriteJson(Path.Combine(directory, "receipt.json"), new { State = "accepted" });

        // The plugin commits only after Explorer has returned and it has read this receipt.
        string commit = Path.Combine(directory, "commit");
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(stop);
        deadline.CancelAfter(TimeSpan.FromSeconds(8));
        while (Directory.Exists(directory) && DateTimeOffset.UtcNow < target.Expires)
        {
            deadline.Token.ThrowIfCancellationRequested();
            if (File.Exists(commit))
            {
                committed = true;
                File.Delete(errorFile);
                return;
            }
            await Task.Delay(50, deadline.Token);
        }
        throw new HostException("Prism 启用请求已取消或过期。");
    }

    public void Fail(string message)
    {
        try
        {
            if (committed) File.WriteAllText(errorFile, message);
            else WriteJson(Path.Combine(directory, "receipt.json"), new { State = "failed", Message = message });
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
    }

    public void Finish()
    {
        if (!committed) return;
        try
        {
            foreach (string name in new[] { "target.json", "receipt.json", "commit" }) File.Delete(Path.Combine(directory, name));
            Directory.Delete(directory);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
    }

    private static bool IsLink(string path) => File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint);

    private static void WriteJson<T>(string path, T value)
    {
        string temporary = path + ".tmp";
        using (var stream = new FileStream(temporary, FileMode.CreateNew)) JsonSerializer.Serialize(stream, value);
        try { File.Move(temporary, path, overwrite: true); }
        finally { File.Delete(temporary); }
    }

    private static void StartFromExplorer(string id)
    {
        const int desktopWindow = 8;
        const int needDispatch = 1;
        var type = Type.GetTypeFromCLSID(new Guid("9BA05972-F6A8-11CF-A442-00A0C90A8F39"), throwOnError: true)!;
        dynamic windows = Activator.CreateInstance(type)!;
        dynamic? desktop = null;
        dynamic? document = null;
        dynamic? shell = null;
        try
        {
            object location = 0;
            object? root = null;
            desktop = windows.FindWindowSW(ref location, ref root, desktopWindow, out int window, needDispatch);
            if (desktop is null || window == 0) throw new HostException("找不到 Windows 资源管理器的桌面窗口，Prism 未启动。");
            document = desktop.Document;
            shell = document?.Application;
            if (shell is null) throw new HostException("Windows 桌面无法接收 Prism 启动请求。");
            shell.ShellExecute(Path.Combine(AppContext.BaseDirectory, "Prism.Windows.exe"),
                "--enable-from-plugin " + id, AppContext.BaseDirectory, "open", 0);
        }
        finally
        {
            if (shell is not null) Marshal.ReleaseComObject(shell);
            if (document is not null) Marshal.ReleaseComObject(document);
            if (desktop is not null) Marshal.ReleaseComObject(desktop);
            Marshal.ReleaseComObject(windows);
        }
    }
}
