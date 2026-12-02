const WINDOW = { width: 416, height: 132 };

function subtract(lanes, left, right) {
  return lanes.flatMap(([start, end]) => {
    if (right <= start || left >= end) return [[start, end]];
    const result = [];
    if (left > start) result.push([start, left]);
    if (right < end) result.push([right, end]);
    return result;
  });
}

function placeStage(frame) {
  if (!frame || !frame.card || !frame.client || !Array.isArray(frame.obstacles) ||
      !Number.isFinite(frame.dpi) || frame.dpi < 96 || frame.dpi > 480) return null;

  const { card, client } = frame;
  const px = dip => Math.round(dip * frame.dpi / 96);
  const left = Math.max(card.left, client.left);
  const right = Math.min(card.right, client.right);
  const top = Math.max(client.top, card.top - px(124));
  if (card.top > client.bottom || right - left < px(126) || card.top - top < px(20)) return null;

  const centered = (left + right) / 2;
  let best = null;
  let bestScore = -Infinity;
  for (const dipHeight of [124, 102, 82, 64, 50, 40, 32, 24, 20]) {
    const y = card.top - px(dipHeight);
    if (y < top) continue;
    let spans = [[left, right]];
    for (const obstacle of frame.obstacles) {
      if (obstacle.top - px(3) < card.top && obstacle.bottom + px(3) > y) {
        spans = subtract(spans, obstacle.left - px(5), obstacle.right + px(5));
      }
    }
    for (const [start, end] of spans) {
      const width = Math.min(px(WINDOW.width - 12), end - start);
      if (width < px(126)) continue;
      const x = Math.round(Math.max(start, Math.min(end - width, centered - width / 2)));
      const scale = Math.min(width / px(WINDOW.width - 12), dipHeight / 124);
      const score = scale * 500 + dipHeight - Math.abs(centered - (x + width / 2)) / px(12);
      if (score > bestScore) {
        bestScore = score;
        best = { x, y, width, height: card.top - y, bottom: card.top, compact: dipHeight < 82 || width < px(270) };
      }
    }
  }
  return best;
}

module.exports = { placeStage, WINDOW };
