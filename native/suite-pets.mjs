import actors from '../vendor/prism/dual-mascot-rig.js';

const canvasHeight = 84;
const groundInset = 3;
const minimumPerchWidth = 170;
const perchScale = rect => Math.min(1, rect.width / 390, Math.max(0.65, rect.top / canvasHeight));

const petStyle = `
:host { position:fixed; z-index:15; pointer-events:none; user-select:none; overflow:visible }
:host([hidden]) { display:none }
.stage { position:absolute; left:0; bottom:0; height:84px; overflow:visible; transform-origin:bottom left }
.ag-v2-mascot-actor { position:absolute; left:0; bottom:0; width:96px; height:84px; pointer-events:auto;
  touch-action:none; cursor:grab; transition:transform 220ms cubic-bezier(.22,1,.36,1) }
.ag-v2-mascot-actor::after { content:""; position:absolute; left:calc(50% - 22px); bottom:4px;
  width:44px; height:7px; background:radial-gradient(ellipse,#10152360,transparent 71%) }
.ag-v2-mascot-canvas { position:relative; z-index:1; width:96px; height:84px; display:block; image-rendering:pixelated }
/* Mini sprites leave 10px transparent below their feet; align them with the main 3px ground inset. */
.ag-v2-mini-pile { position:absolute; left:12px; bottom:-7px; height:32px; display:none; align-items:flex-end; z-index:20 }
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
  let rig, editor, composer, card, anchor, rail, activePerch, state, placement, frame = 0;
  let running = false, previousId = null, sleeping = true;
  let stageLeft, stageGround, stageScale;

  // The rig measures horizontal distance in unscaled stage pixels. Its perch
  // can move to a narrower rail or to the top of a floating chat.
  function setRimLight(light) {
    if (!rig || sleeping) return;
    if (!light) return rig.setRimLight(null);
    const strength = light.strength * Math.max(0, 1 - Math.abs(light.clientY - stageGround) / 220);
    rig.setRimLight({ active: strength > 0.015, strength, localX: (light.clientX - stageLeft) / stageScale,
      toneKey: light.toneKey, dark: light.dark });
  }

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
    setRimLight(null);
    if (!sleeping) rig?.park();
    sleeping = true;
    if (!perch.hidden) perch.hidden = true;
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
    let perchAnchor = anchor;
    let alignGround = Boolean(placement.petAnchor);
    let rect = cardRect;
    if (alignGround) {
      rect = anchor.getBoundingClientRect();
      const above = rail?.getBoundingClientRect();
      const stageTop = rect.top - (canvasHeight - groundInset) * perchScale(rect);
      if (above?.height > 0 && above.top < rect.top && above.bottom > stageTop &&
          above.left < rect.right && above.right > rect.left) {
        if (above.width >= minimumPerchWidth && above.top >= 38) {
          perchAnchor = rail;
          rect = above;
        } else {
          perchAnchor = card;
          rect = cardRect;
          alignGround = false;
        }
      }
    }
    if (placement.floating) {
      rect = { left: cardRect.left, right: cardRect.right, width: cardRect.width, height: cardRect.height,
        top: anchor.getBoundingClientRect().top };
    }
    if (rect.height <= 0 || rect.width < minimumPerchWidth || rect.top < 38 || rect.top >= innerHeight ||
        rect.right <= 0 || rect.left >= innerWidth) {
      park();
      return;
    }
    if (activePerch && activePerch !== perchAnchor) rig?.cancelPointerInteractions();
    activePerch = perchAnchor;
    const scale = perchScale(rect);
    const height = Math.round(canvasHeight * scale);
    const top = alignGround ? rect.top + groundInset * scale - height
      : rect.top - canvasHeight * scale + (placement.floating ? -2 : 2);
    stageLeft = Math.round(rect.left);
    stageGround = Math.round(top) + height - groundInset * scale;
    stageScale = scale;
    const quiet = state.reducedMotion || motion.matches;
    if (!perch.isConnected) document.body.append(perch);
    perch.hidden = false;
    perch.toggleAttribute('data-quiet', quiet);
    Object.assign(perch.style, { left: `${stageLeft}px`, top: `${Math.round(top)}px`,
      zIndex: placement.floating ? floatingLayer() : '',
      width: `${Math.round(rect.width)}px`, height: `${height}px` });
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
    setRimLight,
    update(nextState, nextPlacement) {
      state = nextState;
      placement = nextPlacement;
      const nextComposer = nextPlacement?.composer;
      const nextCard = nextPlacement?.layout;
      const nextAnchor = nextPlacement?.floating ?? nextPlacement?.petAnchor ?? nextCard;
      const nextRail = nextPlacement?.petRail;
      if (composer !== nextComposer || card !== nextCard || anchor !== nextAnchor || rail !== nextRail) {
        rig?.cancelPointerInteractions();
        resize.disconnect();
        composer = nextComposer;
        card = nextCard;
        anchor = nextAnchor;
        rail = nextRail;
        activePerch = null;
        if (card) resize.observe(card);
        if (anchor && anchor !== card) resize.observe(anchor);
        if (rail) resize.observe(rail);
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
