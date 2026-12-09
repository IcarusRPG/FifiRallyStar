// Telas: carregando, abertura, título, menu, seleção de mapa, antes da largada, corrida (com pausa),
// resultado (com iniciais), pódio, ranking, opções e créditos.
import { H, PALETTE as P, GAME_TITLE, GAME_SUBTITLE, VERSION } from './config.js';
import { IMG, musicFor } from './assets.js';
import { TRACKS, TRACK_ORDER, SOON, MAP_POS } from './tracks.js';
import { input, nextMenu, nextTap, flushMenus, enableTilt, disableTilt, clearEdges } from './input.js';
import { playMusic, sfx, setVolumes, unlockAudio, hasVoice } from './audio.js';
import { options, progress, setOption, recordFinish, saveGhost, lastInitials, setLastInitials } from './save.js';
import { enviarTempo, buscarTop10, entraNoTop10 } from './ranking.js';
import { Race, autoInput } from './race.js';
import { drawHud, drawTouch, drawControls, layoutTouch, pauseButton, text, panel, fmtTime, drawStarIcon, FONT } from './hud.js';

// ------------------------------------------------------------------ utilidades de desenho
function cover(ctx, img, W, dim = 0) {
  const s = Math.max(W / img.width, H / img.height);
  const w = img.width * s, h = img.height * s;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  ctx.imageSmoothingEnabled = false;
  if (dim) { ctx.fillStyle = `rgba(30,10,36,${dim})`; ctx.fillRect(0, 0, W, H); }
}
function logo(ctx, cx, y, w) {
  const im = IMG.logo;
  const h = (w * im.height) / im.width;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(im, cx - w / 2, y, w, h);
  ctx.imageSmoothingEnabled = false;
  return h;
}
const blink = (t, hz = 1.6) => Math.floor(t * hz * 2) % 2 === 0;
const hit = (r, t) => t && t.x >= r.x && t.x <= r.x + r.w && t.y >= r.y && t.y <= r.y + r.h;

// ------------------------------------------------------------------ menu genérico
class Menu {
  constructor(items, { x, y, w = 220, h = 24, gap = 6, size = 8 } = {}) {
    this.items = items; this.sel = 0; this.x = x; this.y = y; this.w = w; this.h = h; this.gap = gap; this.size = size;
    this.rects = [];
    this.skipHidden();
  }
  visible() { return this.items.filter((i) => !i.hidden?.()); }
  skipHidden() { const v = this.visible(); if (this.sel >= v.length) this.sel = 0; }
  handle(ev, tap) {
    const v = this.visible();
    if (ev === 'up') { this.sel = (this.sel + v.length - 1) % v.length; sfx.click(); }
    if (ev === 'down') { this.sel = (this.sel + 1) % v.length; sfx.click(); }
    const it = v[this.sel];
    if ((ev === 'left' || ev === 'right') && it?.change) { it.change(ev === 'left' ? -1 : 1); sfx.click(); }
    if (ev === 'ok' && it) { sfx.click(); it.action?.(); if (!it.action && it.change) it.change(1); }
    if (tap) {
      this.rects.forEach((r, i) => {
        if (!hit(r, tap)) return;
        this.sel = i;
        const item = v[i];
        if (item.change) {
          // toque na metade esquerda diminui, direita aumenta
          item.change(tap.x < r.x + r.w * 0.35 ? -1 : 1); sfx.click();
        } else { sfx.click(); item.action?.(); }
      });
    }
  }
  draw(ctx, W, t) {
    const v = this.visible();
    this.rects = [];
    const x = this.x ?? (W - this.w) / 2;
    v.forEach((it, i) => {
      const y = this.y + i * (this.h + this.gap);
      const sel = i === this.sel;
      panel(ctx, x, y, this.w, this.h, { fill: sel ? 'rgba(132,57,126,0.95)' : 'rgba(42,21,48,0.85)', border: sel ? P.dourado : P.lilas, cut: 6 });
      const label = typeof it.label === 'function' ? it.label() : it.label;
      if (it.value) {
        text(ctx, label, x + 10, y + this.h / 2, { size: this.size - 1, base: 'middle', color: sel ? '#FFF' : '#E8C8F0' });
        const val = it.value();
        text(ctx, `${it.change ? '◀ ' : ''}${val}${it.change ? ' ▶' : ''}`, x + this.w - 10, y + this.h / 2, { size: this.size - 1, base: 'middle', align: 'right', color: P.dourado });
      } else {
        text(ctx, label, x + this.w / 2, y + this.h / 2, { size: this.size, base: 'middle', align: 'center', color: sel ? '#FFF' : '#E8C8F0' });
      }
      if (sel && blink(t, 2)) text(ctx, '▶', x - 12, y + this.h / 2, { size: 8, base: 'middle', color: P.dourado });
      this.rects.push({ x, y, w: this.w, h: this.h });
    });
  }
}

function backButton(ctx, app) {
  const r = { x: 8 + app.safe.left, y: 8, w: 64, h: 20 };
  panel(ctx, r.x, r.y, r.w, r.h, { cut: 5 });
  text(ctx, '◀ VOLTAR', r.x + r.w / 2, r.y + 10, { size: 6, align: 'center', base: 'middle' });
  return r;
}

