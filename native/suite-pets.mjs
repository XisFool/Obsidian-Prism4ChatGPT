import actors from '../vendor/prism/dual-mascot-rig.js';

const petStyle = `
:host { position:fixed; z-index:15; pointer-events:none; user-select:none; overflow:visible }
:host([hidden]) { display:none }
.stage { position:absolute; left:0; bottom:0; height:84px; overflow:visible; transform-origin:bottom left }
.ag-v2-mascot-actor { position:absolute; left:0; bottom:0; width:96px; height:84px; pointer-events:auto;
  touch-action:none; cursor:grab; transition:transform 220ms cubic-bezier(.22,1,.36,1) }
.ag-v2-mascot-actor::after { content:""; position:absolute; left:calc(50% - 22px); bottom:4px;
  width:44px; height:7px; background:radial-gradient(ellipse,#10152360,transparent 71%) }
.ag-v2-mascot-canvas { position:relative; z-index:1; width:96px; height:84px; display:block; image-rendering:pixelated }
.ag-v2-mini-pile { position:absolute; left:12px; bottom:1px; height:32px; display:none; align-items:flex-end; z-index:20 }
.ag-v2-mini-crab-canvas { position:absolute; left:0; bottom:0; width:40px; height:32px;
  image-rendering:pixelated; transition:transform 160ms ease-out }
:host([data-quiet]) *, .stage [data-direct="1"] { transition:none }
`;

export function createPets() {
  const perch = document.createElement('div');
  perch.dataset.prismNativePets = 'v1';
  perch.setAttribute('aria-label', 'Prism 桌宠');
  perch.hidden = true;
  const shadow = perch.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = petStyle;
  const stage = document.createElement('div');
  stage.className = 'stage';
  shadow.append(style, stage);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const listener = { signal: events.signal };
  let rig, editor, composer, card, anchor, state, placement, frame = 0;
  let running = false, previousId = null, sleeping = true;

  function type(event) {
    if (event.isTrusted && !event.isComposing) rig?.onUserType(event.data || ' ');
  }

  function setEditor(next) {
    if (next === editor) return;
    editor?.removeEventListener('input', type);
    editor = next;
    editor?.addEventListener('input', type);
  }

  function park() {
    if (!sleeping) rig?.park();
    sleeping = true;
    perch.hidden = true;
  }

  function floatingLayer() {
    let level = 15;
    for (let node = anchor; node && node !== document.body; node = node.parentElement) {
      const zIndex = Number(getComputedStyle(node).zIndex);
      if (Number.isInteger(zIndex)) level = Math.max(15, zIndex + 1);
    }
    return String(level);
  }

  function draw() {
    frame = 0;
    if (!state?.enabled || state.roster === 'off' || !composer?.isConnected || !card?.isConnected || document.hidden) {
      park();
      return;
    }
    const cardRect = card.getBoundingClientRect();
    const top = placement.floating ? anchor.getBoundingClientRect().top : cardRect.top;
    const rect = { left: cardRect.left, right: cardRect.right, width: cardRect.width, height: cardRect.height, top };
    if (rect.height <= 0 || rect.width < 170 || rect.top < 38 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth) {
      park();
      return;
    }
    const scale = Math.min(1, rect.width / 390, Math.max(0.65, rect.top / 84));
    const quiet = state.reducedMotion || motion.matches;
    if (!perch.isConnected) document.body.append(perch);
    perch.hidden = false;
    perch.toggleAttribute('data-quiet', quiet);
    const overlap = placement.floating ? -2 : 2;
    Object.assign(perch.style, { left: `${Math.round(rect.left)}px`, top: `${Math.round(rect.top - 84 * scale + overlap)}px`,
      zIndex: placement.floating ? floatingLayer() : '',
      width: `${Math.round(rect.width)}px`, height: `${Math.round(84 * scale)}px` });
    stage.style.width = `${rect.width / scale}px`;
    stage.style.transform = `scale(${scale})`;

    const stopping = !!composer.querySelector('button[data-testid="stop-button"],button[aria-label="Stop generating"],button[aria-label="停止生成"]');
    const menuOpen = !!composer.querySelector('button[aria-expanded="true"]');
    const options = { mascot: state.roster, reducedMotion: quiet, camp: 'gpt', streaming: stopping,
      yieldMode: menuOpen ? 'peek' : 'none' };
    if (!rig) rig = actors.mountDualMascotStage(stage, { ...options, preservePositionsOnReduce: true });
    else {
      rig.setState(options);
      if (sleeping) rig.resume();
      if (previousId === placement.activeId && running !== stopping) rig.notify(stopping ? 'send' : 'streamDone');
    }
    previousId = placement.activeId;
    running = stopping;
    sleeping = false;
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  const resize = new ResizeObserver(schedule);
  window.addEventListener('resize', schedule, listener);
  window.addEventListener('scroll', schedule, { ...listener, capture:true, passive:true });
  document.addEventListener('visibilitychange', () => document.hidden ? park() : schedule(), listener);
  motion.addEventListener('change', schedule, listener);

  return {
    update(nextState, nextPlacement) {
      state = nextState;
      placement = nextPlacement;
      const nextComposer = nextPlacement?.composer;
      const nextCard = nextPlacement?.layout;
      const nextAnchor = nextPlacement?.floating ?? nextCard;
      if (composer !== nextComposer || card !== nextCard || anchor !== nextAnchor) {
        rig?.cancelPointerInteractions();
        resize.disconnect();
        composer = nextComposer;
        card = nextCard;
        anchor = nextAnchor;
        if (card) resize.observe(card);
        if (anchor && anchor !== card) resize.observe(anchor);
      }
      setEditor(nextPlacement?.editor);
      if (!card || !state.enabled || state.roster === 'off') park();
      else schedule();
    },
    dispose() {
      events.abort();
      resize.disconnect();
      cancelAnimationFrame(frame);
      setEditor(null);
      rig?.dispose();
      perch.remove();
    },
  };
}
