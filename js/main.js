// Loop principal, escala da tela, estados de tela com transição e ajustes de desempenho.
import { H, MIN_W, MAX_W, ROAD } from './config.js';
import { loadAll } from './assets.js';
import { initInput, pollInput, input, flushMenus } from './input.js';
import { setVolumes, suspendAudio, unlockAudio } from './audio.js';
import { options } from './save.js';
import { createScreens } from './screens.js';

const canvas = document.getElementById('jogo');
const ctx = canvas.getContext('2d', { alpha: false });
const rotateEl = document.getElementById('gire');

const app = {
  W: MIN_W,
  safe: { left: 0, right: 0, top: 0, bottom: 0 },
  cssScale: 1,
  rs: 2,                               // escala interna de desenho (nitidez)
  perf: { drawDist: ROAD.drawDist },
  touchDevice: matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window,
  screen: null, screenName: '', fade: 0, fadeDir: 0, pending: null,
  portrait: false,
  goto(name, params) {
    if (this.pending) return;
    this.pending = { name, params };
    this.fadeDir = 1;
  },
  enterFullscreen() {
    if (!this.touchDevice) return;
    const el = document.documentElement;
    try {
      const p = el.requestFullscreen?.({ navigationUI: 'hide' }) || el.webkitRequestFullscreen?.();
      Promise.resolve(p).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
    } catch { /* iOS: sem tela cheia nem trava de orientação */ }
  },
};
window.__app = app; // ajuda nos testes automatizados

const screens = createScreens(app);

function switchScreen(name, params) {
  app.screen?.exit?.();
  app.screenName = name;
  app.screen = screens[name];
  flushMenus();
  app.screen.enter?.(params);
}

// ------------------------------------------------------------------ escala
const safeProbe = document.getElementById('safe');
function resize() {
  const vw = window.innerWidth, vh = window.innerHeight;
  app.portrait = vh > vw && app.touchDevice;
  rotateEl.classList.toggle('on', app.portrait);
  const aspect = vw / vh;
  app.W = Math.round(Math.max(MIN_W, Math.min(MAX_W, H * aspect)));
  const s = Math.min(vw / app.W, vh / H);
  app.cssScale = s;
  const cw = app.W * s, ch = H * s;
  canvas.style.width = `${cw}px`;
  canvas.style.height = `${ch}px`;
  canvas.style.left = `${(vw - cw) / 2}px`;
  canvas.style.top = `${(vh - ch) / 2}px`;
  const dpr = window.devicePixelRatio || 1;
  app.rs = Math.max(1, Math.min(app.maxRs ?? 2, Math.round((ch * dpr) / H)));
  canvas.width = Math.round(app.W * app.rs);
  canvas.height = Math.round(H * app.rs);
  // áreas seguras (notch) convertidas para pixels lógicos
  const cs = getComputedStyle(safeProbe);
  const px = (v) => (parseFloat(v) || 0) / s;
  const offX = (vw - cw) / 2, offY = (vh - ch) / 2;
  app.safe = {
    left: Math.max(0, px(cs.paddingLeft) - offX / s), right: Math.max(0, px(cs.paddingRight) - offX / s),
    top: Math.max(0, px(cs.paddingTop) - offY / s), bottom: Math.max(0, px(cs.paddingBottom) - offY / s),
  };
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

function toLogical(cx, cy) {
  const r = canvas.getBoundingClientRect();
  return { x: ((cx - r.left) / r.width) * app.W, y: ((cy - r.top) / r.height) * H };
}

// ------------------------------------------------------------------ pausa automática
function autoPause() {
  if (app.screenName === 'corrida') app.screen.pause?.();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { autoPause(); suspendAudio(true); } else suspendAudio(false);
});
window.addEventListener('blur', autoPause);
window.addEventListener('pagehide', autoPause);

