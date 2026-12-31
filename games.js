// Eight mini games. Each one marks its capability as passed only on a real
// signal from that capability, never because the fallback controls were used.
import {
  clamp, eastNorth, eulerMatrix, finite, gazeOffset, hueShare, metres,
  similarity, toW3C, twistDeg, wrapDeg,
} from './math.js';

const C = { ink: '#fff', dim: '#b9c0c8', accent: '#ffc247', ok: '#6df29a', bad: '#ff8a7a', line: '#46505b' };
const TAU = Math.PI * 2;
const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const rand = (a, b) => a + Math.random() * (b - a);
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((p) => p[1]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function text(g, s, x, y, size = 24, color = C.ink, align = 'center') {
  g.font = `600 ${size}px system-ui,"Noto Sans KR","Malgun Gothic",sans-serif`;
  g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color;
  g.fillText(s, x, y);
}
function circle(g, x, y, r, color, width = 0) {
  g.beginPath(); g.arc(x, y, r, 0, TAU);
  if (width) { g.strokeStyle = color; g.lineWidth = width; g.stroke(); } else { g.fillStyle = color; g.fill(); }
}
function line(g, pts, color, width = 4) {
  if (pts.length < 2) return;
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = color; g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; g.stroke();
}
function progress(g, x, y, r, p) {
  g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(p, 0, 1));
  g.strokeStyle = C.ok; g.lineWidth = 8; g.stroke();
}
function arrow(g, x, y, angle, size, color) {
  g.save(); g.translate(x, y); g.rotate(angle);
  line(g, [[-size, 0], [size, 0]], color, size / 4);
  line(g, [[size * 0.35, -size * 0.6], [size, 0], [size * 0.35, size * 0.6]], color, size / 4);
  g.restore();
}
function clear(g) { g.fillStyle = '#000'; g.fillRect(0, 0, 600, 600); }
function hud(g, left, right, bottom, color = C.dim) {
  text(g, left, 30, 36, 28, C.ink, 'left');
  text(g, right, 570, 36, 28, C.ink, 'right');
  if (bottom) text(g, bottom, 300, 566, 22, color);
}

// ---------- Head motion ----------
async function headGame(ctx) {
  const owner = [window.DeviceOrientationEvent, window.DeviceMotionEvent]
    .find((o) => typeof o?.requestPermission === 'function');
  let problem = null;
  if (!window.DeviceOrientationEvent) { problem = '센서 없음'; ctx.mark('motion', 'fail', 'API 없음'); }
  else if (owner) {
    try {
      if (await owner.requestPermission() !== 'granted') {
        problem = '권한 거부됨';
        ctx.mark('motion', 'denied'); ctx.mark('accel', 'denied');
      }
    } catch (e) { problem = '센서 오류'; ctx.mark('motion', 'fail', e.name); }
  }
  if (!ctx.alive) return;

  let ref = null, pose = null, lastAt = 0, passed = false, accelSeen = false;
  const began = performance.now();
  const onOrientation = (e) => {
    if (!finite(e.alpha, e.beta, e.gamma)) return;
    pose = eulerMatrix(e.alpha, e.beta, e.gamma);
    ref ??= pose;
    lastAt = performance.now();
    const o = gazeOffset(ref, pose);
    if (!passed && Math.hypot(o.yaw, o.pitch) > 4) {
      passed = true;
      ctx.mark('motion', 'pass', e.absolute ? '절대 방위' : '상대 방위');
    }
  };
  const onMotion = (e) => {
    const a = e.accelerationIncludingGravity;
    if (accelSeen || !a || !finite(a.x, a.y, a.z)) return;
    accelSeen = true;
    ctx.mark('accel', 'pass', `${Math.hypot(a.x, a.y, a.z).toFixed(1)} m/s²`);
  };
  if (!problem) {
    addEventListener('deviceorientation', onOrientation);
    addEventListener('devicemotion', onMotion);
    ctx.cleanup(() => {
      removeEventListener('deviceorientation', onOrientation);
      removeEventListener('devicemotion', onMotion);
    });
  }

  const { g } = ctx.canvas('머리를 돌려 표적을 가운데에 맞추는 게임');
  const PX = 30; // about 600 px over a 20 degree view, so targets seem fixed in the world
  const manual = { yaw: 0, pitch: 0 };
  let caught = 0, dwell = 0, left = 40, usedKeys = false;
  const spawn = (from) => {
    let t;
    do t = { yaw: rand(-22, 22), pitch: rand(-11, 11) };
    while (from && Math.hypot(t.yaw - from.yaw, t.pitch - from.pitch) < 9);
    return t;
  };
  let target = spawn({ yaw: 0, pitch: 0 });
  ctx.onKey((key) => {
    if (key === 'Enter') { ref = pose; manual.yaw = manual.pitch = 0; return true; }
    if (!ARROWS[key]) return false;
    usedKeys = true;
    manual.yaw += ARROWS[key][0] * 2; manual.pitch -= ARROWS[key][1] * 2;
    return true;
  });
  ctx.loop((dt, now) => {
    left -= dt;
    const live = now - lastAt < 1000 && pose;
    const aim = live ? gazeOffset(ref, pose) : { yaw: 0, pitch: 0 };
    aim.yaw += manual.yaw; aim.pitch += manual.pitch;
    const dx = (target.yaw - aim.yaw) * PX, dy = -(target.pitch - aim.pitch) * PX;
    const off = Math.hypot(dx, dy);
    dwell = off < 48 ? dwell + dt : Math.max(0, dwell - dt * 2);
    if (dwell > 0.5) { caught++; dwell = 0; target = spawn(target); }

    clear(g);
    if (Math.abs(dx) < 270 && Math.abs(dy) < 230) {
      circle(g, 300 + dx, 300 + dy, 34, C.accent, 7);
      circle(g, 300 + dx, 300 + dy, 10, C.accent);
    } else {
      const a = Math.atan2(dy, dx);
      arrow(g, 300 + Math.cos(a) * 195, 300 + Math.sin(a) * 195, a, 28, C.accent);
    }
    circle(g, 300, 300, 50, C.ink, 4);
    progress(g, 300, 300, 50, dwell / 0.5);
    const waiting = !problem && now - began < 1500;
    hud(g, `${caught}/8`, `${Math.ceil(left)}초`,
      live ? '고개를 돌려 조준 · Enter로 중심 맞춤' : waiting ? '센서 기다리는 중' : `${problem ?? '센서 신호 없음'} · 방향키로 조준`,
      live || waiting ? C.dim : C.bad);
    if (left > 0 && caught < 8) return;
    if (!problem && !passed) ctx.mark('motion', 'fail', pose ? '값이 변하지 않음' : '신호 없음');
    if (!problem && !accelSeen) ctx.mark('accel', 'fail', '신호 없음');
    ctx.finish({ stars: caught >= 8 ? 3 : caught >= 5 ? 2 : caught >= 2 ? 1 : 0, text: `표적 ${caught}개 포착`, input: usedKeys ? '방향키도 함께 사용했습니다.' : '' });
  });
}

