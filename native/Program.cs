using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

internal static class Program
{
    private static readonly string InstanceName = "Local\\Prism.Native." + Convert.ToHexString(
        SHA256.HashData(Encoding.UTF8.GetBytes(AppContext.BaseDirectory.ToUpperInvariant())));

    [STAThread]
    private static int Main(string[] args)
    {
        string? isolated = null;
        try
        {
            using var instance = new Mutex(false, InstanceName);
            using var stop = new EventWaitHandle(false, EventResetMode.ManualReset, InstanceName + ".Stop");
            if (args is ["--stop"])
            {
                stop.Set();
                if (!Acquire(instance, TimeSpan.FromSeconds(20))) return 1;
                instance.ReleaseMutex();
                return 0;
            }

            if (args is ["--isolated", var path]) isolated = LocalHost.IsolationRoot(path);
            else if (args.Length != 0) return 2;

            if (!Acquire(instance, TimeSpan.Zero)) return 0;
            try
            {
                stop.Reset();
                using var cancellation = new CancellationTokenSource();
                var wait = ThreadPool.RegisterWaitForSingleObject(stop, (_, _) => cancellation.Cancel(), null, -1, true);
                try
                {
                    using var host = LocalHost.Launch(isolated);
                    try
                    {
                        Cdp.RunAsync(host, cancellation.Token).GetAwaiter().GetResult();
                    }
                    catch (OperationCanceledException) when (cancellation.IsCancellationRequested) { }
                }
                finally { wait.Unregister(null); }
            }
            finally { instance.ReleaseMutex(); }
            return 0;
        }
        catch (Exception exception)
        {
            // Keep local paths, command lines and web contents out of error messages.
            string message = exception is HostException ? exception.Message : "Prism could not start or communicate with ChatGPT.";
            if (isolated is not null)
                File.WriteAllText(Path.Combine(isolated, "prism-error.txt"), message);
            else
                _ = MessageBox(IntPtr.Zero, message, "Prism for ChatGPT", 0x10);
            return 1;
        }
    }

    private static bool Acquire(Mutex mutex, TimeSpan timeout)
    {
        try { return mutex.WaitOne(timeout); }
        catch (AbandonedMutexException) { return true; }
    }

    [DllImport("user32.dll", EntryPoint = "MessageBoxW", CharSet = CharSet.Unicode)]
    private static extern int MessageBox(IntPtr window, string text, string caption, uint type);
}
