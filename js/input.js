// Entrada: teclado, gamepad, toque (multitoque) e inclinação.
import { clamp } from './road.js';

const keys = new Set();
const edges = new Set();      // ações apertadas neste quadro (turbo, marchas, pausa)
const menuQ = [];             // 'up' | 'down' | 'left' | 'right' | 'ok' | 'back'
const taps = [];              // toques/cliques em coordenadas lógicas (menus)

export const input = {
  steer: 0, accel: 0, brake: 0,
  turboPressed: false, gearUpPressed: false, gearDownPressed: false, pausePressed: false,
  isTouch: false, usingGamepad: false,
  tilt: { enabled: false, value: 0, available: false },
  autoAccel: true,
  touchButtons: [],           // definidos pelo HUD: { id, x, y, r }
  touchHeld: new Set(),
};

let canvas = null;
let toLogical = null;

const KEYMAP = {
  ArrowUp: 'accel', KeyX: 'accel', ArrowDown: 'brake', KeyZ: 'brake',
  ArrowLeft: 'left', ArrowRight: 'right', Space: 'turbo',
  KeyA: 'gearDown', KeyS: 'gearUp', Escape: 'pause', KeyP: 'pause',
};

export function initInput(cv, toLogicalFn) {
  canvas = cv;
  toLogical = toLogicalFn;
  window.addEventListener('keydown', (e) => {
    if (e.repeat) {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) pushMenu(e.code);
      return;
    }
    keys.add(e.code);
    const a = KEYMAP[e.code];
    if (a === 'turbo') edges.add('turbo');
    if (a === 'gearUp') edges.add('gearUp');
    if (a === 'gearDown') edges.add('gearDown');
    if (a === 'pause') edges.add('pause');
    pushMenu(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    input.isTouch = false;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); input.touchHeld.clear(); pointers.clear(); });

  cv.addEventListener('pointerdown', onPointer, { passive: false });
  cv.addEventListener('pointermove', onPointer, { passive: false });
  cv.addEventListener('pointerup', onPointerUp, { passive: false });
  cv.addEventListener('pointercancel', onPointerUp, { passive: false });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
}

function pushMenu(code) {
  const m = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', Space: 'ok', NumpadEnter: 'ok', KeyX: 'ok', Escape: 'back', Backspace: 'back', KeyZ: 'back' }[code];
  if (m) menuQ.push(m);
}

const pointers = new Map(); // pointerId -> { x, y, btn, start }

function hitButton(x, y) {
  for (const b of input.touchButtons) {
    const dx = x - b.x, dy = y - b.y;
    if (dx * dx + dy * dy <= (b.r * 1.35) ** 2) return b.id;
  }
  return null;
}

function onPointer(e) {
  e.preventDefault();
  const p = toLogical(e.clientX, e.clientY);
  if (e.pointerType === 'touch') input.isTouch = true;
  if (e.type === 'pointerdown') {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignora */ }
    const btn = hitButton(p.x, p.y);
    pointers.set(e.pointerId, { x: p.x, y: p.y, btn, start: performance.now() });
    if (btn === 'turbo') edges.add('turbo');
    if (btn === 'pausa') edges.add('pause');
    if (!btn) taps.push({ x: p.x, y: p.y });
  } else if (pointers.has(e.pointerId)) {
    const ptr = pointers.get(e.pointerId);
    ptr.x = p.x; ptr.y = p.y;
    // deslizar o dedo de um botão para outro (◀ ↔ ▶) troca o botão
    const btn = hitButton(p.x, p.y);
    if (btn && btn !== ptr.btn && ['esq', 'dir', 'freio', 'acel'].includes(btn)) ptr.btn = btn;
  }
  syncHeld();
}

function onPointerUp(e) {
  e.preventDefault();
  pointers.delete(e.pointerId);
  syncHeld();
}

function syncHeld() {
  input.touchHeld.clear();
  for (const p of pointers.values()) if (p.btn) input.touchHeld.add(p.btn);
}

