function readTiles(canvas) {
  const { width, height } = canvas;
  const tile = Math.max(1, Math.round(4 * width / canvas.offsetWidth));
  const columns = Math.ceil(width / tile);
  const rows = Math.ceil(height / tile);
  const occupied = new Uint8Array(columns * rows);
  const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / tile) * columns;
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3]) occupied[row + Math.floor(x / tile)] = 1;
    }
  }

  const rectangles = [];
  let previousRow = new Map();
  for (let y = 0; y < rows; y++) {
    const row = new Map();
    let x = 0;
    while (x < columns) {
      if (!occupied[y * columns + x]) { x++; continue; }
      const start = x;
      while (x < columns && occupied[y * columns + x]) x++;
      const key = `${start},${x}`;
      const bottom = Math.min(height, (y + 1) * tile) / height;
      const previous = previousRow.get(key);
      const rect = previous || {
        left: start * tile / width,
        top: y * tile / height,
        right: Math.min(width, x * tile) / width,
        bottom,
      };
      rect.bottom = bottom;
      row.set(key, rect);
      if (!previous) rectangles.push(rect);
    }
    previousRow = row;
  }
  return rectangles;
}

function rotateBounds(matrix, x, y, width, height) {
  const left = matrix.a * x + matrix.c * y;
  const top = matrix.b * x + matrix.d * y;
  const dx = matrix.a * width;
  const dy = matrix.b * width;
  const vx = matrix.c * height;
  const vy = matrix.d * height;
  return {
    left: left + Math.min(0, dx) + Math.min(0, vx),
    top: top + Math.min(0, dy) + Math.min(0, vy),
    right: left + Math.max(0, dx) + Math.max(0, vx),
    bottom: top + Math.max(0, dy) + Math.max(0, vy),
  };
}

export function canvasShape(stage, seat, tilesByCanvas) {
  const clip = seat.getBoundingClientRect();
  const rectangles = [];
  function add(left, top, right, bottom) {
    const x = Math.max(0, Math.ceil(clip.left), Math.floor(left));
    const y = Math.max(0, Math.ceil(clip.top), Math.floor(top));
    const width = Math.min(window.innerWidth, Math.floor(clip.right), Math.ceil(right)) - x;
    const height = Math.min(window.innerHeight, Math.floor(clip.bottom), Math.ceil(bottom)) - y;
    if (width > 0 && height > 0) rectangles.push({ x, y, width, height });
  }

  for (const canvas of stage.querySelectorAll('canvas')) {
    const width = canvas.offsetWidth;
    const height = canvas.offsetHeight;
    if (!canvas.width || !canvas.height || !width || !height) continue;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) continue;
    let tiles = tilesByCanvas.get(canvas);
    if (!tiles) {
      tiles = readTiles(canvas);
      tilesByCanvas.set(canvas, tiles);
    }
    if (!tiles.length) continue;

    const transform = getComputedStyle(canvas).transform;
    const matrix = new DOMMatrixReadOnly(transform === 'none' ? undefined : transform);
    // The DOM bounds supply translation and the outer stage scale, including when the canvas tilts.
    const full = rotateBounds(matrix, 0, 0, width, height);
    const sx = bounds.width / (full.right - full.left);
    const sy = bounds.height / (full.bottom - full.top);
    for (const tile of tiles) {
      const local = rotateBounds(matrix, tile.left * width, tile.top * height,
        (tile.right - tile.left) * width, (tile.bottom - tile.top) * height);
      add(bounds.left + (local.left - full.left) * sx, bounds.top + (local.top - full.top) * sy,
        bounds.left + (local.right - full.left) * sx, bounds.top + (local.bottom - full.top) * sy);
    }

    if (canvas.classList.contains('ag-v2-mascot-canvas')) {
      const actor = canvas.parentElement.getBoundingClientRect();
      const center = actor.left + actor.width / 2;
      const shadowHalfWidth = 22 * actor.width / width;
      const scale = actor.height / height;
      add(center - shadowHalfWidth, actor.bottom - 11 * scale, center + shadowHalfWidth, actor.bottom - 4 * scale);
    }
  }
  return rectangles;
}
