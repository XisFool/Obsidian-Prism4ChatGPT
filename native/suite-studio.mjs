const unknownWorkspace = '未指定工作区';

// The loader runs only in response to the Studio button or refresh button.
// Its rows contain a last-write timestamp and a short workspace label only.
export function renderStudio(container, load) {
  if (!container || typeof load !== 'function') throw new TypeError('Studio requires a container and loader');
  const doc = container.ownerDocument;
  const root = doc.createElement('section');
  root.className = 'prism-studio';
  root.innerHTML = `
    <style>
      .prism-studio { margin-top:16px; color:inherit; }
      .prism-studio *, .prism-studio *::before, .prism-studio *::after { box-sizing:border-box; }
      .prism-studio button, .prism-studio select { font:inherit; color:inherit; }
      .prism-studio button { cursor:pointer; }
      .prism-studio button:focus-visible, .prism-studio select:focus-visible { outline:2px solid var(--accent,#9f9aff); outline-offset:2px; }
      .prism-studio [hidden] { display:none !important; }
      .prism-studio-open { width:100%; display:flex; justify-content:space-between; align-items:center; gap:12px;
        text-align:left; border:1px solid var(--line,#5c6074); border-radius:12px; padding:13px 15px;
        color:inherit; background:var(--surface,#22283a); }
      .prism-studio-open strong { display:block; font-size:15px; }
      .prism-studio-open small { display:block; color:var(--muted,#b8bbd0); margin-top:2px; }
      .prism-studio-body { margin-top:10px; padding:15px; border:1px solid var(--line,#5c6074);
        border-radius:12px; background:var(--surface,#22283a); }
      .prism-studio-top, .prism-studio-controls, .prism-studio-tabs, .prism-studio-ranges {
        display:flex; flex-wrap:wrap; align-items:center; gap:7px; }
      .prism-studio-top { justify-content:space-between; margin-bottom:12px; }
      .prism-studio-controls { margin-bottom:12px; }
      .prism-studio-tabs button, .prism-studio-ranges button, .prism-studio-refresh, .prism-studio select {
        border:1px solid var(--line,#5c6074); border-radius:7px; background:transparent; padding:4px 8px; }
      .prism-studio button[aria-pressed="true"] { background:var(--accent,#9f9aff); color:var(--base,#171a28); }
      .prism-studio select { max-width:100%; min-width:110px; background:var(--surface,#22283a); }
      .prism-studio-stats { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; margin:12px 0; }
      .prism-studio-stat { padding:9px; border:1px solid var(--line,#5c6074); border-radius:8px; min-width:0; }
      .prism-studio-stat span { display:block; color:var(--muted,#b8bbd0); font-size:12px; }
      .prism-studio-stat strong { display:block; font-size:20px; font-variant-numeric:tabular-nums; }
      .prism-studio-heat { display:grid; grid-template-rows:repeat(7,12px); grid-auto-columns:12px;
        grid-auto-flow:column; gap:3px; overflow-x:auto; padding:3px; }
      .prism-studio-cell { width:12px; height:12px; padding:0; border:0; border-radius:3px;
        background:color-mix(in srgb,currentColor 12%,transparent); }
      .prism-studio-cell[data-level="1"] { background:color-mix(in srgb,var(--accent,#9f9aff) 28%,transparent); }
      .prism-studio-cell[data-level="2"] { background:color-mix(in srgb,var(--accent,#9f9aff) 48%,transparent); }
      .prism-studio-cell[data-level="3"] { background:color-mix(in srgb,var(--accent,#9f9aff) 68%,transparent); }
      .prism-studio-cell[data-level="4"] { background:var(--accent,#9f9aff); }
      .prism-studio-trend { height:120px; display:flex; gap:3px; align-items:end; padding:4px 0 0;
        border-bottom:1px solid var(--line,#5c6074); }
      .prism-studio-bar { flex:1 1 0; min-width:3px; background:var(--accent,#9f9aff); border-radius:3px 3px 0 0; }
      .prism-studio-note, .prism-studio-status { color:var(--muted,#b8bbd0); font-size:12px; margin:9px 0 0; }
      .prism-studio-status:empty { display:none; }
      @media (max-width:450px) { .prism-studio-stats { grid-template-columns:1fr; } }
    </style>
    <button type="button" class="prism-studio-open" aria-expanded="false">
      <span><strong>Studio 活动</strong><small>查看本地会话的近期更新</small></span><span aria-hidden="true">›</span>
    </button>
    <div class="prism-studio-body" role="region" aria-label="Studio 活动" hidden>
      <div class="prism-studio-top">
        <div class="prism-studio-tabs" role="group" aria-label="活动视图">
          <button type="button" data-view="overview" aria-pressed="true">概览</button>
          <button type="button" data-view="trend" aria-pressed="false">趋势</button>
        </div>
        <button type="button" class="prism-studio-refresh">刷新</button>
      </div>
      <div class="prism-studio-controls">
        <select aria-label="工作区筛选"><option value="">全部项目</option></select>
        <div class="prism-studio-ranges" role="group" aria-label="日期范围">
          <button type="button" data-range="all" aria-pressed="true">全部</button>
          <button type="button" data-range="30" aria-pressed="false">30 天</button>
          <button type="button" data-range="7" aria-pressed="false">7 天</button>
        </div>
      </div>
      <div class="prism-studio-stats" aria-label="会话活动统计"></div>
      <div class="prism-studio-chart"></div>
      <p class="prism-studio-note"></p>
      <p class="prism-studio-status" role="status" aria-live="polite"></p>
    </div>`;
  container.append(root);

  const open = root.querySelector('.prism-studio-open');
  const body = root.querySelector('.prism-studio-body');
  const refresh = root.querySelector('.prism-studio-refresh');
  const select = root.querySelector('select');
  const stats = root.querySelector('.prism-studio-stats');
  const chart = root.querySelector('.prism-studio-chart');
  const note = root.querySelector('.prism-studio-note');
  const status = root.querySelector('.prism-studio-status');
  const tabs = root.querySelector('.prism-studio-tabs');
  const ranges = root.querySelector('.prism-studio-ranges');
  let rows = [], partial = false, loaded = false, disposed = false, request = 0;
  let view = 'overview', range = 'all';

  function localKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  function shift(date, amount) { return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount); }
  function validate(result) {
    if (!result || !Array.isArray(result.sessions) || result.sessions.length > 1000 || typeof result.truncated !== 'boolean') {
      throw new Error('Invalid Studio response');
    }
    return result.sessions.map(row => {
      if (!row || typeof row.updatedAt !== 'string' || typeof row.workspace !== 'string' ||
          !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(row.updatedAt) ||
          row.workspace.length > 64 || /[\\/\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(row.workspace)) {
        throw new Error('Invalid Studio row');
      }
      const date = new Date(row.updatedAt);
      if (!Number.isFinite(date.getTime())) throw new Error('Invalid Studio date');
      return { date, workspace: row.workspace || unknownWorkspace };
    });
  }
  function setChoices() {
    const current = select.value;
    const names = [...new Set(rows.map(row => row.workspace))].sort((a, b) => a.localeCompare(b));
    select.replaceChildren();
    const all = doc.createElement('option'); all.value = ''; all.textContent = '全部项目'; select.append(all);
    for (const name of names) {
      const option = doc.createElement('option'); option.value = name; option.textContent = name; select.append(option);
    }
    select.value = names.includes(current) ? current : '';
  }
  function stat(label, value) {
    const node = doc.createElement('div'); node.className = 'prism-studio-stat';
    const name = doc.createElement('span'); name.textContent = label;
    const number = doc.createElement('strong'); number.textContent = value.toLocaleString();
    node.append(name, number); return node;
  }
  function paint() {
    if (disposed || !loaded) return;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const end = localKey(today);
    const start = range === 'all' ? '' : localKey(shift(today, 1 - Number(range)));
    const filtered = select.value ? rows.filter(row => row.workspace === select.value) : rows;
    const selected = filtered.filter(row => {
      const day = localKey(row.date); return day <= end && (!start || day >= start);
    });
    const days = new Set(selected.map(row => localKey(row.date)));
    const spaces = new Set(selected.map(row => row.workspace).filter(name => name !== unknownWorkspace));
    stats.replaceChildren(stat('会话数', selected.length), stat('活跃天数', days.size), stat('活跃工作区', spaces.size));
    const counts = new Map();
    for (const row of filtered) {
      const key = localKey(row.date);
      if (key <= end) counts.set(key, (counts.get(key) || 0) + 1);
    }
    if (view === 'overview') drawHeat(counts, today);
    else drawTrend(counts, today, range === '7' ? 7 : 30);
    note.textContent = view === 'overview'
      ? '按本地会话文件的最近更新时间统计；热图显示近 26 周。同名工作区合并显示。'
      : `按本地会话文件的最近更新时间统计；趋势显示近 ${range === '7' ? 7 : 30} 天。同名工作区合并显示。`;
    status.textContent = partial ? '只展示部分可读取会话，统计未覆盖全部本地会话。'
      : rows.length === 0 ? '暂无可统计的本地会话。' : selected.length === 0 ? '所选范围暂无会话更新。' : '';
  }
  function drawHeat(counts, today) {
    const grid = doc.createElement('div'); grid.className = 'prism-studio-heat';
    grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', '近 26 周会话最近更新；使用方向键浏览日期');
    const cells = Array.from({ length: 182 }, (_, index) => {
      const key = localKey(shift(today, index - 181)); return { key, count: counts.get(key) || 0 };
    });
    const peak = Math.max(1, ...cells.map(cell => cell.count));
    cells.forEach(({ key, count }, index) => {
      const cell = doc.createElement('button'); cell.type = 'button'; cell.className = 'prism-studio-cell';
      cell.dataset.level = String(count ? Math.ceil(4 * count / peak) : 0);
      cell.title = `${key} · ${count} 个会话最近更新`; cell.setAttribute('aria-label', cell.title);
      cell.tabIndex = index === cells.length - 1 ? 0 : -1;
      cell.addEventListener('focus', () => { for (const other of grid.children) other.tabIndex = other === cell ? 0 : -1; });
      cell.addEventListener('keydown', event => {
        const jumps = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 };
        let next = event.key === 'Home' ? 0 : event.key === 'End' ? cells.length - 1 :
          Object.hasOwn(jumps, event.key) ? index + jumps[event.key] : null;
        if (next === null) return;
        event.preventDefault(); next = Math.max(0, Math.min(cells.length - 1, next)); grid.children[next]?.focus();
      });
      grid.append(cell);
    });
    chart.replaceChildren(grid);
  }
  function drawTrend(counts, today, amount) {
    const values = Array.from({ length: amount }, (_, index) => {
      const key = localKey(shift(today, index - amount + 1)); return { key, count: counts.get(key) || 0 };
    });
    const peak = Math.max(0, ...values.map(item => item.count));
    if (!peak) { const empty = doc.createElement('p'); empty.textContent = '这段时间还没有会话更新。'; chart.replaceChildren(empty); return; }
    const graph = doc.createElement('div'); graph.className = 'prism-studio-trend';
    graph.setAttribute('role', 'img'); graph.setAttribute('aria-label', `近 ${amount} 天会话最近更新，单日最高 ${peak} 个会话`);
    for (const item of values) {
      const bar = doc.createElement('span'); bar.className = 'prism-studio-bar';
      bar.style.height = `${item.count * 100 / peak}%`; bar.title = `${item.key} · ${item.count} 个会话`; graph.append(bar);
    }
    chart.replaceChildren(graph);
  }
  async function fetchData() {
    const ticket = ++request;
    status.textContent = '正在读取本地会话…'; refresh.disabled = true;
    try {
      const result = await load();
      if (disposed || body.hidden || ticket !== request) return;
      rows = validate(result); partial = result.truncated; loaded = true;
      setChoices(); paint();
    } catch {
      if (!disposed && !body.hidden && ticket === request) {
        loaded = false; stats.replaceChildren(); chart.replaceChildren(); note.textContent = '';
        status.textContent = '未能读取本地会话，请重试。';
      }
    } finally {
      if (!disposed && ticket === request) refresh.disabled = false;
    }
  }
  function toggle() {
    const showing = body.hidden;
    body.hidden = !showing; open.setAttribute('aria-expanded', String(showing));
    if (showing) void fetchData();
    else { request++; refresh.disabled = false; }
  }
  function clickView(event) {
    const button = event.target.closest('button[data-view]'); if (!button || !tabs.contains(button)) return;
    view = button.dataset.view;
    for (const item of tabs.querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === button));
    paint();
  }
  function clickRange(event) {
    const button = event.target.closest('button[data-range]'); if (!button || !ranges.contains(button)) return;
    range = button.dataset.range;
    for (const item of ranges.querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === button));
    paint();
  }
  function escape(event) {
    if (event.key === 'Escape' && !body.hidden) { event.preventDefault(); event.stopPropagation(); toggle(); open.focus(); }
  }
  open.addEventListener('click', toggle); refresh.addEventListener('click', fetchData);
  tabs.addEventListener('click', clickView); ranges.addEventListener('click', clickRange);
  select.addEventListener('change', paint); body.addEventListener('keydown', escape);

  return Object.freeze({
    dispose() {
      if (disposed) return;
      disposed = true; request++;
      open.removeEventListener('click', toggle); refresh.removeEventListener('click', fetchData);
      tabs.removeEventListener('click', clickView); ranges.removeEventListener('click', clickRange);
      select.removeEventListener('change', paint); body.removeEventListener('keydown', escape); root.remove();
    },
  });
}