// ---------- Microphone ----------
async function micGame(ctx) {
  const audio = new AudioContext(); // created inside the click, so it may run
  ctx.cleanup(() => audio.close());
  const stream = await ctx.capture('mic', { audio: true });
  if (!ctx.alive) return;
  if (!stream) return ctx.fail(ctx.problem ?? '화면이 가려져 마이크를 껐습니다.');
  await Promise.race([audio.resume(), sleep(1500)]);
  if (!ctx.alive) return;
  const analyser = audio.createAnalyser();
  analyser.fftSize = 1024;
  const buf = new Float32Array(analyser.fftSize);
  const source = audio.createMediaStreamSource(stream);
  source.connect(analyser);

  const { g } = ctx.canvas('목소리 크기로 로켓을 띄우는 게임');
  let y = 300, vy = 0, clock = 0, floor = 0, samples = 0, peak = -100, level = 0;
  let passedGates = 0, hits = 0, flash = 0, heard = false;
  const gates = Array.from({ length: 10 }, (_, i) => ({ x: 760 + i * 260, y: rand(190, 410), done: false }));
  ctx.onKey((key) => key === 'Enter' || Boolean(ARROWS[key]));
  ctx.loop((dt) => {
    clock += dt;
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    const db = clamp(10 * Math.log10(sum / buf.length + 1e-10), -80, 0);
    peak = Math.max(peak, db);
    const ready = clock >= 1.2;
    if (!ready) floor = (floor * samples + db) / ++samples;
    // Noise suppression can make silence read as -80 dB; without a floor every whisper would be full thrust.
    const raw = ready ? clamp((db - Math.max(floor, -60) - 6) / 22, 0, 1) : 0;
    level += (raw - level) * Math.min(1, dt * 12);
    if (!heard && raw > 0.35) { heard = true; ctx.mark('mic', 'pass', '소리 감지됨'); }

    if (ready) {
      // Loudness sets the speed, not the acceleration: stays controllable with a slow reaction.
      vy += (150 - level * 420 - vy) * Math.min(1, dt * 8);
      y += vy * dt;
      if (y < 90 || y > 510) { y = clamp(y, 90, 510); vy = 0; }
    }
    clear(g);
    flash = Math.max(0, flash - dt);
    for (const gate of gates) {
      if (ready) gate.x -= 165 * dt;
      if (!gate.done && gate.x < 130) {
        gate.done = true;
        if (Math.abs(y - gate.y) < 95) passedGates++;
        else { hits++; flash = 0.35; }
      }
      if (gate.x < -30 || gate.x > 640) continue;
      const color = gate.done ? C.line : C.accent;
      line(g, [[gate.x, 75], [gate.x, gate.y - 105]], color, 12);
      line(g, [[gate.x, gate.y + 105], [gate.x, 525]], color, 12);
    }
    line(g, [[112, y - 18], [150, y], [112, y + 18], [120, y], [112, y - 18]], flash ? C.bad : C.ink, 6);
    if (level > 0.05) line(g, [[104, y], [104 - level * 55, y]], C.accent, 8);
    line(g, [[30, 510], [30, 90]], C.line, 12);
    line(g, [[30, 510], [30, 510 - level * 420]], C.ok, 12);
    hud(g, `관문 ${passedGates}/10`, hits ? `충돌 ${hits}` : '',
      ready ? '소리를 내면 올라가고 멈추면 내려갑니다' : '잠깐 조용히: 주변 소음 측정 중');
    text(g, '● 마이크 켜짐', 300, 36, 22, C.bad);
    if (!gates.every((gate) => gate.done)) return;
    if (!heard) ctx.mark('mic', 'fail', `소리 약함 (최대 ${peak.toFixed(0)} dB, ${audio.state})`);
    ctx.finish({
      stars: passedGates >= 9 ? 3 : passedGates >= 6 ? 2 : passedGates >= 3 ? 1 : 0,
      text: `관문 ${passedGates}개 통과`,
    });
  });
}

