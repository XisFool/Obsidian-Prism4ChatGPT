using System.Net;
using System.Runtime.InteropServices;

internal static class TcpListenerOwner
{
    public static int? SingleLoopbackPort(int pid)
    {
        if (!TryList(2, out var ipv4)) return null;
        var owned = ipv4.Where(row => row.Pid == pid && row.Address.Equals(IPAddress.Loopback)).ToArray();
        return owned.Length == 1 ? owned[0].Port : null;
    }

    public static bool IsLoopbackOnly(int port, int pid)
    {
        if (!TryList(2, out var ipv4) || !TryList(23, out var ipv6)) return false;
        var listeners = ipv4.Concat(ipv6).Where(row => row.Port == port).ToArray();
        return listeners.Any(row => row.Address.Equals(IPAddress.Loopback)) &&
            listeners.All(row => row.Pid == pid && IPAddress.IsLoopback(row.Address));
    }

    private static bool TryList(uint family, out List<Listener> listeners)
    {
        listeners = [];
        uint bytes = 0;
        const int ownerPidListener = 3;
        if (GetExtendedTcpTable(IntPtr.Zero, ref bytes, false, family, ownerPidListener, 0) != 122 ||
            bytes is < 4 or > 4 * 1024 * 1024) return false;
        var table = Marshal.AllocHGlobal((int)bytes);
        try
        {
            if (GetExtendedTcpTable(table, ref bytes, false, family, ownerPidListener, 0) != 0) return false;
            bool v4 = family == 2;
            int rowSize = v4 ? 24 : 56;
            int count = Marshal.ReadInt32(table);
            if (count < 0 || count > (bytes - 4) / rowSize) return false;
            for (int i = 0; i < count; i++)
            {
                var row = IntPtr.Add(table, 4 + i * rowSize);
                byte[] address = new byte[v4 ? 4 : 16];
                Marshal.Copy(IntPtr.Add(row, v4 ? 4 : 0), address, 0, address.Length);
                int portOffset = v4 ? 8 : 20;
                int port = (Marshal.ReadByte(row, portOffset) << 8) | Marshal.ReadByte(row, portOffset + 1);
                int pid = Marshal.ReadInt32(row, v4 ? 20 : 52);
                listeners.Add(new Listener(new IPAddress(address), port, pid));
            }
            return true;
        }
        finally { Marshal.FreeHGlobal(table); }
    }

    private readonly record struct Listener(IPAddress Address, int Port, int Pid);

    [DllImport("iphlpapi.dll")]
    private static extern uint GetExtendedTcpTable(IntPtr table, ref uint size, [MarshalAs(UnmanagedType.Bool)] bool sort,
        uint addressFamily, int type, uint reserved);
}
