using System.Runtime.InteropServices;

namespace Prism;

internal sealed class OverlayMouse(nint window, uint owner)
{
    private const int LeftButton = 0x01;
    private const int Shift = 0x10;
    private const int Control = 0x11;
    private const uint LeftButtonDown = 0x0201;

    internal static OverlayMouse? FromArguments(string[] args) =>
        args is ["--overlay", var handle, var processId] && long.TryParse(handle, out long value) && value > 0 &&
        uint.TryParse(processId, out uint pid) && pid > 0 ? new OverlayMouse((nint)value, pid) : null;

    internal void Handle(string line)
    {
        if (line.Split(' ') is not ["left-down", var x, var y] || !int.TryParse(x, out int left) ||
            !int.TryParse(y, out int top) || !Pressed(LeftButton) ||
            GetWindowThreadProcessId(window, out uint pid) == 0 || pid != owner)
            return;

        var point = new Point { X = left, Y = top };
        if (!ScreenToClient(window, ref point) || !GetClientRect(window, out var bounds) || !bounds.Contains(point.X, point.Y))
            return;

        // Posting to the overlay HWND lets Chromium establish its normal Windows mouse capture.
        uint keys = 1;
        if (Pressed(Shift)) keys |= 4;
        if (Pressed(Control)) keys |= 8;
        _ = PostMessage(window, LeftButtonDown, keys, (point.Y << 16) | (point.X & 0xffff));
    }

    private static bool Pressed(int key) => (GetAsyncKeyState(key) & 0x8000) != 0;

    [StructLayout(LayoutKind.Sequential)]
    private struct Point { public int X, Y; }

    [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(nint hwnd, out uint processId);
    [DllImport("user32.dll")] private static extern bool ScreenToClient(nint hwnd, ref Point point);
    [DllImport("user32.dll")] private static extern bool GetClientRect(nint hwnd, out PhysicalRect bounds);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern bool PostMessage(nint hwnd, uint message, nuint keys, nint coordinates);
}