// ---------- Camera ----------
const HUES = [
  { name: '빨간색', hue: 0, width: 16, css: '#ff4d4d' },
  { name: '노란색', hue: 50, width: 14, css: '#ffd84d' },
  { name: '초록색', hue: 125, width: 42, css: '#4dde6a' },
  { name: '파란색', hue: 215, width: 28, css: '#5aa2ff' },
];
async function cameraGame(ctx) {
  const stream = await ctx.capture('camera', { video: { width: { ideal: 480 }, height: { ideal: 640 } } });
  if (!ctx.alive) return;
  if (!stream) return ctx.fail(ctx.problem ?? '화면이 가려져 카메라를 껐습니다.');
  const video = ctx.h('video', { muted: true, playsInline: true, autoplay: true, srcObject: stream });
  ctx.cleanup(() => { video.srcObject = null; });
  video.play().catch(() => { /* frames are checked below */ });

  const { g } = ctx.canvas('카메라로 주변에서 지정된 색을 찾는 게임');
  const probe = document.createElement('canvas');
  probe.width = probe.height = 24;
  const pg = probe.getContext('2d', { willReadFrequently: true });
  const settings = stream.getVideoTracks()[0].getSettings();
  let queue = shuffle(HUES);
  const photos = [];
  let left = 60, hold = 0, share = 0, seen = false, sampleIn = 0, waited = 0;
  ctx.onKey((key) => {
    if (key === 'Enter' || key === 'ArrowRight') { queue.push(queue.shift()); hold = 0; return true; }
    return Boolean(ARROWS[key]);
  });
  ctx.loop((dt) => {
    clear(g);
    const w = video.videoWidth, hh = video.videoHeight;
    if (!w || video.readyState < 2) {
      waited += dt;
      text(g, '카메라 화면을 기다리는 중', 300, 300, 28);
      if (waited > 8) { ctx.mark('camera', 'fail', '영상 프레임 없음'); ctx.fail('카메라는 열렸지만 영상이 오지 않습니다.'); }
      return;
    }
    left -= dt;
    const goal = queue[0], side = Math.min(w, hh), sx = (w - side) / 2, sy = (hh - side) / 2;
    if ((sampleIn -= dt) <= 0) {
      sampleIn = 0.1;
      const s = side * 0.3; // same region as the ring
      pg.drawImage(video, (w - s) / 2, (hh - s) / 2, s, s, 0, 0, 24, 24);
      const px = pg.getImageData(0, 0, 24, 24).data;
      share = hueShare(px, goal.hue, goal.width);
      if (!seen && px.some((v, i) => i % 4 < 3 && v > 24)) { // an all-black feed is not a working camera
        seen = true;
        ctx.mark('camera', 'pass', `${w}×${hh}${settings.frameRate ? ` ${Math.round(settings.frameRate)}fps` : ''}`);
      }
    }
    hold = share > 0.4 ? hold + dt : Math.max(0, hold - dt);
    g.save();
    g.beginPath(); g.roundRect(100, 70, 400, 400, 28); g.clip();
    g.drawImage(video, sx, sy, side, side, 100, 70, 400, 400);
    g.restore();
    circle(g, 300, 270, 62, '#000', 10);
    circle(g, 300, 270, 62, goal.css, 5);
    progress(g, 300, 270, 74, hold / 0.7);
    photos.forEach((p, i) => g.drawImage(p, 512, 80 + i * 84, 74, 74));
    circle(g, 150, 508, 17, goal.css);
    text(g, `${goal.name} 찾기`, 180, 508, 32, C.ink, 'left');
    text(g, `${Math.round(share * 100)}%`, 490, 508, 28, C.dim, 'right');
    hud(g, `${photos.length}/3`, `${Math.ceil(left)}초`, '원 안에 채우기 · Enter로 색 바꾸기');
    text(g, '● 카메라 켜짐', 300, 36, 22, C.bad);
    if (hold > 0.7) {
      const p = document.createElement('canvas');
      p.width = p.height = 148;
      p.getContext('2d').drawImage(video, sx, sy, side, side, 0, 0, 148, 148);
      photos.push(p); // memory only, dropped when the game ends
      queue.shift(); hold = 0; share = 0;
    }
    if (left > 0 && photos.length < 3) return;
    if (!seen) ctx.mark('camera', 'fail', '검은 화면만 수신');
    ctx.finish({ stars: photos.length, text: `색 ${photos.length}개 수집` });
  });
}