// ================================================================== telas
export function createScreens(app) {
  const S = {};

  // --------------------------------------------------------------- carregando
  S.carregando = {
    progress: 0, ready: false, t: 0,
    enter() { this.t = 0; },
    update(dt) {
      this.t += dt;
      if (!this.ready) return;
      const ev = nextMenu(), tap = nextTap();
      if (ev === 'ok' || tap) {
        unlockAudio();
        app.enterFullscreen();
        app.goto('abertura');
      }
    },
    draw(ctx, W) {
      ctx.fillStyle = P.escuro; ctx.fillRect(0, 0, W, H);
      if (IMG.logo) logo(ctx, W / 2, 60, 300);
      const bw = 260, bx = (W - bw) / 2, by = 250;
      panel(ctx, bx, by, bw, 16, { cut: 4 });
      ctx.fillStyle = P.dourado; ctx.fillRect(bx + 4, by + 4, (bw - 8) * this.progress, 8);
      if (this.ready) {
        if (blink(this.t)) text(ctx, input.isTouch || app.touchDevice ? 'TOQUE PARA COMEÇAR' : 'CLIQUE OU APERTE ENTER', W / 2, 290, { size: 10, align: 'center' });
      } else text(ctx, `CARREGANDO ${Math.round(this.progress * 100)}%`, W / 2, 290, { size: 8, align: 'center', color: '#E8C8F0' });
    },
  };

  // --------------------------------------------------------------- abertura (vinheta)
  S.abertura = {
    t: 0,
    enter() { this.t = 0; playMusic('intro', 0.4); },
    update(dt) {
      this.t += dt;
      if (nextMenu() || nextTap() || this.t > 3.2) app.goto('titulo');
    },
    draw(ctx, W) {
      ctx.fillStyle = '#1C0C22'; ctx.fillRect(0, 0, W, H);
      const t = this.t;
      const s = Math.min(1, t / 0.8);
      // estrela Fifi girando e crescendo
      ctx.save();
      ctx.translate(W / 2, 140);
      ctx.rotate((1 - s) * 2.5);
      const r = 20 + 50 * (1 - (1 - s) ** 3);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? r * 0.45 : r;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = P.roxo; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = P.dourado; ctx.stroke();
      ctx.restore();
      if (t > 0.9) {
        ctx.globalAlpha = Math.min(1, (t - 0.9) * 2);
        text(ctx, 'FIFI RALLY TEAM', W / 2, 222, { size: 16, align: 'center', color: '#FFF6EC', outline: 5 });
        text(ctx, 'APRESENTA', W / 2, 248, { size: 8, align: 'center', color: P.dourado });
        ctx.globalAlpha = 1;
      }
    },
  };

  // --------------------------------------------------------------- título
  S.titulo = {
    t: 0,
    enter() { this.t = 0; playMusic('intro'); },
    update(dt) {
      this.t += dt;
      const ev = nextMenu(), tap = nextTap();
      if ((ev === 'ok' || tap) && this.t > 0.3) { unlockAudio(); app.enterFullscreen(); sfx.click(); app.goto('menu'); }
    },
    draw(ctx, W) {
      cover(ctx, IMG.titulo, W);
      const g = ctx.createLinearGradient(0, 0, 0, 140);
      g.addColorStop(0, 'rgba(40,10,50,0.55)'); g.addColorStop(1, 'rgba(40,10,50,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, 140);
      const bob = Math.sin(this.t * 2) * 3;
      logo(ctx, W / 2, 8 + bob, 300);
      if (blink(this.t)) {
        text(ctx, input.isTouch || app.touchDevice ? 'TOQUE PARA COMEÇAR' : 'APERTE ENTER', W / 2, 318, { size: 11, align: 'center', outline: 5 });
      }
      text(ctx, `v${VERSION}`, W - 8 - app.safe.right, H - 12, { size: 5, align: 'right', color: '#FFF6EC' });
    },
  };

  // --------------------------------------------------------------- menu principal
  S.menu = {
    t: 0,
    enter() {
      this.t = 0;
      playMusic('boxfifi');
      this.menu = new Menu([
        { label: 'ESPECIAL LIVRE', action: () => app.goto('mapa') },
        { label: 'RANKING', action: () => app.goto('ranking') },
        { label: 'OPÇÕES', action: () => app.goto('opcoes', { from: 'menu' }) },
        { label: 'CRÉDITOS', action: () => app.goto('creditos') },
      ], { y: 170, w: 230, h: 26, gap: 8, size: 9 });
    },
    update(dt) {
      this.t += dt;
      const ev = nextMenu();
      if (ev === 'back') { app.goto('titulo'); return; }
      this.menu.handle(ev, nextTap());
    },
    draw(ctx, W) {
      cover(ctx, IMG.destaque, W, 0.45);
      logo(ctx, W / 2, 10, 250);
      this.menu.draw(ctx, W, this.t);
      ctx.imageSmoothingEnabled = true;
      const lel = IMG['lelinho-feliz'];
      ctx.drawImage(lel, 18 + app.safe.left, H - 150, (140 * lel.width) / lel.height, 140);
      ctx.imageSmoothingEnabled = false;
    },
  };

  // --------------------------------------------------------------- seleção de mapa
  const BRASIL = [[0.28, 0.12], [0.4, 0.07], [0.5, 0.1], [0.58, 0.08], [0.66, 0.14], [0.72, 0.2], [0.84, 0.27], [0.88, 0.34],
    [0.82, 0.44], [0.78, 0.55], [0.72, 0.66], [0.66, 0.74], [0.6, 0.82], [0.52, 0.9], [0.47, 0.96], [0.42, 0.9], [0.46, 0.8],
    [0.38, 0.74], [0.32, 0.68], [0.3, 0.58], [0.22, 0.52], [0.12, 0.47], [0.08, 0.38], [0.14, 0.3], [0.2, 0.2]];
  S.mapa = {
    t: 0, sel: 0,
    enter() { this.t = 0; playMusic('boxfifi'); this.spots = []; },
    update(dt) {
      this.t += dt;
      const ev = nextMenu(), tap = nextTap();
      if (ev === 'back') { sfx.back(); app.goto('menu'); return; }
      const nT = TRACK_ORDER.length;
      if (ev === 'left' || ev === 'up') { this.sel = (this.sel + nT - 1) % nT; sfx.click(); }
      if (ev === 'right' || ev === 'down') { this.sel = (this.sel + 1) % nT; sfx.click(); }
      const id = TRACK_ORDER[this.sel];
      const unlocked = progress().unlocked[id];
      if (ev === 'ok') { if (unlocked) { sfx.click(); app.goto('prelargada', { map: id }); } else sfx.back(); }
      if (tap) {
        if (hit(this.backR, tap)) { sfx.back(); app.goto('menu'); return; }
        for (const s of this.spots) if (hit(s, tap)) { if (this.sel === s.i && progress().unlocked[s.id]) app.goto('prelargada', { map: s.id }); this.sel = s.i; sfx.click(); }
        if (hit(this.goR, tap) && unlocked) { sfx.click(); app.goto('prelargada', { map: id }); }
      }
    },
    draw(ctx, W) {
      ctx.fillStyle = '#2B1233'; ctx.fillRect(0, 0, W, H);
      // grade de fundo
      ctx.strokeStyle = 'rgba(142,79,140,0.18)'; ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 20) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 20) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke(); }
      text(ctx, 'ESCOLHA A ESPECIAL', W / 2, 12, { size: 11, align: 'center', color: P.dourado, outline: 4 });
      const mx = 30 + app.safe.left, my = 40, mw = 300, mh = 300;
      // Brasil estilizado
      ctx.beginPath();
      BRASIL.forEach(([x, y], i) => (i ? ctx.lineTo(mx + x * mw, my + y * mh) : ctx.moveTo(mx + x * mw, my + y * mh)));
      ctx.closePath();
      ctx.fillStyle = '#00703C'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#F2E500'; ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let i = 0; i < 60; i++) ctx.fillRect(mx + ((i * 97) % mw), my + ((i * 53) % mh), 2, 2);
      this.spots = [];
      for (const s of SOON) {
        const x = mx + s.x * mw, y = my + s.y * mh;
        ctx.fillStyle = 'rgba(40,20,40,0.75)'; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
        drawLock(ctx, x, y);
        text(ctx, s.nome, x, y + 12, { size: 5, align: 'center', color: '#C8B8C8' });
        text(ctx, 'EM BREVE', x, y + 20, { size: 4, align: 'center', color: '#998899' });
      }
      TRACK_ORDER.forEach((id, i) => {
        const pos = MAP_POS[id];
        const x = mx + pos.x * mw, y = my + pos.y * mh;
        const sel = this.sel === i;
        const un = progress().unlocked[id];
        const r = sel ? 12 + Math.sin(this.t * 6) * 2 : 10;
        ctx.fillStyle = un ? (sel ? P.dourado : P.roxo) : '#554455';
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = '#FFF6EC'; ctx.stroke();
        if (!un) drawLock(ctx, x, y);
        text(ctx, TRACKS[id].curto.toUpperCase(), x + 16, y - 4, { size: 7, color: sel ? P.dourado : '#FFF6EC', outline: 3 });
        this.spots.push({ x: x - 22, y: y - 22, w: 44, h: 44, id, i });
      });
      // painel de informações
      const id = TRACK_ORDER[this.sel];
      const tr = TRACKS[id];
      const pr = progress();
      const px = Math.max(mx + mw + 10, W - 280 - app.safe.right), pw = W - px - 12 - app.safe.right;
      panel(ctx, px, 50, pw, 250, { cut: 8 });
      ctx.imageSmoothingEnabled = true;
      const art = tr.art || id;
      ctx.drawImage(IMG[tr.sky || `ceu-${art}`] || IMG[`ceu-${art}`], 0, 120, 1440, 360, px + 6, 56, pw - 12, 70);
      ctx.drawImage(IMG[`serra-${art}`], 0, 120, 1440, 360, px + 6, 56, pw - 12, 70);
      ctx.drawImage(IMG[`vegetacao-${art}`], 0, 120, 1440, 360, px + 6, 56, pw - 12, 70);
      ctx.imageSmoothingEnabled = false;
      text(ctx, tr.nome.toUpperCase(), px + pw / 2, 136, { size: tr.nome.length > 20 ? 6 : 8, align: 'center', color: P.dourado });
      text(ctx, 'MELHOR TEMPO', px + 12, 158, { size: 6, color: '#E8C8F0' });
      text(ctx, fmtTime(pr.best[id]), px + pw - 12, 158, { size: 7, align: 'right' });
      text(ctx, 'ESTRELAS FIFI', px + 12, 178, { size: 6, color: '#E8C8F0' });
      pr.stars[id].forEach((g, i) => drawStarIcon(ctx, px + pw - 50 + i * 18, 181, 7, g));
      text(ctx, tr.desc, px + pw / 2, 200, { size: 5, align: 'center', color: '#C8B8C8' });
      this.goR = { x: px + 20, y: 250, w: pw - 40, h: 34 };
      if (pr.unlocked[id]) {
        panel(ctx, this.goR.x, this.goR.y, this.goR.w, this.goR.h, { fill: P.roxo, border: P.dourado, cut: 6 });
        text(ctx, 'CORRER ▶', px + pw / 2, 267, { size: 10, align: 'center', base: 'middle' });
      } else {
        text(ctx, `COMPLETE ${TRACKS[tr.requires].curto.toUpperCase()}`, px + pw / 2, 258, { size: 7, align: 'center', color: '#FF8A7A' });
        text(ctx, 'PARA LIBERAR', px + pw / 2, 272, { size: 7, align: 'center', color: '#FF8A7A' });
      }
      this.backR = backButton(ctx, app);
    },
  };

  function drawLock(ctx, x, y) {
    ctx.strokeStyle = '#DDD'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y - 2, 3.5, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#DDD'; ctx.fillRect(x - 5, y - 2, 10, 7);
    ctx.fillStyle = '#333'; ctx.fillRect(x - 1, y, 2, 3);
  }

  // --------------------------------------------------------------- antes da largada
  S.prelargada = {
    t: 0,
    enter(params) { this.t = 0; this.map = params.map; playMusic('boxfifi'); },
    update(dt) {
      this.t += dt;
      const ev = nextMenu(), tap = nextTap();
      if (ev === 'back' || hit(this.backR, tap)) { sfx.back(); app.goto('mapa'); return; }
      if ((ev === 'ok' || (tap && !hit(this.backR, tap))) && this.t > 0.3) { sfx.click(); app.goto('corrida', { map: this.map }); }
    },
    draw(ctx, W) {
      cover(ctx, IMG.parque, W, 0.25);
      const tr = TRACKS[this.map];
      const pr = progress();
      const pw = 300, px = (W - pw) / 2;
      panel(ctx, px, 196, pw, 120, { cut: 8 });
      text(ctx, 'PARQUE DE ASSISTÊNCIA', W / 2, 206, { size: 6, align: 'center', color: '#E8C8F0' });
      text(ctx, tr.nome.toUpperCase(), W / 2, 222, { size: tr.nome.length > 20 ? 7 : 10, align: 'center', color: P.dourado });
      text(ctx, 'MELHOR', px + 16, 246, { size: 7, color: '#E8C8F0' });
      text(ctx, fmtTime(pr.best[this.map]), px + pw - 16, 246, { size: 8, align: 'right' });
      text(ctx, 'ESTRELAS', px + 16, 266, { size: 7, color: '#E8C8F0' });
      pr.stars[this.map].forEach((g, i) => drawStarIcon(ctx, px + pw - 56 + i * 20, 269, 8, g));
      if (blink(this.t)) text(ctx, input.isTouch || app.touchDevice ? 'TOQUE PARA LARGAR' : 'ENTER PARA LARGAR', W / 2, 294, { size: 8, align: 'center' });
      this.backR = backButton(ctx, app);
    },
  };

  // --------------------------------------------------------------- corrida
  S.corrida = {
    enter(params) {
      this.map = params.map;
      const o = options();
      this.race = new Race(this.map, {
        manual: o.gearbox === 'manual' && !app.touchDevice,
        easy: o.difficulty === 'facil',
        touch: app.touchDevice || input.isTouch,
        voice: o.voice,
        perf: app.perf,
        best: progress().best[this.map],
      });
      this.paused = false;
      this.pauseMenu = null;
      input.autoAccel = o.autoAccel;
      if (o.touchMode === 'inclinacao') enableTilt(); else disableTilt();
      playMusic(musicFor(TRACKS[this.map].musica));
      flushMenus();
    },
    exit() { this.race?.stop(); disableTilt(); input.touchButtons = []; },
    pause() {
      if (this.paused || this.race.done) return;
      this.paused = true;
      this.pauseMenu = new Menu([
        { label: 'CONTINUAR', action: () => this.resume() },
        { label: 'REINICIAR', action: () => { app.goto('corrida', { map: this.map }); } },
        { label: 'MÚSICA', value: () => volBar(options().music), change: (d) => { setOption('music', clamp01(options().music + d * 0.1)); setVolumes(options().music, options().sfx); } },
        { label: 'EFEITOS', value: () => volBar(options().sfx), change: (d) => { setOption('sfx', clamp01(options().sfx + d * 0.1)); setVolumes(options().music, options().sfx); } },
        { label: 'SAIR', action: () => app.goto('mapa') },
      ], { y: 110, w: 240, h: 24, gap: 6, size: 8 });
    },
    resume() { this.paused = false; flushMenus(); },
    update(dt) {
      const r = this.race;
      if (this.paused) {
        clearEdges();
        const ev = nextMenu();
        if (ev === 'back') { this.resume(); return; }
        this.pauseMenu.handle(ev, nextTap());
        return;
      }
      if (input.pausePressed && r.state !== 'finished') { this.pause(); clearEdges(); return; }
      r.update(dt, app.autopilot ? autoInput(r, app.autopilot) : input);
      clearEdges();
      flushMenus();
      if (r.done) {
        const res = r.result();
        const o = progress();
        const prevBest = o.best[this.map];
        const before = { ...o.unlocked };
        const isRecord = recordFinish(this.map, res.tempo, res.estrelas);
        if (isRecord) saveGhost(this.map, res.ghost);
        res.recorde = isRecord;
        res.prevBest = prevBest;
        res.desbloqueou = TRACK_ORDER.find((id) => !before[id] && o.unlocked[id]) || null;
        app.goto('resultado', res);
      }
    },
    draw(ctx, W) {
      this.race.draw(ctx, W);
      drawHud(ctx, this.race, W, app.safe);
      if (input.isTouch || app.touchDevice) {
        const o = options();
        input.touchButtons = layoutTouch(W, app.safe, app.cssScale, { tilt: o.touchMode === 'inclinacao', autoAccel: o.autoAccel });
      } else {
        // computador: só o botão de pausa, clicável com o mouse
        input.touchButtons = [pauseButton(W)];
        if (options().controlsHint && this.race.state !== 'finished' && !this.paused) {
          drawControls(ctx, this.race, app.safe, { pad: input.usingGamepad, manual: !!this.race.opts.manual });
        }
      }
      // durante a pausa e depois da chegada o botão some (os toques vão para o menu)
      if (this.paused || this.race.state === 'finished') input.touchButtons = [];
      drawTouch(ctx, input.touchButtons, this.race);
      if (this.paused) {
        ctx.fillStyle = 'rgba(20,8,24,0.7)'; ctx.fillRect(0, 0, W, H);
        text(ctx, 'PAUSA', W / 2, 74, { size: 18, align: 'center', color: P.dourado, outline: 6 });
        this.pauseMenu.draw(ctx, W, performance.now() / 1000);
      }
    },
  };

  // --------------------------------------------------------------- resultado
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  S.resultado = {
    t: 0,
    async enter(res) {
      this.t = 0;
      this.res = res;
      this.phase = 'checando';
      this.initials = lastInitials().split('');
      this.cur = 0;
      this.rankPos = null;
      playMusic('boxfifi');
      if (res.recorde) setTimeout(() => sfx.record(), 400);
      const entra = await entraNoTop10(res.mapa, res.tempo);
      this.phase = entra ? 'iniciais' : 'menu';
      this.makeMenu();
    },
    makeMenu() {
      const items = [];
      if (this.res.posicao === 1) items.push({ label: 'VER O PÓDIO', action: () => app.goto('podio', this.res) });
      items.push({ label: 'CORRER DE NOVO', action: () => app.goto('corrida', { map: this.res.mapa }) });
      const next = TRACK_ORDER.find((id) => TRACKS[id].requires === this.res.mapa && progress().unlocked[id]);
      if (next) items.push({ label: `IR PARA ${TRACKS[next].curto.toUpperCase()}`, action: () => app.goto('prelargada', { map: next }) });
      items.push({ label: 'ESCOLHER ESPECIAL', action: () => app.goto('mapa') });
      this.menu = new Menu(items, { x: 20 + app.safe.left, y: 228, w: 250, h: 22, gap: 5, size: 7 });
    },
    async confirmInitials() {
      const nome = this.initials.join('');
      setLastInitials(nome);
      this.rankPos = await enviarTempo(this.res.mapa, nome, this.res.tempo, this.res.estrelas.filter(Boolean).length);
      this.phase = 'menu';
      sfx.record();
    },
    update(dt) {
      this.t += dt;
      const ev = nextMenu(), tap = nextTap();
      if (this.phase === 'iniciais') {
        const ch = (d) => { const i = LETTERS.indexOf(this.initials[this.cur]); this.initials[this.cur] = LETTERS[(i + d + LETTERS.length) % LETTERS.length]; sfx.click(); };
        if (ev === 'up') ch(1);
        if (ev === 'down') ch(-1);
        if (ev === 'left') { this.cur = Math.max(0, this.cur - 1); sfx.click(); }
        if (ev === 'right') { this.cur = Math.min(2, this.cur + 1); sfx.click(); }
        if (ev === 'ok') { if (this.cur < 2) { this.cur++; sfx.click(); } else this.confirmInitials(); }
        if (tap && this.letterR) {
          this.letterR.forEach((r, i) => {
            if (hit(r.up, tap)) { this.cur = i; ch(1); }
            if (hit(r.down, tap)) { this.cur = i; ch(-1); }
            if (hit(r.box, tap)) { this.cur = i; sfx.click(); }
          });
          if (hit(this.okR, tap)) this.confirmInitials();
        }
        return;
      }
      if (this.phase === 'menu' && this.menu) this.menu.handle(ev, tap);
    },
    draw(ctx, W) {
      cover(ctx, IMG.destaque, W, 0.62);
      const res = this.res;
      if (!res) return;
      const L = 20 + app.safe.left;
      text(ctx, 'RESULTADO', L, 14, { size: 14, color: P.dourado, outline: 5 });
      text(ctx, TRACKS[res.mapa].nome.toUpperCase(), L, 36, { size: 6, color: '#E8C8F0' });
      panel(ctx, L, 50, 250, 120, { cut: 8 });
      text(ctx, 'TEMPO', L + 12, 62, { size: 7, color: '#E8C8F0' });
      text(ctx, fmtTime(res.tempo), L + 238, 60, { size: 12, align: 'right' });
      text(ctx, 'POSIÇÃO NA GERAL', L + 12, 88, { size: 7, color: '#E8C8F0' });
      text(ctx, `${res.posicao}º`, L + 238, 85, { size: 12, align: 'right', color: P.dourado });
      text(ctx, 'ESTRELAS', L + 12, 112, { size: 7, color: '#E8C8F0' });
      res.estrelas.forEach((g, i) => drawStarIcon(ctx, L + 196 + i * 18, 115, 7, g));
      if (res.recorde) {
        if (blink(this.t, 3)) text(ctx, 'NOVO RECORDE!', L + 125, 138, { size: 10, align: 'center', color: '#58E06A', outline: 4 });
      } else if (res.prevBest != null) {
        text(ctx, `RECORDE ${fmtTime(res.prevBest)}`, L + 125, 140, { size: 6, align: 'center', color: '#E8C8F0' });
      }
      if (res.desbloqueou) text(ctx, `${TRACKS[res.desbloqueou].curto.toUpperCase()} LIBERADO!`, L + 125, 156, { size: 7, align: 'center', color: P.dourado });
      // classificação geral
      const gx = Math.max(L + 270, W - 250 - app.safe.right), gw = W - gx - 14 - app.safe.right;
      panel(ctx, gx, 14, gw, 330, { cut: 8 });
      text(ctx, 'CLASSIFICAÇÃO GERAL', gx + gw / 2, 22, { size: 6, align: 'center', color: P.dourado });
      res.geral.forEach((g, i) => {
        const y = 38 + i * 15;
        if (g.jogador) { ctx.fillStyle = 'rgba(132,57,126,0.9)'; ctx.fillRect(gx + 4, y - 3, gw - 8, 14); }
        text(ctx, `${String(i + 1).padStart(2, ' ')}`, gx + 10, y, { size: 6, color: g.jogador ? '#FFF' : '#C8B8C8', shadow: false });
        text(ctx, `#${g.numero} ${g.nome}`, gx + 30, y, { size: 6, color: g.jogador ? P.dourado : '#FFF6EC', shadow: false });
        text(ctx, fmtTime(g.tempo), gx + gw - 8, y, { size: 6, align: 'right', color: g.jogador ? '#FFF' : '#C8B8C8', shadow: false });
      });
      // iniciais
      if (this.phase === 'iniciais') {
        panel(ctx, L, 178, 250, 150, { cut: 8, fill: 'rgba(60,24,70,0.95)' });
        text(ctx, 'TOP 10! SUAS INICIAIS:', L + 125, 188, { size: 7, align: 'center', color: P.dourado });
        this.letterR = [];
        for (let i = 0; i < 3; i++) {
          const x = L + 62 + i * 50, y = 230;
          const box = { x: x - 18, y: y - 18, w: 36, h: 36 };
          const up = { x: x - 18, y: y - 44, w: 36, h: 24 };
          const down = { x: x - 18, y: y + 20, w: 36, h: 24 };
          panel(ctx, box.x, box.y, box.w, box.h, { cut: 4, border: i === this.cur ? P.dourado : P.lilas, fill: 'rgba(20,8,24,0.9)' });
          text(ctx, this.initials[i], x, y + 1, { size: 16, align: 'center', base: 'middle', color: i === this.cur && blink(this.t, 3) ? P.dourado : '#FFF' });
          text(ctx, '▲', x, up.y + 12, { size: 9, align: 'center', base: 'middle', color: '#E8C8F0' });
          text(ctx, '▼', x, down.y + 12, { size: 9, align: 'center', base: 'middle', color: '#E8C8F0' });
          this.letterR.push({ box, up, down });
        }
        this.okR = { x: L + 85, y: 292, w: 80, h: 26 };
        panel(ctx, this.okR.x, this.okR.y, this.okR.w, this.okR.h, { cut: 5, fill: P.roxo, border: P.dourado });
        text(ctx, 'OK', this.okR.x + 40, this.okR.y + 13, { size: 9, align: 'center', base: 'middle' });
      } else if (this.phase === 'menu') {
        if (this.rankPos) text(ctx, `${this.rankPos}º NO RANKING!`, L + 125, 212, { size: 7, align: 'center', color: '#58E06A' });
        this.menu.draw(ctx, W, this.t);
      }
    },
  };

  // --------------------------------------------------------------- pódio
  S.podio = {
    t: 0,
    enter(res) { this.t = 0; this.res = res; sfx.finish(); this.confete = Array.from({ length: 70 }, () => ({ x: Math.random(), y: -Math.random(), v: 0.15 + Math.random() * 0.25, c: [P.dourado, P.roxo, '#FFF', P.verde, P.amarelo][Math.floor(Math.random() * 5)] })); },
    update(dt) {
      this.t += dt;
      for (const c of this.confete) { c.y += c.v * dt; if (c.y > 1.05) c.y = -0.05; }
      if ((nextMenu() === 'ok' || nextTap()) && this.t > 0.6) app.goto('mapa');
    },
    draw(ctx, W) {
      cover(ctx, IMG.podio, W);
      for (const c of this.confete) { ctx.fillStyle = c.c; ctx.fillRect(c.x * W, c.y * H, 4, 6); }
      text(ctx, 'VITÓRIA DA FIFI!', W / 2, 16, { size: 16, align: 'center', color: P.dourado, outline: 6 });
      text(ctx, `${TRACKS[this.res.mapa].curto.toUpperCase()} · ${fmtTime(this.res.tempo)}`, W / 2, 40, { size: 8, align: 'center', outline: 4 });
      ctx.imageSmoothingEnabled = true;
      const im = IMG['lelinho-comemorando'];
      ctx.drawImage(im, 24 + app.safe.left, H - 190, (180 * im.width) / im.height, 180);
      ctx.imageSmoothingEnabled = false;
      if (blink(this.t)) text(ctx, 'TOQUE PARA CONTINUAR', W / 2, H - 22, { size: 7, align: 'center', outline: 4 });
    },
  };

  // --------------------------------------------------------------- ranking
  S.ranking = {
    t: 0, tab: 0, list: [],
    enter() { this.t = 0; this.load(); },
    async load() { this.list = await buscarTop10(TRACK_ORDER[this.tab]); },
    update(dt) {
      this.t += dt;
      const ev = nextMenu(), tap = nextTap();
      if (ev === 'back' || hit(this.backR, tap)) { sfx.back(); app.goto('menu'); return; }
      const nT = TRACK_ORDER.length;
      if (ev === 'left') { this.tab = (this.tab + nT - 1) % nT; sfx.click(); this.load(); }
      if (ev === 'right' || ev === 'ok') { this.tab = (this.tab + 1) % nT; sfx.click(); this.load(); }
      if (tap && this.tabR) this.tabR.forEach((r, i) => { if (hit(r, tap) && this.tab !== i) { this.tab = i; sfx.click(); this.load(); } });
    },
    draw(ctx, W) {
      cover(ctx, IMG.destaque, W, 0.7);
      text(ctx, 'RANKING', W / 2, 12, { size: 14, align: 'center', color: P.dourado, outline: 5 });
      this.tabR = [];
      const tw = Math.min(148, Math.floor((W - 40 - app.safe.left - app.safe.right) / TRACK_ORDER.length) - 4);
      const tx0 = W / 2 - (TRACK_ORDER.length * (tw + 4) - 4) / 2;
      TRACK_ORDER.forEach((id, i) => {
        const r = { x: tx0 + i * (tw + 4), y: 38, w: tw, h: 22 };
        panel(ctx, r.x, r.y, r.w, r.h, { cut: 5, fill: i === this.tab ? P.roxo : 'rgba(42,21,48,0.85)', border: i === this.tab ? P.dourado : P.lilas });
        text(ctx, TRACKS[id].curto.toUpperCase(), r.x + r.w / 2, r.y + 11, { size: tw < 120 ? 6 : 8, align: 'center', base: 'middle' });
        this.tabR.push(r);
      });
      const px = W / 2 - 150, pw = 300;
      panel(ctx, px, 68, pw, 270, { cut: 8 });
      if (!this.list.length) text(ctx, 'NINGUÉM CORREU AINDA', W / 2, 190, { size: 7, align: 'center', color: '#C8B8C8' });
      this.list.forEach((e, i) => {
        const y = 80 + i * 25;
        const col = i === 0 ? P.dourado : i < 3 ? '#FFF6EC' : '#C8B8C8';
        text(ctx, `${i + 1}º`, px + 16, y, { size: 8, color: col });
        text(ctx, e.nome, px + 66, y, { size: 8, color: col });
        for (let s = 0; s < 3; s++) drawStarIcon(ctx, px + 140 + s * 12, y + 4, 4.5, s < (e.estrelas || 0));
        text(ctx, fmtTime(e.tempo), px + pw - 14, y, { size: 8, align: 'right', color: col });
      });
      this.backR = backButton(ctx, app);
    },
  };

  // --------------------------------------------------------------- opções
  S.opcoes = {
    t: 0,
    enter(params) {
      this.t = 0;
      this.from = params?.from || 'menu';
      const o = options;
      const tog = (k, a, b) => () => setOption(k, o()[k] === a ? b : a);
      this.menu = new Menu([
        { label: 'MÚSICA', value: () => volBar(o().music), change: (d) => { setOption('music', clamp01(o().music + d * 0.1)); setVolumes(o().music, o().sfx); } },
        { label: 'EFEITOS', value: () => volBar(o().sfx), change: (d) => { setOption('sfx', clamp01(o().sfx + d * 0.1)); setVolumes(o().music, o().sfx); sfx.click(); } },
        { label: 'VOZ DO NAVEGADOR', value: () => (o().voice ? (hasVoice() ? 'LIGADA' : 'SEM VOZ PT') : 'DESLIGADA'), change: tog('voice', true, false) },
        { label: 'CONTROLE NO CELULAR', value: () => (o().touchMode === 'botoes' ? 'BOTÕES' : 'INCLINAÇÃO'), change: () => { const v = o().touchMode === 'botoes' ? 'inclinacao' : 'botoes'; setOption('touchMode', v); if (v === 'inclinacao') enableTilt().then((ok) => { if (!ok) setOption('touchMode', 'botoes'); disableTilt(); }); } },
        { label: 'ACELERADOR', value: () => (o().autoAccel ? 'AUTOMÁTICO' : 'BOTÃO'), change: tog('autoAccel', true, false) },
        { label: 'CÂMBIO', value: () => (o().gearbox === 'auto' ? 'AUTOMÁTICO' : 'MANUAL'), change: tog('gearbox', 'auto', 'manual'), hidden: () => app.touchDevice },
        { label: 'DIFICULDADE', value: () => (o().difficulty === 'facil' ? 'FÁCIL' : 'NORMAL'), change: tog('difficulty', 'normal', 'facil') },
        { label: 'LEGENDA DE CONTROLES', value: () => (o().controlsHint ? 'LIGADA' : 'DESLIGADA'), change: tog('controlsHint', true, false), hidden: () => app.touchDevice },
        { label: 'VOLTAR', action: () => app.goto(this.from) },
      ], { y: 50, w: 380, h: 26, gap: 6, size: 8 });
    },
    update(dt) {
      this.t += dt;
      const ev = nextMenu(), tap = nextTap();
      if (ev === 'back') { sfx.back(); app.goto(this.from); return; }
      this.menu.handle(ev, tap);
    },
    draw(ctx, W) {
      cover(ctx, IMG.parque, W, 0.7);
      text(ctx, 'OPÇÕES', W / 2, 14, { size: 14, align: 'center', color: P.dourado, outline: 5 });
      this.menu.draw(ctx, W, this.t);
      const sel = this.menu.visible()[this.menu.sel];
      const hint = {
        'DIFICULDADE': 'Fácil: menos força nas curvas e freio automático antes de batidas.',
        'CÂMBIO': 'Manual: A/S ou LB/RB trocam marcha. Dá ~3% a mais de velocidade final.',
        'CONTROLE NO CELULAR': 'Inclinação: vire o celular como um volante.',
        'ACELERADOR': 'Automático: o carro acelera sozinho; você só freia.',
        'VOZ DO NAVEGADOR': 'O copiloto fala as notas ("Esquerda três", "Crista!").',
        'LEGENDA DE CONTROLES': 'Mostra na corrida as teclas (ou botões do controle) de cada comando.',
      }[sel?.label];
      if (hint) text(ctx, hint, W / 2, H - 20, { size: 5, align: 'center', color: '#E8C8F0', font: FONT });
    },
  };

  // --------------------------------------------------------------- créditos
  S.creditos = {
    t: 0,
    enter() { this.t = 0; },
    update(dt) {
      this.t += dt;
      const ev = nextMenu(), tap = nextTap();
      if (ev || tap) { sfx.back(); app.goto('menu'); }
    },
    draw(ctx, W) {
      cover(ctx, IMG.podio, W, 0.72);
      logo(ctx, W / 2, 10, 200);
      const lines = [
        ['FIFI RALLY TEAM', P.dourado, 10],
        ['', '', 6],
        ['PILOTO', '#E8C8F0', 6], ['Lélio Jr. (Lelinho)', '#FFF6EC', 8],
        ['', '', 4],
        ['CARRO', '#E8C8F0', 6], ['Century CR7 · nº 321', '#FFF6EC', 8],
        ['', '', 4],
        ['DESENVOLVIDO POR', '#E8C8F0', 6], ['Adam Calaça', '#FFF6EC', 8],
        ['', '', 4],
        ['Fontes: Press Start 2P e Silkscreen (OFL)', '#C8B8C8', 5],
      ];
      let y = 118;
      for (const [s, c, sz] of lines) { if (s) text(ctx, s, W / 2, y, { size: sz, align: 'center', color: c }); y += sz + 8; }
      text(ctx, `${GAME_TITLE} — ${GAME_SUBTITLE} · v${VERSION}`, W / 2, H - 16, { size: 5, align: 'center', color: '#998899' });
    },
  };

  return S;
}

const clamp01 = (v) => Math.round(Math.max(0, Math.min(1, v)) * 10) / 10;
const volBar = (v) => '■'.repeat(Math.round(v * 10)) + '□'.repeat(10 - Math.round(v * 10));
