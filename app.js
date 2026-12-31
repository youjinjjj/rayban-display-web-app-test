// Shell: screens, history, result storage and the context handed to each game.
import { GAMES } from './games.js';

const app = document.getElementById('app');
const DRAG_PAGE = document.documentElement.classList.contains('drag');
const KEY = 'sensorquest.v1';

export const CAPS = {
  motion: '머리 방향', accel: '가속도', mic: '마이크', camera: '카메라',
  location: '위치', wrist: '손목 회전', drag: '드래그', dpad: '방향 입력',
  tts: '음성 출력', text: '글자 입력', battery: '배터리', storage: '저장소',
};
const LABEL = { pass: '✓ 정상', denied: '✕ 거부됨', fail: '✕ 안 됨', none: '– 미확인' };

// ---------- Results ----------
let saved = { caps: {}, stars: {} };
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw?.caps && raw?.stars) saved = raw;
  } catch { /* unreadable data: start fresh */ }
}
function store() {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
    return localStorage.getItem(KEY) !== null;
  } catch { return false; }
}
function mark(cap, status, detail = '') {
  saved.caps[cap] = { status, detail };
  store();
}

// ---------- DOM ----------
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el[k] = v;
  }
  el.append(...kids.filter((k) => k != null));
  return el;
}
function show(...nodes) { app.replaceChildren(...nodes); }
// The delay keeps the Enter that ended a game from pressing the next button.
function focusSoon(el, delay = 0) { setTimeout(() => el.isConnected && el.focus(), delay); }

// ---------- Screens ----------
let run = null; // the active game context
let lastTile = null;
function stopRun() { run?.end(); run = null; }

