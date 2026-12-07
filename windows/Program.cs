using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

internal static class Program
{
    private static readonly string InstanceName = "Local\\Prism.Windows." + Convert.ToHexString(
        SHA256.HashData(Encoding.UTF8.GetBytes(AppContext.BaseDirectory.ToUpperInvariant())));

    [STAThread]
    private static int Main(string[] args)
    {
        if (args is ["--submit-plugin-enable", var submission]) return PluginEnable.Submit(submission);
        bool fromPlugin = args is ["--enable-from-plugin", _];
        PluginEnable? enable = null;
        string? isolated = null;
        bool installing = args is ["--install", ..] or ["--uninstall"];
        try
        {
            using var instance = new Mutex(false, InstanceName);
            using var stop = new EventWaitHandle(false, EventResetMode.ManualReset, InstanceName + ".Stop");
            if (args is ["--stop"] || installing)
            {
                stop.Set();
                if (!Acquire(instance, TimeSpan.FromSeconds(15))) return 1;
                try
                {
                    if (args is ["--stop"]) return 0;
                    var setup = new PluginSetup(AppContext.BaseDirectory);
                    File.Delete(Path.Combine(AppContext.BaseDirectory, "install-error.txt"));
                    if (args is ["--uninstall"]) setup.Remove();
                    else if (args is ["--install"]) setup.Install(null);
                    else if (args is ["--install", "--isolated", var root]) setup.Install(LocalHost.IsolationRoot(root));
                    else return 2;
                    return 0;
                }
                finally { instance.ReleaseMutex(); }
            }

            if (fromPlugin)
            {
                enable = PluginEnable.Open(args[1]);
                isolated = enable.Isolated;
            }
            else if (args is ["--isolated", var path]) isolated = LocalHost.IsolationRoot(path);
            else if (args.Length != 0) return 2;
            if (!Acquire(instance, TimeSpan.Zero))
            {
                if (fromPlugin) throw new HostException("Prism 已在运行或正在启用。");
                if (isolated is null && !stop.WaitOne(0)) WindowsClient.FocusAttached();
                return 0;
            }
            try
            {
                stop.Reset();
                using var cancellation = new CancellationTokenSource();
                var wait = ThreadPool.RegisterWaitForSingleObject(stop, (_, _) => cancellation.Cancel(), null, -1, true);
                try
                {
                    try
                    {
                        enable?.AcceptAsync(cancellation.Token).GetAwaiter().GetResult();
                        using var host = WindowsClient.OpenAsync(isolated, cancellation.Token, enable?.Target).GetAwaiter().GetResult();
                        string preferences = Path.Combine(LocalHost.LocalApplicationData(isolated), "PrismChatGPTWindows", "preferences.json");
                        RendererBridge.RunAsync(host, preferences, cancellation.Token).GetAwaiter().GetResult();
                    }
                    catch (OperationCanceledException) when (cancellation.IsCancellationRequested)
                    {
                        enable?.Fail("Prism 启用已取消。");
                    }
                }
                finally { wait.Unregister(null); }
            }
            finally { instance.ReleaseMutex(); }
            return 0;
        }
        catch (Exception error)
        {
            string message = error is HostException ? error.Message : $"Prism 无法完成操作（错误 0x{error.HResult:X8}）。";
            if (fromPlugin) enable?.Fail(message);
            else if (installing) File.WriteAllText(Path.Combine(AppContext.BaseDirectory, "install-error.txt"), message);
            else if (isolated is not null) File.WriteAllText(Path.Combine(isolated, "prism-error.txt"), message);
            else _ = MessageBox(IntPtr.Zero, message, "ChatGPT + Prism", 0x40);
            return 1;
        }
        finally { enable?.Finish(); }
    }

    private static bool Acquire(Mutex mutex, TimeSpan timeout)
    {
        try { return mutex.WaitOne(timeout); }
        catch (AbandonedMutexException) { return true; }
    }

    [DllImport("user32.dll", EntryPoint = "MessageBoxW", CharSet = CharSet.Unicode)]
    private static extern int MessageBox(IntPtr window, string text, string caption, uint type);
}
