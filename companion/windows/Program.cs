using System.Diagnostics;
using System.IO;
using System.Text.Json;

namespace Prism;

internal static class Program
{
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    [MTAThread]
    private static void Main(string[] args)
    {
        var desktop = new DesktopWindow();
        var locator = new ComposerLocator(desktop);
        if (args.SequenceEqual(new[] { "--once" }))
        {
            Console.WriteLine(JsonSerializer.Serialize(locator.Sample(), Json));
            return;
        }

        var wake = new AutoResetEvent(false);
        bool ownerExited = false;
        var overlayMouse = OverlayMouse.FromArguments(args);
        new Thread(() =>
        {
            try
            {
                while (Console.In.ReadLine() is string line)
                    overlayMouse?.Handle(line);
            }
            finally { Volatile.Write(ref ownerExited, true); wake.Set(); }
        }) { IsBackground = true, Name = "Prism companion lifetime" }.Start();
        WindowEvents.Start(wake, desktop);

        var clock = Stopwatch.StartNew();
        string? previous = null;
        long heartbeat = 0;
        try
        {
            while (!Volatile.Read(ref ownerExited))
            {
                var frame = JsonSerializer.Serialize(locator.Sample(), Json);
                long now = clock.ElapsedMilliseconds;
                if (frame != previous || now >= heartbeat)
                {
                    Console.WriteLine(frame);
                    previous = frame;
                    heartbeat = now + 500;
                }
                // Window events wake the locator immediately. Content edits update within the next sample.
                wake.WaitOne(frame == "null" ? 260 : 80);
            }
        }
        catch (IOException) { } // The companion closed the pipe.
    }
}
