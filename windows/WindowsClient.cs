using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

internal static class WindowsClient
{
    private static readonly int[] QuitKeys = [0x10, 0x11, 0x12, 0x5B, 0x5C, 0x51];
    internal sealed record PluginTarget(int Pid, long StartedAt, long Window, DateTimeOffset Expires);

    public static PluginTarget CapturePluginTarget(string? isolated)
    {
        var (host, window) = FindRunning(isolated);
        using (host)
        {
            if (host is null || !OwnsForeground(host, window)) throw ForegroundChanged();
            return new PluginTarget(host.Pid, host.StartedAt, (long)window, DateTimeOffset.UtcNow.AddSeconds(8));
        }
    }

    public static void VerifyPluginTarget(string? isolated, PluginTarget target)
    {
        var (host, window) = FindRunning(isolated);
        using (host) RequirePluginTarget(host, window, target);
    }

    public static async Task<LocalHost> OpenAsync(string? isolated, CancellationToken stop, PluginTarget? target = null)
    {
        stop.ThrowIfCancellationRequested();
        var (host, window) = FindRunning(isolated);
        try
        {
            if (target is not null) RequirePluginTarget(host, window, target);
            if (host is not null && CdpTransport.PrivatePort(host) is not null) return host;
        }
        catch
        {
            host?.Dispose();
            throw;
        }
        if (host is not null)
        {
            using (host)
            {
                if (!host.Exited)
                {
                    await RequestQuitAsync(host, window, stop, target);
                    using var timeout = CancellationTokenSource.CreateLinkedTokenSource(stop);
                    timeout.CancelAfter(TimeSpan.FromSeconds(15));
                    try { await host.WaitForExitAsync(timeout.Token); }
                    catch (OperationCanceledException) when (!stop.IsCancellationRequested)
                    {
                        throw new HostException(target is null
                            ? "ChatGPT 尚未退出。请完成客户端的退出确认，再打开 ChatGPT + Prism。"
                            : "ChatGPT 尚未退出，Prism 已停止本次重开请求。");
                    }
                }
                else if (target is not null) throw ForegroundChanged();
            }

            // Windows or the user may have reopened ChatGPT while the old process was exiting.
            (host, _) = FindRunning(isolated, includeHiddenBare: target is not null);
            if (host is not null)
            {
                if (target is null && CdpTransport.PrivatePort(host) is not null) return host;
                host.Dispose();
                throw new HostException(target is null
                    ? "ChatGPT 已通过另一个入口重新打开。请再次点击 ChatGPT + Prism。"
                    : "ChatGPT 已重新打开。需要时请在新窗口再次启用 Prism。");
            }
        }

        stop.ThrowIfCancellationRequested();
        return LocalHost.StartWindows(isolated, restartingFromPlugin: target is not null);
    }

    public static void FocusAttached()
    {
        try
        {
            var (host, window) = FindRunning(null);
            using (host)
                if (host is not null && CdpTransport.PrivatePort(host) is not null && OwnsWindow(host, window))
                    ShowClient(window);
        }
        catch (HostException) { } // The launcher that owns the mutex reports startup errors.
    }

    private static (LocalHost? Host, nint Window) FindRunning(string? isolated, bool includeHiddenBare = true)
    {
        List<LocalHost> candidates = LocalHost.OpenWindowsCandidates(isolated);
        LocalHost? selected = null;
        nint selectedWindow = 0;
        int bestPriority = 0;
        bool tied = false;
        try
        {
            foreach (var candidate in candidates)
            {
                nint window = FindWindow(candidate.Pid);
                bool visible = window != 0 && IsWindowVisible(window);
                bool connectable = CdpTransport.PrivatePort(candidate) is not null;
                if (!visible && !connectable && (window == 0 || !includeHiddenBare)) continue;
                // Store activation can leave a second, hidden window. Prefer the visible client.
                int priority = (visible ? 2 : 0) + (connectable ? 2 : 1);
                if (priority < bestPriority) continue;
                if (priority == bestPriority)
                {
                    tied = true;
                    continue;
                }
                selected = candidate;
                selectedWindow = window;
                bestPriority = priority;
                tied = false;
            }
            if (tied) throw new HostException("检测到多个 ChatGPT 实例，Prism 无法安全选择要连接的窗口。");
            if (selected is not null) candidates.Remove(selected);
            return (selected, selectedWindow);
        }
        finally
        {
            foreach (var candidate in candidates) candidate.Dispose();
        }
    }

