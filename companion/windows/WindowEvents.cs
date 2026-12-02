using System.Runtime.InteropServices;

namespace Prism;

internal static class WindowEvents
{
    internal static void Start(AutoResetEvent signal, DesktopWindow desktop)
    {
        var thread = new Thread(() => Observe(signal, desktop)) { IsBackground = true, Name = "Prism window events" };
        thread.Start();
    }

    private static void Observe(AutoResetEvent signal, DesktopWindow desktop)
    {
        WinEvent callback = (_, kind, handle, objectId, childId, _, _) =>
        {
            if (kind == 3 || (objectId == 0 && childId == 0 && handle == desktop.Foreground))
                signal.Set();
        };

        var hooks = new[]
        {
            SetWinEventHook(0x0003, 0x0003, 0, callback, 0, 0, 2), // foreground
            SetWinEventHook(0x000A, 0x000B, 0, callback, 0, 0, 2), // move/size
            SetWinEventHook(0x0016, 0x0017, 0, callback, 0, 0, 2), // minimize
            SetWinEventHook(0x800B, 0x800B, 0, callback, 0, 0, 2), // window location
        };

        try
        {
            while (GetMessage(out _, 0, 0, 0) > 0) { }
        }
        finally
        {
            foreach (var hook in hooks)
                if (hook != 0)
                    _ = UnhookWinEvent(hook);
            GC.KeepAlive(callback);
        }
    }

    private delegate void WinEvent(nint hook, uint kind, nint handle, int objectId, int childId, uint threadId, uint time);

    [StructLayout(LayoutKind.Sequential)]
    private struct Message
    {
        public nint Window;
        public uint Id;
        public nuint WParam;
        public nint LParam;
        public uint Time;
        public int X;
        public int Y;
        public uint Private;
    }

    [DllImport("user32.dll")]
    private static extern nint SetWinEventHook(uint min, uint max, nint module, WinEvent callback, uint pid, uint thread, uint flags);
    [DllImport("user32.dll")] private static extern bool UnhookWinEvent(nint hook);
    [DllImport("user32.dll", EntryPoint = "GetMessageW")]
    private static extern int GetMessage(out Message message, nint window, uint min, uint max);
}
