export const maxTitleLength = 60;

function visible(element) {
  const rect = element.getBoundingClientRect();
  return element.isConnected && rect.width > 0 && rect.height > 0 &&
    !element.closest('[aria-hidden="true"],[hidden]') && getComputedStyle(element).visibility !== 'hidden';
}

function activeId() { return globalThis.__prismNativeVialV1?.readPlacement()?.activeId; }

export function readThreadTitle() {
  const id = activeId();
  if (!id) return null;
  const rows = [...document.querySelectorAll('[data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-id]')]
    .filter(row => {
      const key = row.getAttribute('data-app-action-sidebar-thread-id')?.toLowerCase();
      return (key === `local:${id}` || key === id) && visible(row);
    });
  if (rows.length !== 1) return null;
  const title = rows[0].querySelector('[data-thread-title]')?.textContent?.trim();
  return title && title.length <= 500 ? { id, title, row:rows[0] } : null;
}

function stillActive(selection) {
  const id = activeId();
  if (id) return id === selection.id;
  const row = selection.row;
  const key = row.getAttribute('data-app-action-sidebar-thread-id')?.toLowerCase();
  return row.isConnected && (key === `local:${selection.id}` || key === selection.id) &&
    (row.getAttribute('data-app-action-sidebar-thread-active') === 'true' || row.getAttribute('aria-current') === 'page');
}

async function openedAfter(action, selector, matches, selection) {
  const previous = new Set([...document.querySelectorAll(selector)].filter(visible));
  action();
  for (let attempt = 0; attempt < 24; attempt++) {
    if (!stillActive(selection)) break;
    const candidates = [...document.querySelectorAll(selector)].filter(element =>
      !previous.has(element) && visible(element) && matches(element));
    if (candidates.length === 1) return candidates[0];
    if (candidates.length > 1) break;
    await new Promise(resolve => setTimeout(resolve,65));
  }
  throw new Error('未能定位当前会话的原生重命名框');
}

export async function fillNativeTitle(selection, translation, insert) {
  const current = readThreadTitle();
  const title = translation.replace(/\s+/g,' ').trim();
  if (!current || current.id !== selection.id || current.title !== selection.title || !title || title.length > maxTitleLength)
    throw new Error('当前会话或译文不适用');
  const rect = current.row.getBoundingClientRect();
  const action = await openedAfter(() => current.row.dispatchEvent(new MouseEvent('contextmenu', {
    bubbles:true, cancelable:true, composed:true, button:2, clientX:rect.left + rect.width / 3, clientY:rect.top + rect.height / 2,
  })), '[role="menuitem"]', item => /^(?:重命名|rename)(?:\s*R)?$/i.test(item.textContent.trim()), current);
  const input = await openedAfter(() => action.click(), 'input[type="text"],input:not([type])', element =>
    element.value.trim() === current.title && /^(?:添加标题|add(?: a)? title)[.…]*$/i.test(element.placeholder), current);
  if (input.maxLength > 0 && title.length > input.maxLength) throw new Error('译文超出宿主标题长度');

  input.focus({preventScroll:true});
  input.select();
  await insert(title, () => document.activeElement === input && input.isConnected &&
    !!input.closest('[role="dialog"]') && stillActive(current) &&
    input.selectionStart === 0 && input.selectionEnd === input.value.length && input.value.trim() === current.title);
  if (input.value !== title) throw new Error('宿主未接收标题译文');
}
