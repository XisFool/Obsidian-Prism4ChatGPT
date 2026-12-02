import actors from '../../vendor/prism/dual-mascot-rig.js';

const seat = document.querySelector('#seat');
const stage = document.querySelector('#rig');
const systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let rig;
let frame;

function render() {
  if (!frame) {
    rig?.park();
    seat.hidden = true;
    return;
  }
  const { x, bottom, width, height, roster, reducedMotion, theme } = frame;
  // A short strip can fit the idle sprites, while jumps and water need the full height.
  const staticStrip = height < 40;
  const scale = Math.min(1, width / 388, height / (staticStrip ? 44 : 124));
  const quiet = staticStrip || systemMotion.matches || reducedMotion;
  seat.hidden = false;
  seat.dataset.theme = theme;
  seat.toggleAttribute('data-quiet', quiet);
  Object.assign(seat.style, { left: `${x}px`, top: `${bottom - height}px`, width: `${width}px`, height: `${height}px` });
  stage.style.width = `${width / scale}px`;
  stage.style.transform = `scale(${scale})`;
  if (!rig) {
    rig = actors.mountDualMascotStage(stage, { mascot: roster, reducedMotion: quiet, hostFocusManaged: true });
  } else {
    rig.setState({ mascot: roster, reducedMotion: quiet });
    rig.resume();
  }
}

window.prismOverlay.onRender(next => { frame = next; render(); });
systemMotion.addEventListener('change', render);
window.addEventListener('pagehide', () => rig?.dispose(), { once: true });