function home() {
  stopRun();
  const passed = Object.keys(CAPS).filter((c) => saved.caps[c]?.status === 'pass').length;
  const status = h('span', {}, `${passed}/${Object.keys(CAPS).length} 확인`);
  const tiles = GAMES.map((game) => {
    const states = game.caps.map((c) => saved.caps[c]?.status ?? 'none');
    const bad = states.find((s) => s === 'denied' || s === 'fail');
    const done = states.every((s) => s === 'pass');
    const line = bad ? LABEL[bad] : done ? `✓ ${'★'.repeat(saved.stars[game.id] ?? 0) || '정상'}` : game.tests;
    const tile = h('button', { type: 'button', class: 'tile', onclick: () => { lastTile = game.id; open(game); } });
    tile.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${game.icon}</svg>`;
    tile.append(h('span', {}, h('b', {}, game.name),
      h('small', { class: bad ? 'fail' : done ? 'pass' : '' }, line)));
    tile.dataset.id = game.id;
    return tile;
  });
  show(h('div', { class: 'screen' },
    h('header', { class: 'top' }, h('h1', {}, '센서 퀘스트'), status),
    h('div', { class: 'grid' }, ...tiles),
    h('button', { type: 'button', onclick: () => go('report') }, '테스트 결과 보기')));
  focusSoon(tiles.find((t) => t.dataset.id === lastTile) ?? tiles[0]);
}

function open(game) {
  if (game.id === 'drag' && !DRAG_PAGE) location.href = 'drag.html';
  else go(game.id);
}
function go(screen) {
  history.pushState({ screen }, '');
  render(screen);
}
function leave() {
  if (!DRAG_PAGE || history.length > 1) history.back();
  else location.replace('./');
}
function render(screen) {
  stopRun();
  if (screen === 'report') return report();
  const game = GAMES.find((g) => g.id === screen);
  return game ? intro(game) : home();
}

function report() {
  const rows = Object.entries(CAPS).map(([id, name]) => {
    const r = saved.caps[id] ?? { status: 'none', detail: '' };
    return h('li', {}, h('b', {}, name),
      h('span', { class: r.status === 'pass' ? 'good' : r.status === 'none' ? '' : 'warn' }, LABEL[r.status] ?? LABEL.none),
      h('span', {}, r.detail));
  });
  const back = h('button', { type: 'button', class: 'primary', onclick: leave }, '목록으로');
  show(h('div', { class: 'screen' },
    h('header', { class: 'top' }, h('h2', {}, '테스트 결과')),
    h('ul', { class: 'report' }, ...rows),
    h('div', { class: 'row' }, back,
      h('button', { type: 'button', onclick: () => {
        saved = { caps: {}, stars: {} };
        systemChecks().then(() => history.state?.screen === 'report' && report());
      } }, '기록 지우기'))));
  focusSoon(back);
}

function intro(game, message) {
  const start = h('button', { type: 'button', class: 'primary', onclick: () => play(game) }, message ? '다시 시도' : '시작');
  show(h('div', { class: 'screen' },
    h('header', { class: 'top' }, h('h2', {}, game.name), h('span', {}, game.tests)),
    h('div', { class: 'center' },
      message ? h('p', { class: 'warn', role: 'status' }, message) : null,
      h('p', { class: 'big' }, game.goal),
      h('p', {}, game.how),
      h('p', { class: 'note' }, game.privacy)),
    h('div', { class: 'row' }, start, h('button', { type: 'button', onclick: leave }, '목록으로'))));
  focusSoon(start, message ? 400 : 0);
}

function results(game, { stars = 0, text, input }) {
  saved.stars[game.id] = Math.max(stars, saved.stars[game.id] ?? 0);
  store();
  const again = h('button', { type: 'button', onclick: () => play(game) }, '한 번 더');
  const list = h('button', { type: 'button', class: 'primary', onclick: leave }, '목록으로');
  show(h('div', { class: 'screen' },
    h('header', { class: 'top' }, h('h2', {}, game.name)),
    h('div', { class: 'center' },
      h('p', { class: 'stars', ariaLabel: `별 ${stars}개` }, '★'.repeat(stars) + '☆'.repeat(3 - stars)),
      h('p', { class: 'big' }, text),
      ...game.caps.map((c) => {
        const r = saved.caps[c] ?? { status: 'none', detail: '' };
        return h('p', { class: r.status === 'pass' ? 'good' : 'warn' },
          `${CAPS[c]} ${LABEL[r.status] ?? LABEL.none}${r.detail ? ` · ${r.detail}` : ''}`);
      }),
      input ? h('p', { class: 'note' }, input) : null),
    h('div', { class: 'row' }, list, again)));
  focusSoon(list, 400);
}

// ---------- Game context ----------
function play(game) {
  stopRun();
  const cleanups = [];
  let keyHandler = null;
  const ctx = {
    alive: true,
    h, mark,
    cleanup: (fn) => cleanups.push(fn),
    onKey: (fn) => { keyHandler = fn; },
    end() {
      if (!ctx.alive) return;
      ctx.alive = false;
      cleanups.forEach((fn) => { try { fn(); } catch { /* keep releasing the rest */ } });
    },
    finish(result) { if (ctx.alive) { ctx.end(); run = null; results(game, result); } },
    fail(message) { if (ctx.alive) { ctx.end(); run = null; intro(game, message); } },
    /** Mount DOM instead of the canvas (used by the text game). */
    screen(...nodes) { show(h('div', { class: 'screen' }, ...nodes)); },
    focusSoon,
    /** Square canvas addressed as 600 x 600 whatever the real viewport is. */
    canvas(label) {
      const canvas = h('canvas', { tabIndex: -1, ariaLabel: label });
      canvas.setAttribute('role', 'img');
      const g = canvas.getContext('2d');
      const fit = () => {
        const size = Math.max(200, Math.min(app.clientWidth, app.clientHeight));
        const dpr = window.devicePixelRatio || 1;
        canvas.width = canvas.height = Math.round(size * dpr);
        canvas.style.width = canvas.style.height = `${size}px`;
        g.setTransform(canvas.width / 600, 0, 0, canvas.width / 600, 0, 0);
      };
      show(h('div', { class: 'stage' }, canvas));
      fit();
      canvas.focus({ preventScroll: true });
      addEventListener('resize', fit);
      ctx.cleanup(() => removeEventListener('resize', fit));
      return { canvas, g };
    },
    loop(fn) {
      let last = performance.now();
      const tick = (now) => {
        if (!ctx.alive) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        fn(dt, now);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    /** Camera or microphone. Resolves to null once the failure has been recorded. */
    async capture(cap, constraints) {
      const fail = (status, detail, message) => { mark(cap, status, detail); ctx.captureError = message; return null; };
      if (!navigator.mediaDevices?.getUserMedia) return fail('fail', 'API 없음', '이 기기에서는 캡처를 쓸 수 없습니다.');
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        const stop = () => stream.getTracks().forEach((t) => t.stop());
        if (!ctx.alive || document.hidden) { stop(); return null; }
        ctx.cleanup(stop);
        stream.getTracks().forEach((t) => t.addEventListener('ended', () => ctx.fail('캡처가 끊겼습니다. 다시 시작하세요.')));
        return stream;
      } catch (e) {
        if (!ctx.alive) return null;
        if (e.name === 'NotAllowedError') return fail('denied', e.name, '권한이 거부됐습니다. 앱 메뉴의 Permissions에서 허용하세요.');
        if (e.name === 'NotFoundError') return fail('fail', e.name, '입력 장치가 없습니다. 안경이라면 인증된 Developer Mode인지 확인하세요.');
        if (e.name === 'NotReadableError') return fail('fail', e.name, '다른 앱이나 통화가 사용 중입니다. 끝낸 뒤 다시 시도하세요.');
        return fail('fail', e.name, `시작하지 못했습니다 (${e.name}).`);
      }
    },
  };
  ctx.hides = game.id !== 'text'; // the system composer may cover the page
  ctx.key = (e) => keyHandler?.(e.key, e) === true && e.preventDefault();
  ctx.interrupt = () => (ctx.onInterrupt ? ctx.onInterrupt() : ctx.fail('화면이 가려져 센서를 껐습니다.'));
  run = ctx;
  // Called synchronously from the click so permission prompts keep user activation.
  Promise.resolve(game.start(ctx)).catch((e) => {
    console.error(e);
    ctx.fail(`오류가 발생했습니다: ${e.message}`);
  });
}

addEventListener('keydown', (e) => run?.key(e));
addEventListener('popstate', (e) => render(e.state?.screen));
document.addEventListener('visibilitychange', () => { if (document.hidden && run?.hides) run.interrupt(); });
addEventListener('pagehide', stopRun);
addEventListener('pageshow', (e) => { if (e.persisted) { load(); render(history.state?.screen); } });

// ---------- Checks that need no permission ----------
let battery = null;
async function systemChecks() {
  mark('storage', 'pass', 'localStorage');
  if (!store()) saved.caps.storage = { status: 'fail', detail: '쓰기 실패' };
  try {
    if (!battery) {
      battery = await navigator.getBattery();
      battery.addEventListener('levelchange', readBattery);
      battery.addEventListener('chargingchange', readBattery);
    }
    readBattery();
  } catch { mark('battery', 'fail', 'API 없음'); }
}
function readBattery() {
  mark('battery', 'pass', `${Math.round(battery.level * 100)}%${battery.charging ? ' 충전 중' : ''}`);
}

load();
const first = DRAG_PAGE ? 'drag' : 'home';
history.replaceState({ screen: first }, '');
render(first);
systemChecks().then(() => { if (!DRAG_PAGE && history.state?.screen === 'home') home(); });
