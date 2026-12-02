using System.Diagnostics;
using System.Windows;
using System.Windows.Automation;

namespace Prism;

internal sealed record ComposerFrame(uint Dpi, PhysicalRect Card, PhysicalRect Client, PhysicalRect[] Obstacles);

internal sealed class ComposerLocator
{
    private const string EditorClass = "ProseMirror";
    private const string CardPrefix = "ComposerLayoutBody-";
    private const string ChromePrefix = "ComposerChrome-";
    private const string GreetingPrefix = "Greeting-";
    private static readonly TreeWalker Raw = TreeWalker.RawViewWalker;
    private static readonly System.Windows.Automation.Condition Editors = new AndCondition(
        new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit),
        new PropertyCondition(AutomationElement.IsOffscreenProperty, false));
    private static readonly System.Windows.Automation.Condition VisibleText = new AndCondition(
        new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Text),
        new PropertyCondition(AutomationElement.IsOffscreenProperty, false));

    private readonly DesktopWindow desktop;
    private readonly Stopwatch clock = Stopwatch.StartNew();
    private nint window;
    private Candidate? tracked;
    private PhysicalRect lastCard;
    private PhysicalRect lastClient;
    private long nextDiscovery;
    private long nextObstacles;
    private PhysicalRect[] obstacles = [];
    private bool blocked;

    internal ComposerLocator(DesktopWindow desktop) => this.desktop = desktop;

    internal ComposerFrame? Sample()
    {
        if (!desktop.TryGetForeground(out nint foreground, out var client, out uint dpi))
        {
            window = 0;
            tracked = null;
            return null;
        }
        if (window != foreground)
        {
            window = foreground;
            tracked = null;
            RefreshAnchors();
        }

        try
        {
            long now = clock.ElapsedMilliseconds;
            if (now >= nextDiscovery)
            {
                tracked = Discover(window, client, dpi);
                nextDiscovery = now + (tracked is null ? 290 : 1100);
            }
            if (tracked is null || !TryReadCard(tracked, client, dpi, out var card))
            {
                if (tracked is not null)
                {
                    tracked = null;
                    RefreshAnchors();
                }
                return null;
            }

            if (now >= nextObstacles || (card != lastCard || client != lastClient) && now + 230 >= nextObstacles)
            {
                (blocked, obstacles) = MeasureObstacles(tracked, card, client, dpi);
                lastCard = card;
                lastClient = client;
                nextObstacles = clock.ElapsedMilliseconds + 290;
            }

            if (blocked || desktop.Foreground != window)
                return null;

            int dx = client.Left - lastClient.Left;
            int dy = client.Top - lastClient.Top;
            var translated = dx == 0 && dy == 0 ? obstacles : obstacles.Select(rect =>
                new PhysicalRect(rect.Left + dx, rect.Top + dy, rect.Right + dx, rect.Bottom + dy)).ToArray();
            return new ComposerFrame(dpi, card, client, translated);
        }
        catch (Exception error) when (error is ElementNotAvailableException or InvalidOperationException or
            System.Runtime.InteropServices.COMException or ArgumentException)
        {
            tracked = null;
            RefreshAnchors();
            return null;
        }
    }

    private void RefreshAnchors()
    {
        nextDiscovery = 0;
        nextObstacles = 0;
        blocked = false;
        obstacles = [];
    }

    private static Candidate? Discover(nint handle, PhysicalRect client, uint dpi)
    {
        var root = AutomationElement.FromHandle(handle);
        var editors = root.FindAll(TreeScope.Descendants, Editors);
        Candidate? recognized = null;
        foreach (AutomationElement editor in editors)
        {
            if (!editor.Current.ClassName.Split(' ', StringSplitOptions.RemoveEmptyEntries).Contains(EditorClass))
                continue;
            var candidate = FindCardAncestors(editor);
            if (candidate is null || !TryReadCard(candidate, client, dpi, out _))
                continue;
            if (recognized is not null)
                return null;
            recognized = candidate;
        }
        return recognized;
    }

    private sealed record Candidate(AutomationElement Editor, AutomationElement Body, AutomationElement? Rail,
        AutomationElement? Pane, AutomationElement? Document, AutomationElement? Greeting);

    private static Candidate? FindCardAncestors(AutomationElement editor)
    {
        AutomationElement? body = null;
        AutomationElement? rail = null;
        AutomationElement? pane = null;
        AutomationElement? document = null;
        AutomationElement? greeting = null;
        bool passedChrome = false;
        for (var node = Raw.GetParent(editor); node is not null; node = Raw.GetParent(node))
        {
            var details = node.Current;
            if (details.ControlType == ControlType.Document)
            {
                document = node;
                break;
            }
            if (body is null)
            {
                if (details.ClassName.StartsWith(CardPrefix, StringComparison.Ordinal))
                    body = node;
                continue;
            }
            if (rail is null && details.ClassName == "contents")
                rail = FindAttachedRail(node);
            if (details.ClassName.StartsWith(ChromePrefix, StringComparison.Ordinal))
                passedChrome = true;
            if (passedChrome && details.ClassName.Contains("group/home-composer-layout", StringComparison.Ordinal))
                greeting = FindGreeting(node);
            if (passedChrome && pane is null && details.ClassName.Contains("@container/left-panel", StringComparison.Ordinal))
                pane = node;
        }
        return body is null ? null : new Candidate(editor, body, rail, pane, document, greeting);
    }

    private static AutomationElement? FindGreeting(AutomationElement container, bool checkContents = true)
    {
        for (var node = Raw.GetFirstChild(container); node is not null; node = Raw.GetNextSibling(node))
        {
            string name = node.Current.ClassName;
            if (name.StartsWith(GreetingPrefix, StringComparison.Ordinal))
                return node;
            if (checkContents && name == "contents" && FindGreeting(node, false) is { } greeting)
                return greeting;
        }
        return null;
    }

    private static AutomationElement? FindAttachedRail(AutomationElement container)
    {
        for (var node = Raw.GetFirstChild(container); node is not null; node = Raw.GetNextSibling(node))
        {
            string name = node.Current.ClassName;
            if (name.Contains("rail-", StringComparison.Ordinal) && name.Contains("attached-", StringComparison.Ordinal))
                return node;
        }
        return null;
    }

    private static bool TryReadCard(Candidate candidate, PhysicalRect client, uint dpi, out PhysicalRect card)
    {
        var editor = candidate.Editor.Current;
        var body = candidate.Body.Current;
        card = default;
        if (editor.IsOffscreen || body.IsOffscreen)
            return false;

        var editBounds = RectOf(editor.BoundingRectangle);
        var bounds = RectOf(body.BoundingRectangle);
        var visible = client;
        if (candidate.Document is not null)
            visible = visible.Intersect(RectOf(candidate.Document.Current.BoundingRectangle));
        if (candidate.Pane is not null)
            visible = visible.Intersect(RectOf(candidate.Pane.Current.BoundingRectangle));

        var clipped = bounds.Intersect(visible);
        var editable = editBounds.Intersect(clipped);
        if (clipped.Width < Pixels(128, dpi) || editable.Width < Pixels(60, dpi) || editable.Height < Pixels(12, dpi) ||
            bounds.Top < visible.Top)
            return false;

        if (candidate.Rail is not null && !candidate.Rail.Current.IsOffscreen)
        {
            var rail = RectOf(candidate.Rail.Current.BoundingRectangle).Intersect(visible);
            if (rail.Top < clipped.Top && rail.Bottom >= clipped.Top && rail.Width >= clipped.Width / 2 &&
                clipped.Top - rail.Top <= Pixels(112, dpi))
            {
                clipped = clipped with { Top = rail.Top };
            }
        }
        card = clipped;
        return true;
    }

    private static (bool Blocked, PhysicalRect[] Obstacles) MeasureObstacles(
        Candidate candidate, PhysicalRect card, PhysicalRect client, uint dpi)
    {
        var focused = AutomationElement.FocusedElement;
        if (focused is not null && focused.Current.ProcessId == candidate.Editor.Current.ProcessId && IsPopup(focused))
            return (true, []);

        var obstacles = new HashSet<PhysicalRect>();
        var band = new PhysicalRect(card.Left, Math.Max(client.Top, card.Top - Pixels(132, dpi)), card.Right, card.Top);
        if (band.IsEmpty)
            return (true, []);

        // The home banner can ignore hit testing while its heading and description remain visible.
        if (candidate.Greeting is not null && !candidate.Greeting.Current.IsOffscreen)
        {
            foreach (AutomationElement label in candidate.Greeting.FindAll(TreeScope.Descendants, VisibleText))
            {
                var box = RectOf(label.Current.BoundingRectangle).Intersect(band);
                if (!box.IsEmpty)
                    obstacles.Add(box);
            }
        }

        // Accessibility hit testing uses the visible stacking order, including a peeking sidebar.
        for (int column = 0; column < 9; column++)
        {
            int x = band.Left + (column * 2 + 1) * band.Width / 18;
            foreach (int offset in new[] { 10, 42, 84, 122 })
            {
                int y = card.Top - Pixels(offset, dpi);
                if (!band.Contains(x, y))
                    continue;
                var hit = AutomationElement.FromPoint(new Point(x, y));
                if (hit is null)
                    continue;
                var details = hit.Current;
                if (details.ControlType == ControlType.Window && details.ClassName == "Chrome_WidgetWin_1" ||
                    details.ControlType == ControlType.Document && details.AutomationId == "RootWebArea")
                    continue;
                if (IsPopupControl(details))
                    return (true, []);

                if (details.ControlType == ControlType.Text || details.ControlType == ControlType.Button ||
                    details.ControlType == ControlType.Hyperlink || details.ControlType == ControlType.Image ||
                    details.ControlType == ControlType.Edit || details.ControlType == ControlType.ListItem ||
                    details.ControlType == ControlType.TabItem || details.ControlType == ControlType.CheckBox)
                {
                    var box = RectOf(details.BoundingRectangle).Intersect(band);
                    if (!box.IsEmpty)
                        obstacles.Add(box);
                }
            }
        }
        return (false, obstacles.OrderBy(box => box.Left).ThenBy(box => box.Top).ThenBy(box => box.Right).ThenBy(box => box.Bottom).ToArray());
    }

    private static bool IsPopup(AutomationElement hit)
    {
        for (AutomationElement? node = hit; node is not null; node = Raw.GetParent(node))
        {
            var details = node.Current;
            if (details.ControlType == ControlType.Document)
                return false;
            if (IsPopupControl(details))
                return true;
        }
        return false;
    }

    private static bool IsPopupControl(AutomationElement.AutomationElementInformation details) =>
        details.ControlType == ControlType.Menu || details.ControlType == ControlType.MenuItem ||
        details.ControlType == ControlType.ToolTip ||
        details.ControlType == ControlType.Window && details.ClassName != "Chrome_WidgetWin_1" ||
        details.ClassName.Contains("data-[state=open]", StringComparison.Ordinal) &&
            (details.ClassName.Contains("popover-content", StringComparison.Ordinal) ||
                details.ClassName.Contains("dialog-content", StringComparison.Ordinal));

    private static PhysicalRect RectOf(Rect rect) => rect.IsEmpty || !double.IsFinite(rect.X) || !double.IsFinite(rect.Y) ||
        !double.IsFinite(rect.Width) || !double.IsFinite(rect.Height) ? default : new(
            (int)Math.Round(rect.Left), (int)Math.Round(rect.Top),
            (int)Math.Round(rect.Right), (int)Math.Round(rect.Bottom));

    private static int Pixels(int dip, uint dpi) => (int)Math.Round(dip * dpi / 96d);
}
