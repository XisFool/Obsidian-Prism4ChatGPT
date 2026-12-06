import actors from '../../vendor/prism/dual-mascot-rig.js';
import { canvasShape } from './canvas-shape.mjs';

const seat = document.querySelector('#seat');
const stage = document.querySelector('#rig');
const systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const tilesByCanvas = new WeakMap();
let rig;
let frame;
let shapeFrame = 0;
let lastShape = '';

function scheduleShape() {
  if (frame && !shapeFrame) shapeFrame = requestAnimationFrame(publishShape);
}

function publishShape() {
  shapeFrame = 0;
  if (!frame) return;
  const rectangles = canvasShape(stage, seat, tilesByCanvas);
  const key = JSON.stringify(rectangles);
  if (key !== lastShape) {
    lastShape = key;
    window.prismOverlay.setShape(frame.revision, rectangles);
  }
  if (stage.getAnimations({ subtree: true }).some(animation => animation.pending || animation.playState === 'running')) {
    scheduleShape();
  }
}

function render() {
  if (!frame) {
    cancelAnimationFrame(shapeFrame);
    shapeFrame = 0;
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
    rig = actors.mountDualMascotStage(stage, {
      mascot: roster,
      reducedMotion: quiet,
      hostFocusManaged: true,
      preservePositionsOnReduce: true,
      onCanvasPaint(canvas) {
        tilesByCanvas.delete(canvas);
        scheduleShape();
      },
    });
  } else {
    rig.setState({ mascot: roster, reducedMotion: quiet });
    rig.resume();
  }
  scheduleShape();
}

const geometry = new MutationObserver(scheduleShape);
geometry.observe(stage, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'width', 'height'] });
window.prismOverlay.onRender(next => {
  if (next) rig?.cancelPointerInteractions();
  frame = next;
  lastShape = '';
  render();
});
systemMotion.addEventListener('change', () => {
  rig?.cancelPointerInteractions();
  render();
});
window.addEventListener('pagehide', () => {
  geometry.disconnect();
  cancelAnimationFrame(shapeFrame);
  rig?.dispose();
}, { once: true });
