using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;

namespace Prism;

[StructLayout(LayoutKind.Sequential)]
internal readonly record struct PhysicalRect(int Left, int Top, int Right, int Bottom)
{
    internal int Width => Right - Left;
    internal int Height => Bottom - Top;
    internal bool IsEmpty => Width <= 0 || Height <= 0;
    internal bool Contains(int x, int y) => x >= Left && x < Right && y >= Top && y < Bottom;

    internal PhysicalRect Intersect(PhysicalRect other) => new(
        Math.Max(Left, other.Left), Math.Max(Top, other.Top),
        Math.Min(Right, other.Right), Math.Min(Bottom, other.Bottom));
}

internal sealed class DesktopWindow
{
    private const string ChatGptPackage = "OpenAI.Codex_2p2nqsd0c76g0";
    private nint lastHandle;
    private uint lastProcess;
    private bool lastWasChatGpt;

    internal nint Foreground => GetForegroundWindow();

    internal bool TryGetForeground(out nint handle, out PhysicalRect client, out uint dpi)
    {
        handle = GetForegroundWindow();
        client = default;
        dpi = 0;
        if (handle == 0 || IsIconic(handle) || !IsWindowEnabled(handle) || GetWindow(handle, 4) != 0)
            return false;

        _ = GetWindowThreadProcessId(handle, out uint processId);
        if (handle != lastHandle || processId != lastProcess)
        {
            lastHandle = handle;
            lastProcess = processId;
            lastWasChatGpt = IsChatGptProcess(processId);
        }
        if (!lastWasChatGpt || !GetClientRect(handle, out PhysicalRect local))
            return false;

        var origin = new Point();
        if (!ClientToScreen(handle, ref origin))
            return false;

        var monitor = MonitorFromWindow(handle, 2);
        var info = new MonitorInfo { Size = Marshal.SizeOf<MonitorInfo>() };
        if (monitor == 0 || !GetMonitorInfo(monitor, ref info))
            return false;

        client = new PhysicalRect(origin.X, origin.Y, origin.X + local.Right, origin.Y + local.Bottom)
            .Intersect(info.Work);
        dpi = GetDpiForWindow(handle);
        return dpi > 0 && !client.IsEmpty;
    }

    private static bool IsChatGptProcess(uint processId)
    {
        using var process = OpenProcess(0x1000, false, processId);
        if (process.IsInvalid)
            return false;

        uint length = 128;
        var family = new StringBuilder((int)length);
        return GetPackageFamilyName(process, ref length, family) == 0 &&
            string.Equals(family.ToString(), ChatGptPackage, StringComparison.OrdinalIgnoreCase);
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Point { public int X, Y; }

    [StructLayout(LayoutKind.Sequential)]
    private struct MonitorInfo
    {
        public int Size;
        public PhysicalRect Screen;
        public PhysicalRect Work;
        public int Flags;
    }

    [DllImport("user32.dll")] private static extern nint GetForegroundWindow();
    [DllImport("user32.dll")] private static extern bool IsIconic(nint handle);
    [DllImport("user32.dll")] private static extern bool IsWindowEnabled(nint handle);
    [DllImport("user32.dll")] private static extern nint GetWindow(nint handle, uint command);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(nint handle, out uint processId);
    [DllImport("user32.dll")] private static extern uint GetDpiForWindow(nint handle);
    [DllImport("user32.dll")] private static extern bool GetClientRect(nint handle, out PhysicalRect rect);
    [DllImport("user32.dll")] private static extern bool ClientToScreen(nint handle, ref Point point);
    [DllImport("user32.dll")] private static extern nint MonitorFromWindow(nint handle, uint flags);
    [DllImport("user32.dll", EntryPoint = "GetMonitorInfoW")]
    private static extern bool GetMonitorInfo(nint monitor, ref MonitorInfo info);
    [DllImport("kernel32.dll")] private static extern SafeProcessHandle OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int GetPackageFamilyName(SafeProcessHandle process, ref uint length, StringBuilder result);
}
