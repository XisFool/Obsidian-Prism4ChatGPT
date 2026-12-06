(() => {
  "use strict";

  const key = "__prismNativeVialV1";
  const previous = globalThis[key];
  if (previous && typeof previous.readActive === "function" &&
      typeof previous.render === "function" && typeof previous.dispose === "function") {
    return true;
  }

  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const svgNamespace = "http://www.w3.org/2000/svg";
  const state = { disposed: false, composer: null, layout: null, id: null, usage: null, root: null, liquid: null, label: null };
  let lastRenderAt = Date.now();
  let lastRenderTick = performance.now();

  function normalizeId(value) {
    return typeof value === "string" && uuidPattern.test(value) ? value.toLowerCase() : null;
  }

  function visible(element) {
    if (!element || !element.isConnected || element.getClientRects().length === 0) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || rect.right <= 0 || rect.bottom <= 0 ||
        rect.left >= innerWidth || rect.top >= innerHeight) return false;
    for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
      if (node.hidden || node.getAttribute("aria-hidden") === "true" || node.hasAttribute("inert")) return false;
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" ||
          style.visibility === "collapse" || Number(style.opacity) === 0) return false;
    }
    return true;
  }

  function currentFiber(start) {
    let fiber = null;
    for (const name of Object.getOwnPropertyNames(start)) {
      if (name.startsWith("__reactFiber$")) {
        if (fiber) return null;
        fiber = start[name];
      }
    }
    if (!fiber || typeof fiber !== "object") return null;

    function rootOf(node) {
      const seen = new Set();
      while (node && typeof node === "object" && !seen.has(node) && seen.size < 1000) {
        seen.add(node);
        if (node.return == null) return node;
        node = node.return;
      }
      return null;
    }

    const root = rootOf(fiber);
    const current = root && root.stateNode && root.stateNode.current;
    if (!root || !current) return null;
    if (root === current) return fiber;
    if (root.alternate !== current || !fiber.alternate) return null;
    return rootOf(fiber.alternate) === current ? fiber.alternate : null;
  }

  function conversationId(editor, composer) {
    let fiber = null;
    for (let node = editor; node && composer.contains(node); node = node.parentElement) {
      if (Object.getOwnPropertyNames(node).some(name => name.startsWith("__reactFiber$"))) {
        fiber = currentFiber(node);
        break;
      }
      if (node === composer) break;
    }
    if (!fiber) return null;

    const seen = new Set();
    let result = null;
    while (fiber && typeof fiber === "object" && !seen.has(fiber) && seen.size < 1000) {
      seen.add(fiber);
      const props = fiber.memoizedProps;
      if (props && typeof props === "object" &&
          Object.prototype.hasOwnProperty.call(props, "conversationId")) {
        const id = normalizeId(props.conversationId);
        if (!id || (result && result !== id)) return null;
        result = id;
      }
      fiber = fiber.return;
    }
    return fiber == null ? result : null;
  }

  function findContext() {
    const composers = Array.from(document.querySelectorAll("[data-composer-placement]")).filter(visible);
    if (composers.length !== 1) return null;
    const composer = composers[0];
    const editors = Array.from(composer.querySelectorAll(".ProseMirror")).filter(visible);
    if (editors.length !== 1 || !editors[0].isContentEditable) return null;
    const editor = editors[0];

    const candidates = [composer, ...composer.querySelectorAll('[class*="ComposerLayoutBody"]')];
    const layouts = candidates.filter(node =>
      Array.from(node.classList).some(name => name.startsWith("ComposerLayoutBody")) &&
      node.contains(editor) && node !== editor && !editor.contains(node) &&
      !node.isContentEditable && visible(node));
    if (layouts.length !== 1) return null;
    return { composer, layout: layouts[0], editor, id: conversationId(editor, composer) };
  }

  function makeSvgElement(name, attributes) {
    const node = document.createElementNS(svgNamespace, name);
    for (const [attribute, value] of Object.entries(attributes)) node.setAttribute(attribute, value);
    return node;
  }

  function createVial() {
    const root = document.createElement("div");
    root.setAttribute("data-prism-native-vial", "v1");
    root.setAttribute("role", "img");
    root.style.display = "flex";
    root.style.alignItems = "center";
    root.style.gap = "5px";
    root.style.boxSizing = "border-box";
    root.style.minWidth = "0";
    root.style.maxWidth = "100%";
    root.style.padding = "2px 6px 3px";
    root.style.fontSize = "12px";
    root.style.lineHeight = "18px";
    root.style.color = "inherit";
    root.style.pointerEvents = "none";
    root.style.userSelect = "none";

    const svg = makeSvgElement("svg", { viewBox: "0 0 14 24", width: "11", height: "19", "aria-hidden": "true", focusable: "false" });
    svg.style.flex = "none";
    const clipId = "prism-native-vial-" + Math.random().toString(36).slice(2);
    const defs = makeSvgElement("defs", {});
    const clip = makeSvgElement("clipPath", { id: clipId });
    clip.appendChild(makeSvgElement("path", { d: "M3 2 H11 V16.2 C11 18.4 9.4 20.5 7 21.7 C4.6 20.5 3 18.4 3 16.2 Z" }));
    defs.appendChild(clip);
    const liquid = makeSvgElement("rect", { x: "3", y: "22", width: "8", height: "20", fill: "#8b5cf6", "clip-path": "url(#" + clipId + ")" });
    const outline = makeSvgElement("path", { d: "M2.3 1.4 H11.7 V16.2 C11.7 19 9.7 21.5 7 22.6 C4.3 21.5 2.3 19 2.3 16.2 Z", fill: "none", stroke: "currentColor", "stroke-width": "1.35", "stroke-linejoin": "round" });
    svg.append(defs, liquid, outline);

    const label = document.createElement("span");
    label.style.minWidth = "0";
    label.style.overflow = "hidden";
    label.style.textOverflow = "ellipsis";
    label.style.whiteSpace = "nowrap";
    root.append(svg, label);
    state.root = root;
    state.liquid = liquid;
    state.label = label;
  }

  function paint() {
    if (!state.root) return;
    let text = state.id ? "上下文 —" : "上下文 未关联";
    let description = state.id ? "上下文用量未知" : "上下文未关联会话";
    let fraction = 0;
    if (state.usage) {
      const { used, limit } = state.usage;
      const percent = Math.round(used / limit * 100);
      text = `上下文 ${used} / ${limit} (${percent}%)`;
      description = `上下文用量 ${used} / ${limit}，${percent}%`;
      fraction = Math.min(1, used / limit);
    }
    const y = String(22 - fraction * 20);
    if (state.label.textContent !== text) state.label.textContent = text;
    if (state.root.getAttribute("aria-label") !== description) state.root.setAttribute("aria-label", description);
    if (state.liquid.getAttribute("y") !== y) state.liquid.setAttribute("y", y);
  }

  function removeVial() {
    if (state.root) state.root.remove();
    state.root = state.liquid = state.label = null;
  }

  function removeForeignVials() {
    for (const node of document.querySelectorAll('[data-prism-native-vial="v1"]')) {
      if (node !== state.root && node.parentElement && !node.parentElement.isContentEditable) node.remove();
    }
  }

  function synchronize() {
    if (state.disposed) return null;
    let context = null;
    try {
      removeForeignVials();
      context = findContext();
    } catch (_) {
      context = null;
    }
    if (!context) {
      removeVial();
      state.composer = state.layout = state.id = state.usage = null;
      return null;
    }

    if (state.composer !== context.composer || state.layout !== context.layout || state.id !== context.id) {
      state.usage = null;
    }
    state.composer = context.composer;
    state.layout = context.layout;
    state.id = context.id;

    if (!state.root) createVial();
    if (state.root.parentNode !== context.layout) context.layout.appendChild(state.root);
    paint();
    return context;
  }

  function readActive() {
    const context = synchronize();
    return context ? context.id : null;
  }

  function readPlacement() {
    const context = synchronize();
    return context && { composer: context.composer, layout: context.layout, editor: context.editor,
      activeId: context.id, vial: state.root, usage: state.usage };
  }

  function parseUsage(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const keys = Reflect.ownKeys(value);
    if (keys.length !== 2 || !keys.includes("used") || !keys.includes("limit")) return null;
    const used = Object.getOwnPropertyDescriptor(value, "used");
    const limit = Object.getOwnPropertyDescriptor(value, "limit");
    if (!used || !limit || !Object.prototype.hasOwnProperty.call(used, "value") ||
        !Object.prototype.hasOwnProperty.call(limit, "value") ||
        !Number.isSafeInteger(used.value) || used.value < 0 ||
        !Number.isSafeInteger(limit.value) || limit.value <= 0) return null;
    return { used: used.value, limit: limit.value };
  }

  function render(expectedId, value) {
    if (state.disposed) return false;
    lastRenderAt = Date.now();
    lastRenderTick = performance.now();
    const context = synchronize();
    if (expectedId === null && value === null) {
      state.usage = null;
      paint();
      return true;
    }
    const id = normalizeId(expectedId);
    let usage = null;
    try {
      if (value !== null) usage = parseUsage(value);
    } catch (_) {
      usage = null;
    }
    if (!context || !id || context.id !== id || (value !== null && !usage)) {
      state.usage = null;
      paint();
      return false;
    }
    state.usage = usage;
    paint();
    return true;
  }

  let scheduled = false;
  const observer = new MutationObserver(records => {
    if (state.root && records.every(record => record.target === state.root || state.root.contains(record.target))) return;
    if (!scheduled) {
      scheduled = true;
      queueMicrotask(() => {
        scheduled = false;
        synchronize();
      });
    }
  });
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class", "style", "hidden", "aria-hidden", "inert", "contenteditable"]
  });
  // React can change its in-memory conversation ID without changing the DOM.
  // If the owner disappears without disposing, remove the injected UI as well.
  const timer = setInterval(() => {
    if (Date.now() - lastRenderAt >= 6000 || performance.now() - lastRenderTick >= 6000) dispose();
    else synchronize();
  }, 500);

  function dispose() {
    if (state.disposed) return;
    state.disposed = true;
    observer.disconnect();
    clearInterval(timer);
    removeVial();
    state.composer = state.layout = state.id = state.usage = null;
    if (globalThis[key] === api) delete globalThis[key];
  }

  const api = Object.freeze({ readActive, readPlacement, render, dispose });
  globalThis[key] = api;
  synchronize();
  return true;
})()
