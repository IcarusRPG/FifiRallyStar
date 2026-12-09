// HUD da corrida (desenhado em código para números nítidos) e botões de toque.
import { H, PHYS, PALETTE as P } from './config.js';
import { IMG } from './assets.js';
import { starPath, clamp } from './road.js';
import { input } from './input.js';

export const FONT = 'PressStart2P, monospace';
export const FONT2 = 'Silkscreen, PressStart2P, monospace';

export function fmtTime(t, ms = true) {
  if (t == null || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60), s = Math.floor(t % 60), mm = Math.floor((t * 1000) % 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${ms ? '.' + String(mm).padStart(3, '0') : ''}`;
}

export function text(ctx, s, x, y, { size = 8, color = P.branco, align = 'left', base = 'top', font = FONT, shadow = true, outline = 0 } = {}) {
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = base;
  if (outline) {
    ctx.lineWidth = outline; ctx.strokeStyle = P.escuro; ctx.lineJoin = 'round';
    ctx.strokeText(s, x, y);
  } else if (shadow) {
    ctx.fillStyle = 'rgba(20,8,24,0.85)';
    ctx.fillText(s, x + 1, y + 1);
  }
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

export function panel(ctx, x, y, w, h, { fill = 'rgba(42,21,48,0.82)', border = P.lilas, cut = 5 } = {}) {
  ctx.beginPath();
  ctx.moveTo(x + cut, y); ctx.lineTo(x + w - cut, y); ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h - cut); ctx.lineTo(x + w - cut, y + h); ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut); ctx.lineTo(x, y + cut); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = border; ctx.stroke();
}

export function drawStarIcon(ctx, x, y, r, full) {
  starPath(ctx, x, y, r);
  ctx.fillStyle = full ? P.dourado : 'rgba(60,30,66,0.9)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = full ? '#8A5A10' : P.lilas;
  ctx.stroke();
  if (full) {
    ctx.fillStyle = 'rgba(255,250,200,0.8)';
    ctx.fillRect(Math.round(x - r * 0.35), Math.round(y - r * 0.35), Math.max(1, Math.round(r * 0.3)), Math.max(1, Math.round(r * 0.3)));
  }
}

// ------------------------------------------------------------------------- HUD
export function drawHud(ctx, race, W, safe) {
  const p = race.player;
  const L = 6 + safe.left, R = W - 6 - safe.right, T = 5;

  // --- velocímetro em arco (superior esquerdo)
  const cx = L + 46, cy = T + 46, rad = 38;
  panel(ctx, L, T, 92, 58, { cut: 8 });
  const a0 = Math.PI * 1.0, a1 = Math.PI * 2.0;
  const segs = 18;
  const kmh = p.kmh;
  const frac = clamp(kmh / 240, 0, 1);
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 0.8) / segs;
    const col = t0 < 0.45 ? '#3DBA4E' : t0 < 0.62 ? '#F2E500' : t0 < 0.75 ? '#F08A24' : '#C54BD8';
    ctx.beginPath();
    ctx.arc(cx, cy, rad, a0 + (a1 - a0) * t0, a0 + (a1 - a0) * t1);
    ctx.arc(cx, cy, rad - 8, a0 + (a1 - a0) * t1, a0 + (a1 - a0) * t0, true);
    ctx.closePath();
    ctx.fillStyle = t0 <= frac ? col : 'rgba(255,255,255,0.12)';
    ctx.fill();
  }
  const na = a0 + (a1 - a0) * frac;
  ctx.strokeStyle = '#FF5A3A'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (rad - 4), cy + Math.sin(na) * (rad - 4)); ctx.stroke();
  text(ctx, String(Math.round(kmh)), cx, cy - 20, { size: 12, align: 'center' });
  text(ctx, 'km/h', cx - 6, cy - 6, { size: 5, align: 'center', color: '#E8C8F0' });
  text(ctx, `${race.opts.manual ? 'M' : 'A'}${p.gear}`, cx + 22, cy - 6, { size: 6, align: 'center', color: P.dourado });

  // --- estrelas de turbo
  panel(ctx, L, T + 61, 92, 22, { cut: 5 });
  text(ctx, 'TURBO', L + 5, T + 69, { size: 5, color: '#E8C8F0' });
  for (let i = 0; i < PHYS.turboCharges; i++) {
    const full = i < p.turbo.charges;
    drawStarIcon(ctx, L + 46 + i * 15, T + 72, 6, full);
  }
  if (p.turbo.time > 0) {
    ctx.fillStyle = P.amarelo;
    ctx.fillRect(L + 4, T + 78, 84 * (p.turbo.time / PHYS.turboTime), 2);
  }

  // --- nota do navegador + retrato do Lelinho (topo central)
  const midX = W / 2;
  const portrait = IMG[`retrato-${race.portraitName()}`];
  const note = race.note;
  const boxW = 112;
  panel(ctx, midX - boxW / 2, T, boxW, 50, { cut: 6 });
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(portrait, midX - boxW / 2 + 4, T + 4, 42, 42);
  ctx.imageSmoothingEnabled = false;
  if (note) {
    const age = race.clock - race.noteShownAt;
    const blink = age < 0.6 && Math.floor(age * 10) % 2 === 0;
    let icon;
    if (note.kind === 'curva') icon = IMG[`nota-${note.dir}${note.n}`];
    else icon = IMG[`alerta-${note.alerta}`];
    if (!blink) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(icon, midX + 4, T + 4, 42 * icon.width / icon.height, 42);
      ctx.imageSmoothingEnabled = false;
    }
  } else {
    text(ctx, '...', midX + 26, T + 20, { size: 8, align: 'center', color: '#B98FC0' });
  }

  // --- cronômetro + diferença (superior direito)
  const tw = 132;
  panel(ctx, R - tw, T, tw, 34, { cut: 6 });
  const shown = race.finishTime ?? race.time;
  text(ctx, fmtTime(shown), R - tw / 2, T + 6, { size: 10, align: 'center' });
  const best = race.opts.best;
  if (best != null && race.ghost) {
    // diferença para o melhor tempo pela posição do fantasma
    const k = Math.floor(race.time / 0.1);
    const g = race.ghost[Math.min(k, race.ghost.length - 1)];
    if (g && race.state !== 'countdown') {
      let diff = null;
      // quanto tempo o fantasma levou até a posição atual do jogador
      const pz = p.worldZ;
      let lo = 0, hi = race.ghost.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (race.ghost[m][0] < pz) lo = m + 1; else hi = m; }
      if (race.ghost[lo][0] >= pz) diff = race.time - lo * 0.1;
      if (diff != null) {
        const s = (diff >= 0 ? '+' : '-') + Math.abs(diff).toFixed(2);
        text(ctx, s, R - tw / 2, T + 21, { size: 7, align: 'center', color: diff > 0 ? '#FF6B5A' : '#58E06A' });
      }
    }
  } else {
    text(ctx, best != null ? `MELHOR ${fmtTime(best)}` : 'SEM RECORDE', R - tw / 2, T + 22, { size: 5, align: 'center', color: P.dourado });
  }

  // --- minimapa + posição
  const mw = 74, mh = 62, mx = R - mw, my = T + 38;
  panel(ctx, mx, my, mw, mh, { cut: 6 });
  const pts = race.track.minimap;
  const sc = 50;
  const ox = mx + mw / 2, oy = my + mh / 2 + 2;
  ctx.strokeStyle = 'rgba(255,246,236,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath();
  pts.forEach(([x, z], i) => { const X = ox + x * sc, Y = oy - z * sc; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
  ctx.stroke();
  const at = (wz) => {
    const prog = clamp((wz / 200 - race.track.startSeg) / (race.track.finishSeg - race.track.startSeg), 0, 1);
    const [x, z] = pts[Math.min(pts.length - 1, Math.floor(prog * (pts.length - 1)))];
    return [ox + x * sc, oy - z * sc];
  };
  const [fx, fz] = at(race.track.finishZ);
  ctx.fillStyle = '#FFF'; ctx.fillRect(fx - 3, fz - 3, 6, 6); ctx.fillStyle = '#111'; ctx.fillRect(fx - 3, fz - 3, 3, 3); ctx.fillRect(fx, fz, 3, 3);
  for (const r of race.rivals) {
    if (r.z > race.track.finishZ) continue;
    const [x, y] = at(r.z);
    ctx.fillStyle = '#FFF'; ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4);
  }
  const [px, py] = at(p.worldZ);
  ctx.fillStyle = P.escuro; ctx.fillRect(Math.round(px) - 4, Math.round(py) - 4, 8, 8);
  ctx.fillStyle = '#D35BD0'; ctx.fillRect(Math.round(px) - 3, Math.round(py) - 3, 6, 6);
  const pos = race.state === 'finished' ? race.result().posicao : race.livePos;
  panel(ctx, mx - 40, my, 36, 26, { cut: 5 });
  text(ctx, pos ? `${pos}º` : '--', mx - 22, my + 6, { size: pos >= 10 ? 8 : 10, align: 'center', color: P.dourado });
  text(ctx, 'GERAL', mx - 22, my + 18, { size: 4, align: 'center', color: '#E8C8F0', font: FONT });

  // --- mensagens (ultrapassagem, estrela)
  let my2 = 64;
  for (const m of race.messages) {
    const a = Math.min(1, m.t * 2);
    ctx.globalAlpha = a;
    text(ctx, m.text, W / 2, my2 + (1 - a) * -6, { size: 10, align: 'center', color: m.color, outline: 4 });
    ctx.globalAlpha = 1;
    my2 += 16;
  }
  if (p.autoBraking) text(ctx, 'FREIO AUTOMÁTICO', W / 2, 112, { size: 6, align: 'center', color: P.amarelo, outline: 3 });

  // --- contagem regressiva / VAI!
  if (race.state === 'countdown' && race.cd < 3.05) {
    const n = Math.ceil(race.cd);
    const f = race.cd - Math.floor(race.cd);
    text(ctx, String(n), W / 2, H * 0.36, { size: 34 + f * 12, align: 'center', base: 'middle', color: P.dourado, outline: 8 });
  } else if (race.state === 'countdown') {
    text(ctx, 'PREPARAR...', W / 2, H * 0.36, { size: 14, align: 'center', base: 'middle', outline: 6 });
  }
  if (race.goBanner > 0) {
    text(ctx, 'VAI!', W / 2, H * 0.36, { size: 40, align: 'center', base: 'middle', color: '#58E06A', outline: 8 });
  }
  if (race.state === 'finished') {
    text(ctx, 'CHEGADA!', W / 2, H * 0.36, { size: 24, align: 'center', base: 'middle', color: P.dourado, outline: 7 });
  }
}

// ---------------------------------------------------------------- botões de toque
export function layoutTouch(W, safe, cssScale, opts) {
  const r = Math.max(30, 40 / cssScale); // raio: diâmetro ≥ ~72 px reais
  const by = H - r - 10 - safe.bottom;
  const L = 14 + safe.left + r, R = W - 14 - safe.right - r;
  const btns = [];
  if (!opts.tilt) {
    btns.push({ id: 'esq', x: L, y: by, r, label: '◀' });
    btns.push({ id: 'dir', x: L + r * 2 + 14, y: by, r, label: '▶' });
  }
  btns.push({ id: 'freio', x: R, y: by, r, label: 'FREIO' });
  btns.push({ id: 'turbo', x: R - r * 0.6, y: by - r * 2 - 10, r: r * 0.85, label: 'TURBO' });
  if (!opts.autoAccel) btns.push({ id: 'acel', x: R - r * 2 - 14, y: by, r, label: 'ACEL' });
  btns.push(pauseButton(W));
  return btns;
}

/**
 * Legenda de controles no canto inferior esquerdo (computador e controle).
 * As teclas acendem enquanto estão apertadas. Câmbio só aparece no manual.
 */
export function drawControls(ctx, race, safe, { pad, manual }) {
  const pl = race.player;
  const rows = pad
    ? [
        [['A', 'RT'], 'ACELERAR', input.accel > 0],
        [['B', 'LT'], 'FREAR', input.brake > 0],
        [['◀', '▶'], 'VIRAR', input.steer !== 0],
        [['Y'], 'TURBO', pl.turbo.time > 0],
        manual && [['LB', 'RB'], 'MARCHA – / +', false],
        [['START'], 'PAUSA', false],
      ]
    : [
        [['↑', 'X'], 'ACELERAR', input.accel > 0],
        [['↓', 'Z'], 'FREAR', input.brake > 0],
        [['←', '→'], 'VIRAR', input.steer !== 0],
        [['ESPAÇO'], 'TURBO', pl.turbo.time > 0],
        manual && [['A', 'S'], 'MARCHA – / +', false],
        [['ESC', 'P'], 'PAUSA', false],
      ];
  const list = rows.filter(Boolean);
  const rh = 13, x0 = 8 + safe.left, y0 = H - 8 - safe.bottom - list.length * rh;
  ctx.save();
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = 'rgba(20,8,24,0.62)';
  ctx.beginPath(); ctx.roundRect(x0 - 4, y0 - 4, 122, list.length * rh + 6, 4); ctx.fill();
  ctx.globalAlpha = 1;
  list.forEach(([caps, label, on], i) => {
    const y = y0 + i * rh;
    let x = x0;
    for (const c of caps) {
      ctx.font = `5px ${FONT}`;
      const w = Math.max(11, Math.ceil(ctx.measureText(c).width) + 6);
      ctx.fillStyle = on ? P.dourado : '#FFF6EC';
      ctx.beginPath(); ctx.roundRect(x, y, w, 10, 2); ctx.fill();
      ctx.fillStyle = 'rgba(20,8,24,0.35)'; ctx.fillRect(x + 1, y + 8, w - 2, 2);
      text(ctx, c, x + w / 2, y + 5, { size: 5, align: 'center', base: 'middle', color: P.escuro, shadow: false });
      x += w + 2;
    }
    text(ctx, label, Math.max(x + 3, x0 + 46), y + 5, { size: 5, base: 'middle', color: on ? P.dourado : '#E8C8F0' });
  });
  ctx.restore();
}

/** Botão de pausa ao lado do painel do navegador (toque, mouse e celular). */
export function pauseButton(W) {
  return { id: 'pausa', x: W / 2 + 56 + 22, y: 22, r: 14, label: 'II' };
}

export function drawTouch(ctx, btns, race) {
  for (const b of btns) {
    const held = input.touchHeld.has(b.id);
    ctx.globalAlpha = b.id === 'pausa' ? (held ? 1 : 0.88) : held ? 0.75 : 0.42;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = b.id === 'turbo' ? '#B8862A' : b.id === 'freio' ? '#7A2A2A' : P.roxo;
    ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#FFF6EC'; ctx.stroke();
    ctx.globalAlpha = held ? 1 : 0.8;
    if (b.id === 'esq' || b.id === 'dir') {
      const s = b.id === 'esq' ? -1 : 1;
      ctx.fillStyle = '#FFF6EC';
      ctx.beginPath();
      ctx.moveTo(b.x + s * b.r * 0.42, b.y);
      ctx.lineTo(b.x - s * b.r * 0.28, b.y - b.r * 0.4);
      ctx.lineTo(b.x - s * b.r * 0.28, b.y + b.r * 0.4);
      ctx.closePath(); ctx.fill();
    } else if (b.id === 'turbo') {
      drawStarIcon(ctx, b.x, b.y - 4, b.r * 0.38, race ? race.player.turbo.charges > 0 : true);
      text(ctx, 'TURBO', b.x, b.y + b.r * 0.42, { size: 5, align: 'center', base: 'middle', shadow: false });
    } else if (b.id === 'pausa') {
      // duas barras verticais (ícone de pausa)
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#FFF6EC';
      const bw = Math.max(2, b.r * 0.22), bh = b.r * 0.9;
      ctx.fillRect(Math.round(b.x - bw * 1.6), Math.round(b.y - bh / 2), Math.round(bw), Math.round(bh));
      ctx.fillRect(Math.round(b.x + bw * 0.6), Math.round(b.y - bh / 2), Math.round(bw), Math.round(bh));
    } else {
      text(ctx, b.label, b.x, b.y, { size: 6, align: 'center', base: 'middle', shadow: false });
    }
  }
  ctx.globalAlpha = 1;
}