// ---------- Location ----------
async function locationGame(ctx) {
  if (!navigator.geolocation) {
    ctx.mark('location', 'fail', 'API 없음');
    return ctx.fail('이 기기에서는 위치를 쓸 수 없습니다.');
  }
  const { g } = ctx.canvas('걸어서 원을 넓혀 가는 위치 게임');
  const RINGS = [10, 25, 50];
  const trail = [];
  let origin = null, here = null, reached = 0, updates = 0, watchId = null, notice = '';
  const stop = () => { if (watchId !== null) navigator.geolocation.clearWatch(watchId); watchId = null; };
  ctx.cleanup(stop);
  const onPosition = ({ coords }) => {
    if (!ctx.alive) return;
    here = coords; updates++; notice = '';
    origin ??= coords;
    trail.push(eastNorth(origin, coords));
    if (trail.length > 400) trail.shift();
    ctx.mark('location', 'pass', `오차 ±${Math.round(coords.accuracy)}m, 수신 ${updates}회`);
    const d = metres(origin, coords);
    // Moving less than the reported error could just be noise.
    while (reached < 3 && d >= RINGS[reached] && d >= coords.accuracy) reached++;
  };
  const onError = (e) => {
    if (!ctx.alive) return;
    if (here) { notice = '위치 신호가 끊겼습니다'; return; }
    if (e.code === 1) { ctx.mark('location', 'denied'); ctx.fail({ title: '위치 권한이 거부됐습니다', help: '앱 메뉴의 Permissions에서 허용한 뒤 다시 시도하세요.' }); return; }
    const detail = e.code === 3 ? '시간 초과' : '위치 확인 불가';
    ctx.mark('location', 'fail', detail);
    ctx.fail({ title: '위치를 받지 못했습니다', help: '폰이 연결돼 있는지, 폰의 Meta AI 앱에 위치 권한이 있는지 확인하세요.', detail });
  };
  navigator.geolocation.getCurrentPosition((p) => {
    if (!ctx.alive) return;
    onPosition(p);
    watchId = navigator.geolocation.watchPosition(onPosition, onError, { enableHighAccuracy: true });
  }, onError, { timeout: 15000 });

  const done = () => ctx.finish({
    stars: reached,
    text: `${Math.round(metres(origin, here))}m 이동`,
    input: reached ? '' : '위치 수신은 성공했습니다. 밖에서 걸으면 별을 얻습니다.',
  });
  // The display may sleep during a walk: keep the distance covered so far.
  ctx.onInterrupt = () => (here ? done() : ctx.fail('화면이 가려져 위치 확인을 멈췄습니다.'));
  ctx.onKey((key) => {
    if (key === 'Enter' && here) done();
    return key === 'Enter' || Boolean(ARROWS[key]);
  });
  ctx.loop((_, now) => {
    clear(g);
    const cx = 300, cy = 285;
    if (!here) {
      circle(g, cx, cy, 40 + ((now / 12) % 140), C.accent, 4);
      text(g, '폰에서 위치 받는 중', cx, 520, 28);
      return;
    }
    const scale = 200 / (reached < 1 ? 14 : reached < 2 ? 32 : 60);
    RINGS.forEach((r, i) => {
      if (r * scale > 235) return;
      circle(g, cx, cy, r * scale, i < reached ? C.ok : C.accent, i === reached ? 5 : 3);
      text(g, `${r}m`, cx, cy - r * scale + 22, 20, C.dim);
    });
    const pts = trail.map(([e, n]) => [cx + e * scale, cy - n * scale]);
    line(g, pts, C.ink, 4);
    const [x, y] = pts.at(-1);
    circle(g, cx, cy, 6, C.dim);
    circle(g, clamp(x, 40, 560), clamp(y, 60, 500), 13, C.ok);
    hud(g, `${Math.round(metres(origin, here))}m`, `오차 ±${Math.round(here.accuracy)}m`,
      notice || '주변을 살피며 걷기 · Enter로 끝내기', notice ? C.bad : C.dim);
    text(g, '북↑', 555, 90, 22, C.dim);
    text(g, `위도 ${here.latitude.toFixed(4)}  경도 ${here.longitude.toFixed(4)}`, 300, 528, 20, C.dim);
    if (reached >= 3) done();
  });
}

