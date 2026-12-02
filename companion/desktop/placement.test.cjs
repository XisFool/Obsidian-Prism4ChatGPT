const assert = require('node:assert/strict');
const { test } = require('node:test');
const { placeStage } = require('./placement.cjs');

test('the stage keeps its floor against the physical card across scale factors and negative origins', () => {
  for (const dpi of [96, 120, 144, 192]) {
    const card = { left: -1735, top: 780, right: -658, bottom: 930 };
    const client = { left: -1770, top: 190, right: -545, bottom: 1040 };
    const seat = placeStage({ dpi, card, client, obstacles: [] });
    assert.equal(seat.y + seat.height, card.top);
    assert.ok(seat.x >= card.left && seat.x + seat.width <= card.right);
  }
});

test('a notice above the card leaves a safe lower strip, and a fully occupied strip hides the stage', () => {
  const card = { left: 400, top: 550, right: 720, bottom: 710 };
  const client = { left: 350, top: 200, right: 900, bottom: 800 };
  const banner = { left: 415, top: 365, right: 705, bottom: 438 };
  const seat = placeStage({ dpi: 192, card, client, obstacles: [banner] });
  assert.ok(seat.y >= banner.bottom + 6);
  assert.equal(seat.y + seat.height, card.top);
  assert.equal(placeStage({ dpi: 192, card, client, obstacles: [{ ...banner, bottom: 550 }] }), null);
});