// ------------------------------------------------------------------ loop
const STEP = 1 / 60;
let acc = 0, last = performance.now();
let fpsAcc = 0, fpsFrames = 0, lowTime = 0, workAcc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (document.hidden) return;

  // desempenho: se o trabalho por quadro passar do orçamento de 60 fps (fps caindo),
  // reduz a distância de desenho e depois a escala interna. Mede o tempo de CPU do quadro,
  // não o fps puro, para não confundir com abas em segundo plano ou telas de 30 Hz.
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc >= 1) {
    const fps = fpsFrames / fpsAcc;
    app.fps = fps;
    const work = workAcc / fpsFrames;
    app.workMs = work;
    workAcc = 0;
    if (app.screenName === 'corrida' && fps < 50 && work > 9) lowTime++; else lowTime = 0;
    if (lowTime >= 2) {
      lowTime = 0;
      if (app.perf.drawDist > 200) app.perf.drawDist -= 40;
      else if ((app.maxRs ?? 2) > 1) { app.maxRs = 1; resize(); }
    }
    fpsAcc = 0; fpsFrames = 0;
  }

  if (app.portrait) {
    if (app.screenName === 'corrida') app.screen.pause?.();
    return;
  }

  const w0 = performance.now();
  pollInput(dt);
  // transição
  if (app.fadeDir) {
    app.fade += dt / 0.22 * app.fadeDir;
    if (app.fadeDir > 0 && app.fade >= 1) {
      app.fade = 1; app.fadeDir = -1;
      const p = app.pending; app.pending = null;
      switchScreen(p.name, p.params);
    } else if (app.fadeDir < 0 && app.fade <= 0) { app.fade = 0; app.fadeDir = 0; }
  }
  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 6) {
    if (!app.pending) app.screen?.update?.(STEP);
    acc -= STEP; steps++;
  }
  if (steps === 6) acc = 0;

  ctx.setTransform(app.rs, 0, 0, app.rs, 0, 0);
  ctx.imageSmoothingEnabled = false;
  app.screen?.draw?.(ctx, app.W);
  if (app.fade > 0) {
    ctx.fillStyle = `rgba(20,8,24,${app.fade})`;
    ctx.fillRect(0, 0, app.W, H);
  }
  workAcc += performance.now() - w0;
  if (app.showFps) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, H - 10, 110, 10);
    ctx.fillStyle = '#0F0'; ctx.font = '8px monospace'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(app.fps || 0)}fps ${(app.workMs || 0).toFixed(1)}ms d${app.perf.drawDist}`, 2, H - 9);
  }
}

// ------------------------------------------------------------------ início
async function boot() {
  resize();
  initInput(canvas, toLogical);
  const o = options();
  setVolumes(o.music, o.sfx);
  input.autoAccel = o.autoAccel;
  app.showFps = /[?&]fps/.test(location.search);
  app.autopilot = Number(new URLSearchParams(location.search).get('auto')) || 0;
  switchScreen('carregando');
  requestAnimationFrame(frame);
  try {
    await Promise.all([
      document.fonts.load('10px PressStart2P'),
      document.fonts.load('10px Silkscreen'),
    ]);
  } catch { /* segue com fonte padrão */ }
  await loadAll((p) => { screens.carregando.progress = p; });
  screens.carregando.ready = true;
  // atalho de teste: ?tela=corrida&mapa=goias
  const q = new URLSearchParams(location.search);
  if (q.get('tela')) {
    unlockAudio();
    switchScreen(q.get('tela'), { map: q.get('mapa') || 'goias', from: 'menu' });
  }
}
// primeiro toque libera o áudio (regra dos navegadores)
window.addEventListener('pointerdown', () => unlockAudio(), { once: false, passive: true });
window.addEventListener('keydown', () => unlockAudio(), { passive: true });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

boot().catch((e) => {
  console.error(e);
  document.getElementById('erro').textContent = `Erro ao carregar o jogo: ${e.message}`;
});