// ---------- Wrist ----------
async function wristGame(ctx) {
  const { g } = ctx.canvas('손목을 돌려 금고 다이얼을 맞추는 게임');
  let live = false, problem = null, sensor = null, reference = null, roll = 0, manual = 0;
  let readings = 0, firstAt = 0, passed = false;
  const fail = (status, detail, message) => {
    if (!ctx.alive || problem) return;
    problem = message; live = false;
    if (!passed) ctx.mark('wrist', status, detail);
  };
  let angle = null;
  const connect = async () => {
    // Other browsers have this constructor too, but only the glasses set the marker.
    const ready = () => window.RelativeOrientationSensor?.__imuQuatWrapped === true;
    for (let i = 0; i < 20 && !ready(); i++) { await sleep(200); if (!ctx.alive) return; }
    if (!ready()) return fail('fail', '손목 센서 없음', '손목 센서 없음');
    const S = window.RelativeOrientationSensor;
    const order = S.__imuQuatOrder || 'wxyz';
    sensor = new S({ sensorId: 'emg-wrist' });
    ctx.cleanup(() => sensor.stop());
    let silence = setTimeout(() => fail('fail', '신호 없음', '밴드 신호 없음'), 9000);
    ctx.cleanup(() => clearTimeout(silence));
    sensor.addEventListener('reading', () => {
      const q = toW3C(sensor.quaternion, order);
      if (!q || !finite(...q)) return;
      clearTimeout(silence);
      const now = performance.now();
      firstAt ||= now;
      angle = twistDeg(q);
      if (++readings < 15 || now - firstAt < 2000) return; // let fusion and handedness settle
      reference ??= angle;
      live = true; problem = null;
      roll = wrapDeg(angle - reference);
      if (!passed && Math.abs(roll) > 5) { passed = true; ctx.mark('wrist', 'pass', `쿼터니언 ${order}`); }
    });
    sensor.addEventListener('error', (e) => {
      clearTimeout(silence);
      const name = e.error?.name ?? 'Error';
      fail(name === 'NotAllowedError' ? 'denied' : 'fail', name,
        name === 'NotAllowedError' ? '권한 거부됨' : '밴드를 착용했는지 확인');
    });
    sensor.start();
  };
  connect().catch((e) => fail('fail', e.name, '손목 센서 오류'));

  const goals = [rand(20, 45), -rand(20, 45), rand(-55, 55)];
  if (Math.abs(goals[2]) < 15) goals[2] = 30;
  let open = 0, hold = 0, left = 45, usedKeys = false;
  ctx.onKey((key) => {
    if (key === 'Enter') { if (angle !== null) reference = angle; roll = manual = 0; return true; }
    if (key === 'ArrowLeft' || key === 'ArrowRight') { usedKeys = true; manual += key === 'ArrowRight' ? 4 : -4; }
    return Boolean(ARROWS[key]);
  });
  ctx.loop((dt) => {
    clear(g);
    if (!live && !problem) {
      text(g, '밴드 연결 중', 300, 280, 36);
      text(g, '팔을 편하게 두고 기다리세요', 300, 330, 24, C.dim);
      return;
    }
    left -= dt;
    const now = roll + manual, goal = goals[open];
    hold = Math.abs(now - goal) < 6 ? hold + dt : 0;
    const at = (deg, r) => [300 + Math.sin((deg * Math.PI) / 180) * r, 300 - Math.cos((deg * Math.PI) / 180) * r];
    circle(g, 300, 300, 190, C.line, 6);
    for (let d = -90; d <= 90; d += 15) line(g, [at(d, 190), at(d, d % 45 ? 176 : 165)], C.dim, 4);
    g.beginPath(); g.arc(300, 300, 190, ((goal - 96) * Math.PI) / 180, ((goal - 84) * Math.PI) / 180);
    g.strokeStyle = C.accent; g.lineWidth = 26; g.lineCap = 'butt'; g.stroke();
    line(g, [at(now, 70), at(now, 155)], C.ink, 12);
    progress(g, 300, 300, 58, hold / 0.6);
    text(g, `${Math.round(now)}°`, 300, 300, 36);
    hud(g, `자물쇠 ${open}/3`, `${Math.ceil(left)}초`,
      live ? '손목을 비틀어 노란 칸에 멈추기 · Enter 영점' : `${problem} · 좌우 방향키로 조작`, live ? C.dim : C.bad);
    if (hold > 0.6) { open++; hold = 0; }
    if (left > 0 && open < 3) return;
    if (live && !passed) ctx.mark('wrist', 'fail', '값이 변하지 않음');
    ctx.finish({ stars: open, text: `자물쇠 ${open}개 열림`, input: usedKeys ? '방향키도 함께 사용했습니다.' : '' });
  });
}

