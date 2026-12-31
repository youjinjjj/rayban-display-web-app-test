// Pure helpers, covered by test/math.test.js.
const D = Math.PI / 180;
export const finite = (...v) => v.every((n) => typeof n === 'number' && Number.isFinite(n));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** W3C DeviceOrientation (Z-X'-Y'') to a row-major device-to-earth matrix. */
export function eulerMatrix(alpha, beta, gamma) {
  const [cz, sz] = [Math.cos(alpha * D), Math.sin(alpha * D)];
  const [cx, sx] = [Math.cos(beta * D), Math.sin(beta * D)];
  const [cy, sy] = [Math.cos(gamma * D), Math.sin(gamma * D)];
  return [
    cz * cy - sz * sx * sy, -cx * sz, cy * sz * sx + cz * sy,
    cy * sz + cz * sx * sy, cz * cx, sz * sy - cz * cy * sx,
    -cx * sy, sx, cx * cy,
  ];
}

/** Gaze offset from a reference pose, in degrees. Right and up are positive. */
export function gazeOffset(ref, now) {
  const f = [-now[2], -now[5], -now[8]]; // device -Z, in the earth frame
  const x = ref[0] * f[0] + ref[3] * f[1] + ref[6] * f[2];
  const y = ref[1] * f[0] + ref[4] * f[1] + ref[7] * f[2];
  const z = ref[2] * f[0] + ref[5] * f[1] + ref[8] * f[2];
  return { yaw: Math.atan2(x, -z) / D, pitch: Math.asin(clamp(y, -1, 1)) / D };
}

/** Wrist readings arrive w-first unless the runtime says otherwise. */
export function toW3C(q, order) {
  if (!q || q.length < 4) return null;
  return order === 'xyzw' ? [q[0], q[1], q[2], q[3]] : [q[1], q[2], q[3], q[0]];
}
export const twistDeg = (q) => (2 * Math.atan2(q[1], q[3])) / D; // about the forearm (+Y)
export const wrapDeg = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

export function metres(a, b) {
  const dLat = (b.latitude - a.latitude) * D;
  const dLon = (b.longitude - a.longitude) * D;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(a.latitude * D) * Math.cos(b.latitude * D) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}
/** Local east/north offset in metres. */
export function eastNorth(a, b) {
  return [
    (b.longitude - a.longitude) * D * 6371000 * Math.cos(a.latitude * D),
    (b.latitude - a.latitude) * D * 6371000,
  ];
}

export function hsv(r, g, b) {
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return [(h * 60 + 360) % 360, max ? d / max : 0, max / 255];
}
/** Share of RGBA pixels that are clearly the wanted hue. */
export function hueShare(data, hue, width) {
  let hit = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [h, s, v] = hsv(data[i], data[i + 1], data[i + 2]);
    if (s > 0.38 && v > 0.2 && Math.abs(wrapDeg(h - hue)) <= width) hit++;
  }
  return hit / (data.length / 4);
}

const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** 0..1 text similarity, ignoring case, spaces and punctuation. */
export function similarity(a, b) {
  a = plain(a); b = plain(b);
  if (!a || !b) return 0;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    }
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}
