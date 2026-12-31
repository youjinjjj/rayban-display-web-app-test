import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../math.js';
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

test('gaze: upright device, including across the beta=90 singularity', () => {
  const ref = m.eulerMatrix(40, 90, 0);
  let g = m.gazeOffset(ref, m.eulerMatrix(20, 90, 0)); // alpha is counter-clockwise: right turn
  near(g.yaw, 20); near(g.pitch, 0);
  g = m.gazeOffset(ref, m.eulerMatrix(40, 105, 0));
  near(g.pitch, 15); near(g.yaw, 0);
});
test('wrist order, twist and wrap', () => {
  const h = Math.PI / 12; // 30 degree roll about +Y
  const wxyz = [Math.cos(h), 0, Math.sin(h), 0];
  near(m.twistDeg(m.toW3C(wxyz, 'wxyz')), 30);
  near(m.twistDeg(m.toW3C([0, Math.sin(h), 0, Math.cos(h)], 'xyzw')), 30);
  assert.equal(m.toW3C(null, 'wxyz'), null);
  near(m.wrapDeg(358), -2); near(m.wrapDeg(-190), 170);
});
test('distance and local offset agree', () => {
  const a = { latitude: 37, longitude: 127 }, b = { latitude: 37.0001, longitude: 127.0001 };
  const [e, n] = m.eastNorth(a, b);
  near(Math.hypot(e, n), m.metres(a, b), 0.05);
  near(n, 11.12, 0.02);
});
test('hue share wraps around red and ignores grey', () => {
  const px = [220, 20, 40, 255, 220, 40, 20, 255, 128, 128, 128, 255, 20, 40, 220, 255];
  near(m.hueShare(px, 0, 18), 0.5); near(m.hueShare(px, 220, 30), 0.25);
});
test('text similarity', () => {
  assert.equal(m.similarity('Hello, Ray!', 'hello ray'), 1);
  assert.equal(m.similarity('', 'x'), 0);
  assert.ok(m.similarity('helo ray', 'hello ray') > 0.8);
});