// ---------- Drag ----------
function dragGame(ctx) {
  const { canvas, g } = ctx.canvas('드래그로 별을 순서대로 잇는 게임');
  const nodes = shuffle([[130, 160], [300, 120], [470, 170], [440, 330], [480, 460], [290, 440], [120, 430], [250, 290]]).slice(0, 6);
  let next = 0, trail = [], pen = false, clock = 0, drops = 0, usedKeys = false, moves = 0, kind = '';
  const cursor = [300, 300];
  const visit = (x, y) => {
    cursor[0] = x; cursor[1] = y;
    if (!pen) return;
    trail.push([x, y]);
    if (next < nodes.length && Math.hypot(x - nodes[next][0], y - nodes[next][1]) < 38) next++;
  };
  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 600, ((e.clientY - r.top) / r.height) * 600];
  };
  const lift = () => { if (pen && next < nodes.length) { if (next) drops++; next = 0; trail = []; } pen = false; };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    kind = e.pointerType; pen = true; trail = []; next = 0; moves = 0;
    visit(...point(e));
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pen || !kind) return;
    visit(...point(e));
    if (++moves === 5) ctx.mark('drag', 'pass', `입력 종류 ${kind || '알 수 없음'}`);
  });
  canvas.addEventListener('pointerup', () => { lift(); kind = ''; });
  canvas.addEventListener('pointercancel', () => { lift(); kind = ''; });
  ctx.onKey((key) => {
    if (key === 'Enter') { usedKeys = true; if (pen) lift(); else { pen = true; visit(...cursor); } return true; }
    if (!ARROWS[key]) return false;
    usedKeys = true;
    visit(clamp(cursor[0] + ARROWS[key][0] * 30, 30, 570), clamp(cursor[1] + ARROWS[key][1] * 30, 70, 530));
    return true;
  });
  ctx.loop((dt) => {
    clock += dt;
    clear(g);
    line(g, trail, C.accent, 7);
    nodes.forEach(([x, y], i) => {
      circle(g, x, y, 28, '#000');
      circle(g, x, y, 28, i < next ? C.ok : i === next ? C.accent : C.dim, i === next ? 7 : 4);
      text(g, String(i + 1), x, y, 28, i < next ? C.ok : C.ink);
    });
    circle(g, cursor[0], cursor[1], pen ? 9 : 13, C.ink, pen ? 0 : 4);
    hud(g, `${next}/${nodes.length}`, `${Math.floor(clock)}초`, '1번부터 끊지 말고 드래그 · 방향키는 Enter로 펜');
    if (next < nodes.length && clock < 90) return;
    if (!moves) ctx.mark('drag', 'fail', '드래그 입력 없음');
    const won = next >= nodes.length;
    ctx.finish({
      stars: won ? (clock < 25 && !drops ? 3 : clock < 50 ? 2 : 1) : 0,
      text: won ? `${clock.toFixed(1)}초에 완성` : '시간 초과',
      input: usedKeys ? '방향키도 함께 사용했습니다.' : '',
    });
  });
}

// ---------- Directions and speech ----------
const DIRS = [['ArrowUp', -Math.PI / 2], ['ArrowRight', 0], ['ArrowDown', Math.PI / 2], ['ArrowLeft', Math.PI]];
// en-US is the only voice documented for the glasses, so Korean is checked on its own.
const VOICES = [
  { cap: 'ttsen', name: '영어', lang: 'en-US', hello: 'Can you hear this?', words: ['Up', 'Right', 'Down', 'Left'] },
  { cap: 'ttsko', name: '한국어', lang: 'ko-KR', hello: '이 소리가 들리나요?', words: ['위', '오른쪽', '아래', '왼쪽'] },
];

/** Speaks once. Resolves to null when it finished, or to the reason it did not. */
function speak(ctx, words, lang) {
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(words);
    u.lang = lang;
    const timer = setTimeout(() => resolve('응답 없음'), 8000);
    const done = (why) => { clearTimeout(timer); resolve(why); };
    u.onend = () => done(null);
    u.onerror = (e) => done(e.error || '알 수 없는 오류');
    ctx.utterance = u; // keep a reference: a collected utterance never reports back
    speechSynthesis.speak(u);
  });
}

/** Events cannot prove that sound came out, so the wearer decides. */
function hears(ctx, voice, step) {
  return new Promise((resolve) => {
    let why = null, turn = 0;
    const status = ctx.h('p', { class: 'note', role: 'status' });
    const play = async () => {
      const mine = ++turn;
      if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
      status.textContent = '재생 중';
      const result = await speak(ctx, voice.hello, voice.lang);
      if (mine !== turn || !ctx.alive) return;
      why = result;
      status.textContent = why ? `재생 실패: ${why}` : '재생이 끝났습니다. 안 들렸다면 안경 볼륨을 올리고 다시 들어 보세요.';
    };
    const answer = (heard) => {
      turn++;
      speechSynthesis.cancel();
      ctx.mark(voice.cap, heard ? 'pass' : 'fail', heard ? '들림' : why ?? '소리 안 들림');
      resolve(heard);
    };
    const button = (label, onclick, primary) => ctx.h('button', { type: 'button', class: primary ? 'primary' : '', onclick }, label);
    const yes = button('들려요', () => answer(true), true);
    ctx.screen(
      ctx.h('header', { class: 'top' }, ctx.h('h2', {}, '음성 확인'), ctx.h('span', {}, `${step}/${VOICES.length}`)),
      ctx.h('div', { class: 'center' },
        ctx.h('p', { class: 'big' }, `${voice.name} 음성이 들리나요?`),
        ctx.h('p', { class: 'phrase' }, voice.hello), status),
      ctx.h('div', { class: 'row' }, yes, button('안 들려요', () => answer(false)), button('다시 듣기', play)));
    ctx.focusSoon(yes, 400);
    play();
  });
}