// ------------------------------------------------------------ inclinação
export async function enableTilt() {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const r = await DeviceOrientationEvent.requestPermission();
      if (r !== 'granted') return false;
    }
    window.addEventListener('deviceorientation', onTilt);
    input.tilt.enabled = true;
    return true;
  } catch {
    return false;
  }
}
export function disableTilt() {
  window.removeEventListener('deviceorientation', onTilt);
  input.tilt.enabled = false;
  input.tilt.value = 0;
}
function onTilt(e) {
  input.tilt.available = true;
  const ang = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 90;
  const b = e.beta ?? 0;
  let v = ang === 90 ? b : ang === -90 || ang === 270 ? -b : (e.gamma ?? 0);
  input.tilt.value = clamp(v / 22, -1, 1);
}

// ------------------------------------------------------------ gamepad
let padPrev = {};
let padRepeat = 0;
function pollPad(dt) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = [...pads].find((p) => p && p.connected);
  if (!gp) return null;
  const b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
  const val = (i) => (gp.buttons[i] ? gp.buttons[i].value : 0);
  const cur = {
    a: b(0), b: b(1), y: b(3), lb: b(4), rb: b(5), start: b(9),
    up: b(12) || gp.axes[1] < -0.6, down: b(13) || gp.axes[1] > 0.6,
    left: b(14) || gp.axes[0] < -0.6, right: b(15) || gp.axes[0] > 0.6,
  };
  const pressed = (k) => cur[k] && !padPrev[k];
  if (pressed('y')) edges.add('turbo');
  if (pressed('rb')) edges.add('gearUp');
  if (pressed('lb')) edges.add('gearDown');
  if (pressed('start')) edges.add('pause');
  for (const [k, m] of [['up', 'up'], ['down', 'down'], ['left', 'left'], ['right', 'right'], ['a', 'ok'], ['b', 'back'], ['start', 'ok']]) {
    if (pressed(k)) { menuQ.push(m); padRepeat = 0.4; }
  }
  if (cur.up || cur.down || cur.left || cur.right) {
    padRepeat -= dt;
    if (padRepeat <= 0) { padRepeat = 0.12; menuQ.push(cur.up ? 'up' : cur.down ? 'down' : cur.left ? 'left' : 'right'); }
  }
  padPrev = cur;
  if (Object.values(cur).some(Boolean) || Math.abs(gp.axes[0]) > 0.3) input.usingGamepad = true;
  let ax = gp.axes[0];
  if (Math.abs(ax) < 0.15) ax = 0;
  return {
    steer: cur.left && !ax ? -1 : cur.right && !ax ? 1 : ax,
    accel: Math.max(b(0) ? 1 : 0, val(7)),
    brake: Math.max(b(1) ? 1 : 0, val(6)),
  };
}

// ------------------------------------------------------------ por quadro
export function pollInput(dt) {
  const pad = pollPad(dt);
  const k = (a) => Object.entries(KEYMAP).some(([code, act]) => act === a && keys.has(code));
  const th = input.touchHeld;
  let steer = (k('right') ? 1 : 0) - (k('left') ? 1 : 0);
  steer += (th.has('dir') ? 1 : 0) - (th.has('esq') ? 1 : 0);
  if (input.tilt.enabled) steer += input.tilt.value;
  if (pad) steer += pad.steer;
  input.steer = clamp(steer, -1, 1);
  let accel = k('accel') || th.has('acel') ? 1 : 0;
  let brake = k('brake') || th.has('freio') ? 1 : 0;
  if (pad) { accel = Math.max(accel, pad.accel); brake = Math.max(brake, pad.brake); }
  // celular: acelerador automático (soltar só quando frear)
  if (input.isTouch && input.autoAccel && !brake) accel = 1;
  input.accel = accel;
  input.brake = brake;
  input.turboPressed = edges.has('turbo');
  input.gearUpPressed = edges.has('gearUp');
  input.gearDownPressed = edges.has('gearDown');
  input.pausePressed = edges.has('pause');
  edges.clear();
}

/** Descarta as ações de borda depois que a primeira atualização as usou. */
export function clearEdges() {
  input.turboPressed = input.gearUpPressed = input.gearDownPressed = input.pausePressed = false;
}

export const nextMenu = () => menuQ.shift();
export const nextTap = () => taps.shift();
export function flushMenus() { menuQ.length = 0; taps.length = 0; }