    private static async Task RequestQuitAsync(LocalHost host, nint window, CancellationToken stop, PluginTarget? target)
    {
        stop.ThrowIfCancellationRequested();
        if (!OwnsWindow(host, window))
            throw new HostException("Prism 找不到可操作的 ChatGPT 窗口。请从托盘打开 ChatGPT 后重试。");

        if (target is null) ShowClient(window);
        var wait = Stopwatch.StartNew();
        while (wait.Elapsed < TimeSpan.FromSeconds(2))
        {
            stop.ThrowIfCancellationRequested();
            if (target is not null) RequirePluginTarget(host, window, target);
            if (host.Exited)
            {
                if (target is not null) throw ForegroundChanged();
                return;
            }
            if (QuitKeys.All(key => GetAsyncKeyState(key) >= 0) && OwnsWindow(host, window) && GetForegroundWindow() == window)
            {
                // Ctrl+Q is ChatGPT's Quit command. Send the full chord together to the verified foreground window.
                Input[] input = [Key(0x11), Key(0x51), Key(0x51, true), Key(0x11, true)];
                uint sent = SendInput((uint)input.Length, input, Marshal.SizeOf<Input>());
                if (sent == input.Length) return;
                if (sent is > 0 and < 4)
                {
                    Input[] release = [Key(0x51, true), Key(0x11, true)];
                    _ = SendInput((uint)release.Length, release, Marshal.SizeOf<Input>());
                }
                break;
            }
            await Task.Delay(50, stop);
        }
        throw new HostException("Prism 无法向当前 ChatGPT 窗口发送退出命令。请切回 ChatGPT 窗口后重试。");
    }

    private static nint FindWindow(int pid)
    {
        nint found = 0;
        var name = new StringBuilder(64);
        EnumWindows((window, _) =>
        {
            GetWindowThreadProcessId(window, out uint owner);
            if (owner != pid || GetWindow(window, 4) != 0 || GetWindowTextLength(window) == 0 ||
                GetClassName(window, name, name.Capacity) == 0 || name.ToString() != "Chrome_WidgetWin_1") return true;
            found = window;
            return !IsWindowVisible(window);
        }, 0);
        return found;
    }

    private static bool OwnsWindow(LocalHost host, nint window) => window != 0 && host.VerifyProcess() &&
        GetWindowThreadProcessId(window, out uint owner) != 0 && owner == host.Pid;

    private static bool OwnsForeground(LocalHost host, nint window) => OwnsWindow(host, window) &&
        IsWindowVisible(window) && !IsIconic(window) && GetForegroundWindow() == window;

    private static void RequirePluginTarget(LocalHost? host, nint window, PluginTarget target)
    {
        if (DateTimeOffset.UtcNow >= target.Expires) throw new HostException("此次启用请求已过期，请重新点击启用 Prism。");
        if (host is null || host.Pid != target.Pid || (long)window != target.Window ||
            !OwnsForeground(host, window) || host.StartedAt != target.StartedAt) throw ForegroundChanged();
    }

    private static HostException ForegroundChanged() => new("请在前台 ChatGPT 主窗口的插件详情页重新点击启用 Prism。");

    private static void ShowClient(nint window)
    {
        if (!IsWindowVisible(window) || IsIconic(window)) _ = ShowWindowAsync(window, 9);
        _ = SetForegroundWindow(window);
    }

    private static Input Key(ushort key, bool up = false) => new()
    {
        Type = 1,
        Data = new InputData { Keyboard = new KeyboardInput { Key = key, Flags = up ? 2u : 0u } }
    };

    [StructLayout(LayoutKind.Sequential)]
    private struct KeyboardInput
    {
        public ushort Key, Scan;
        public uint Flags, Time;
        public nuint Extra;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MouseInput
    {
        public int X, Y;
        public uint Data, Flags, Time;
        public nuint Extra;
    }

    [StructLayout(LayoutKind.Explicit)]
    private struct InputData
    {
        [FieldOffset(0)] public KeyboardInput Keyboard;
        [FieldOffset(0)] public MouseInput Mouse;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Input
    {
        public uint Type;
        public InputData Data;
    }

    private delegate bool WindowCallback(nint window, nint parameter);

    [DllImport("user32.dll")] private static extern bool EnumWindows(WindowCallback callback, nint parameter);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(nint window, out uint pid);
    [DllImport("user32.dll")] private static extern nint GetWindow(nint window, uint command);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(nint window, StringBuilder name, int capacity);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowTextLength(nint window);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(nint window);
    [DllImport("user32.dll")] private static extern bool IsIconic(nint window);
    [DllImport("user32.dll")] private static extern bool ShowWindowAsync(nint window, int command);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(nint window);
    [DllImport("user32.dll")] private static extern nint GetForegroundWindow();
    [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] private static extern uint SendInput(uint count, Input[] input, int size);
}