async function echoGame(ctx) {
  let voice = null;
  if ('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) {
    ctx.cleanup(() => speechSynthesis.cancel());
    for (const [i, v] of VOICES.entries()) {
      if (await hears(ctx, v, i + 1)) voice = v; // Korean wins when both can be heard
      if (!ctx.alive) return;
    }
  } else VOICES.forEach((v) => ctx.mark(v.cap, 'fail', 'API 없음'));

  const { g } = ctx.canvas('들은 방향을 순서대로 따라 입력하는 게임');
  // The first four steps contain every direction, so one clean run checks all of them.
  const seq = [...shuffle([0, 1, 2, 3]), Math.floor(rand(0, 4)), Math.floor(rand(0, 4))];
  const seen = new Set();
  let length = 2, step = 0, mode = 'listen', lit = -1, wrong = 0, cleared = 0;
  const playback = async () => {
    mode = 'listen'; step = 0; lit = -1;
    await sleep(500);
    for (let i = 0; i < length && ctx.alive; i++) {
      lit = seq[i];
      const [why] = await Promise.all([voice && speak(ctx, voice.words[seq[i]], voice.lang), sleep(550)]);
      if (why) voice = null; // carry on with the arrows alone
      lit = -1;
      await sleep(160);
    }
    if (ctx.alive) mode = 'answer';
  };
  const end = () => ctx.finish({
    stars: cleared === 5 ? (wrong ? 2 : 3) : cleared >= 2 ? 1 : 0, text: `${cleared}단계 성공`,
    input: voice ? '' : '음성 없이 화면 화살표로 진행했습니다.',
  });
  ctx.onKey((key) => {
    const i = DIRS.findIndex((d) => d[0] === key);
    if (i < 0) return key === 'Enter';
    seen.add(key);
    if (seen.size === 4) ctx.mark('dpad', 'pass', '네 방향 수신');
    if (mode !== 'answer') return true;
    lit = i;
    setTimeout(() => { if (mode === 'answer' && lit === i) lit = -1; }, 180);
    if (i !== seq[step]) {
      if (++wrong >= 3) { end(); return true; }
      mode = 'miss';
      setTimeout(() => ctx.alive && playback(), 700);
    } else if (++step === length) {
      cleared++;
      if (length === seq.length) { end(); return true; }
      length++; mode = 'good';
      setTimeout(() => ctx.alive && playback(), 600);
    }
    return true;
  });
  ctx.loop(() => {
    clear(g);
    const centre = { listen: '듣기', answer: `${step}/${length}`, miss: '틀림', good: '정답' }[mode];
    DIRS.forEach(([, a], i) => {
      const x = 300 + Math.cos(a) * 165, y = 295 + Math.sin(a) * 165, on = lit === i;
      circle(g, x, y, 58, on ? C.accent : C.line, on ? 9 : 4);
      arrow(g, x, y, a, 24, on ? C.accent : C.dim);
    });
    text(g, centre, 300, 295, 40, mode === 'miss' ? C.bad : mode === 'good' ? C.ok : C.ink);
    hud(g, `단계 ${cleared + 1}/5`, `기회 ${3 - wrong}`,
      mode === 'answer' ? '이제 같은 순서로 스와이프하세요'
        : voice ? `${voice.name}로 말하는 중` : '음성 없음 · 켜지는 화살표를 보세요',
      mode === 'answer' ? C.accent : voice ? C.dim : C.bad);
  });
  playback();
}

// ---------- Text input ----------
function textGame(ctx) {
  const words = shuffle(['hello', 'ray ban', 'good morning', 'coffee', 'display', 'open sesame']).slice(0, 3);
  let i = 0, total = 0;
  const ask = (feedback) => {
    const input = ctx.h('input', { type: 'text', autocomplete: 'off', placeholder: '눌러서 말하거나 쓰기', ariaLabel: '암호 입력' });
    const submit = ctx.h('button', { type: 'button', class: 'primary', onclick: () => {
      if (!input.value.trim()) { input.focus(); return; }
      const score = Math.round(similarity(input.value, words[i]) * 100);
      total += score;
      if (++i === words.length) {
        const avg = Math.round(total / words.length);
        ctx.finish({ stars: avg >= 95 ? 3 : avg >= 75 ? 2 : avg >= 40 ? 1 : 0, text: `평균 일치율 ${avg}%` });
      } else ask(`방금 일치율 ${score}%`);
    } }, '확인');
    const got = () => { if (input.value.trim()) ctx.mark('text', 'pass', '입력 확정됨'); };
    input.addEventListener('input', got);
    input.addEventListener('change', got);
    ctx.screen(
      ctx.h('header', { class: 'top' }, ctx.h('h2', {}, '암호 해독'), ctx.h('span', {}, `${i + 1}/${words.length}`)),
      ctx.h('div', { class: 'center' },
        feedback ? ctx.h('p', { class: 'good' }, feedback) : null,
        ctx.h('p', {}, '이 암호를 그대로 입력하세요'),
        ctx.h('p', { class: 'phrase' }, words[i]), input),
      submit);
    ctx.focusSoon(input, 200);
  };
  ask();
}

export const GAMES = [
  { id: 'head', name: '시선 사냥', tests: '머리 방향, 가속도', caps: ['motion', 'accel'], start: headGame,
    icon: '<circle cx="12" cy="12" r="6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
    goal: '고개를 돌려 표적을 잡으세요', how: '가운데 원에 표적을 0.5초 담으면 잡힙니다. 40초 안에 8개.', privacy: '머리 움직임은 게임 조작에만 쓰고 저장하지 않습니다.' },
  { id: 'mic', name: '목소리 로켓', tests: '마이크', caps: ['mic'], start: micGame,
    icon: '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4"/>',
    goal: '소리를 내서 로켓을 띄우세요', how: '소리를 내면 올라가고 멈추면 내려갑니다. 관문 10개를 통과하세요.', privacy: '소리 크기만 재고, 녹음하거나 전송하지 않습니다.' },
  { id: 'camera', name: '색깔 사냥', tests: '카메라', caps: ['camera'], start: cameraGame,
    icon: '<rect x="2.5" y="6.5" width="19" height="13" rx="3"/><circle cx="12" cy="13" r="3.8"/><path d="M8 6.5 9.5 4h5L16 6.5"/>',
    goal: '주변에서 색을 찾아 찍으세요', how: '지정된 색 물건을 원 안에 채우면 자동으로 찍힙니다. 60초 안에 3개.', privacy: '영상은 안경 안에서만 처리하고, 게임이 끝나면 사라집니다.' },
  { id: 'location', name: '걸음 탐험', tests: '위치', caps: ['location'], start: locationGame,
    icon: '<path d="M12 21.5s7-6.6 7-12a7 7 0 0 0-14 0c0 5.4 7 12 7 12z"/><circle cx="12" cy="9.5" r="2.5"/>',
    goal: '걸어서 원 밖으로 나가세요', how: '출발점에서 10m, 25m, 50m 멀어질 때마다 별 하나. 안전한 곳에서 하세요.', privacy: '위치는 화면에만 표시하고 저장하거나 전송하지 않습니다.' },
  { id: 'wrist', name: '손목 금고', tests: '손목 회전', caps: ['wrist'], start: wristGame,
    icon: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12 16 7.5M12 3.5v2M20.5 12h-2M3.5 12h2"/>',
    goal: '손목을 비틀어 금고를 여세요', how: 'Neural Band를 찬 손목을 돌려 노란 칸에서 0.6초 멈추세요. 자물쇠 3개.', privacy: '손목 각도는 게임 조작에만 쓰고 저장하지 않습니다.' },
  { id: 'drag', name: '별자리 잇기', tests: '드래그', caps: ['drag'], start: dragGame,
    icon: '<circle cx="5" cy="18" r="2"/><circle cx="10" cy="7" r="2"/><circle cx="19" cy="5" r="2"/><path d="M6 16.2 9.2 8.8M12 6.6l5-1.1"/>',
    goal: '번호 순서대로 한 번에 이으세요', how: '1번에서 시작해 6번까지 드래그합니다. 중간에 놓으면 처음부터.', privacy: '권한이 필요 없는 테스트입니다.' },
  { id: 'echo', name: '메아리', tests: '방향 입력, 음성 출력', caps: ['dpad', 'ttsen'], extra: ['ttsko'], start: echoGame,
    icon: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
    goal: '들은 순서대로 방향을 입력하세요', how: '먼저 음성이 들리는지 확인하고, 안경이 말한 방향을 스와이프로 따라 합니다.', privacy: '마이크는 쓰지 않으니 말로 대답하지 않아도 됩니다. 권한 창도 뜨지 않습니다.' },
  { id: 'text', name: '암호 해독', tests: '글자 입력', caps: ['text'], start: textGame,
    icon: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M8 14h8"/>',
    goal: '암호를 말하거나 써서 입력하세요', how: '입력칸을 누르면 받아쓰기, 손글씨, 키보드가 열립니다. 암호 3개.', privacy: '입력한 글자는 저장하거나 전송하지 않습니다.' },
];
