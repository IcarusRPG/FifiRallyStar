// Estrada pseudo-3D: construção do traçado em segmentos e desenho (fundo, pista e objetos).
import { H, ROAD, PHYS, CAR_FLAT } from './config.js';
import { IMG } from './assets.js';
import { OBJECTS } from './tracks.js';

const { segLen, halfWidth: RW, rumbleLen, camDepth, projX } = ROAD;

// ------------------------------------------------------------- utilidades
export function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const easeIn = (t) => t * t;
const easeOut = (t) => 1 - (1 - t) * (1 - t);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const curveFromNote = (c) => (c === 0 ? 0 : Math.sign(c) * (7 - Math.abs(c)));

// ------------------------------------------------------------- construção
export function buildTrack(def) {
  const rng = mulberry32(def.seed);
  const art = def.art || def.id; // a variante com chuva usa a arte do mapa original
  const objs = OBJECTS[art];
  const segs = [];
  const notes = [];
  const jumps = new Set();
  const stars = [];
  let y = 0;
  let startSeg = 10;
  let finishSeg = 0;
  const lastOnSide = { '-1': null, '1': null };
  let animalSide = 1, animalKind = 0;

  const addSprite = (seg, key, x, flip = false, extra = {}) => {
    const base = key.replace(/-esq$/, '');
    const o = objs[base];
    const img = IMG[`${art}-${key}`];
    const h = o.h;
    const w = h * img.width / img.height;
    // objetos largos (porteira, guarda-corpo, jacaré): x é a borda de dentro, não o centro
    if (o.edge) x = Math.sign(x) * (Math.abs(x) + w / 2 / RW);
    seg.sprites.push({ img, x, w, h, hit: o.hit ? (w * o.hit / 2) / RW : 0, slow: !!o.slow, key: base, flip, animal: o.animal, ...extra });
  };

  for (const sec0 of def.sections) {
    // escala de comprimento do mapa (não mexe nas cristas: elas dependem da inclinação)
    const sec = sec0.ease ? sec0 : { ...sec0, n: Math.round(sec0.n * (def.scale || 1)) };
    const start = segs.length;
    const cMag = curveFromNote(sec.c || 0);
    const hill = sec.hill || 0;
    const ease = sec.ease === 'in' ? easeIn : sec.ease === 'out' ? easeOut : easeInOut;
    const y0 = y;
    const rollK = Math.max(1, Math.round(sec.n / 260));
    for (let i = 0; i < sec.n; i++) {
      const t1 = (i + 1) / sec.n;
      const tm = (i + 0.5) / sec.n;
      const k = Math.min(1, tm / 0.22, (1 - tm) / 0.22);
      const roll = sec.roll ? sec.roll * Math.sin(Math.PI * 2 * rollK * t1) : 0;
      const y2 = y0 + hill * ease(t1) + roll;
      const idx = segs.length;
      segs.push({
        index: idx,
        p1: { world: { x: 0, y, z: idx * segLen }, camera: {}, screen: {} },
        p2: { world: { x: 0, y: y2, z: (idx + 1) * segLen }, camera: {}, screen: {} },
        curve: cMag * easeInOut(k),
        surface: sec.s || def.piso,
        dark: Math.floor(idx / rumbleLen) % 2,
        sprites: [], cars: [], clip: 0, star: null, arch: null,
      });
      y = y2;
    }
    const end = segs.length;
    // notas do navegador
    if (sec.alert) notes.push({ seg: start, kind: 'alerta', alerta: sec.alert });
    if (sec.c) notes.push({ seg: start + (sec.alert ? 12 : 0), kind: 'curva', dir: sec.c < 0 ? 'esq' : 'dir', n: Math.abs(sec.c) });
    if (sec.jump) jumps.add(start);
    if (sec.start) startSeg = start + 30;
    if (sec.finish) finishSeg = start + 70;
    if (sec.star) {
      const sx = (sec.star === 'L' ? -1 : 1) * 1.05;
      stars.push({ seg: start + Math.floor(sec.n / 2), x: sx, got: false });
    }
    // objetos da beira
    const dens = (sec.dens ?? 0.11) * 0.75;
    const kinds = sec.deco || [];
    const total = kinds.reduce((a, [, w]) => a + w, 0);
    const pick = (side) => {
      for (let tries = 0; tries < 5; tries++) {
        let r = rng() * total;
        for (const [nm, w] of kinds) {
          if ((r -= w) <= 0) {
            if (nm !== lastOnSide[side] || kinds.length === 1 || tries === 4) { lastOnSide[side] = nm; return nm; }
            break;
          }
        }
      }
      return kinds[0][0];
    };
    for (let i = start; i < end; i++) {
      for (const side of [-1, 1]) {
        if (kinds.length && rng() < dens) addSprite(segs[i], pick(side), side * (1.5 + rng() * 2.4));
        if (kinds.length && rng() < dens * 0.4) addSprite(segs[i], pick(side), side * (4.5 + rng() * 4));
      }
      if (sec.fence && (i - start) % (def.fenceStep || 8) === 0) {
        const fx = def.fenceX || 1.25;
        addSprite(segs[i], def.fence, -fx); addSprite(segs[i], def.fence, fx);
      }
      // ponte: guarda-corpos bem colados à pista, dos dois lados
      if (sec.bridge && (i - start) % 3 === 0) {
        addSprite(segs[i], 'guarda-corpo', -1.06); addSprite(segs[i], 'guarda-corpo', 1.06);
      }
      // bichos na beira da pista (tuiuiús e jacarés), alternando o lado
      if (sec.animals && (i - start) % 13 === 5) {
        // alterna lado e bicho na maior parte das vezes, para não repetir o mesmo lado a lado
        animalSide = rng() < 0.75 ? -animalSide : animalSide;
        animalKind = rng() < 0.7 ? 1 - animalKind : animalKind;
        addSprite(segs[i], animalKind ? 'tuiuiu' : 'jacare', animalSide * (1.2 + rng() * 0.35), animalSide < 0);
      }
    }
    if (sec.signs && sec.c) {
      const out = sec.c > 0 ? -1 : 1; // lado de fora da curva
      const key = sec.c > 0 ? 'placa-curva' : 'placa-curva-esq';
      for (const off of [-30, -18, -6, 10]) {
        const s = start + off;
        if (s >= 0 && s < end) addSprite(segs[s], key, out * 1.35);
      }
    }
    if (sec.exit && sec.c) {
      const out = sec.c > 0 ? -1 : 1;
      for (let i = Math.floor(start + sec.n * 0.55); i < end + 50; i += 7) {
        if (segs[i]) addSprite(segs[i], sec.exit, out * (1.3 + rng() * 0.4));
      if (objs[sec.exit]?.edge) i += 10; // porteiras: mais espaçadas
      }
    }
  }
  // cauda reta depois do fim, para a câmera nunca ver o vazio
  for (let i = 0; i < ROAD.drawDist + 60; i++) {
    const idx = segs.length;
    segs.push({
      index: idx,
      p1: { world: { x: 0, y, z: idx * segLen }, camera: {}, screen: {} },
      p2: { world: { x: 0, y, z: (idx + 1) * segLen }, camera: {}, screen: {} },
      curve: 0, surface: def.piso, dark: Math.floor(idx / rumbleLen) % 2,
      sprites: [], cars: [], clip: 0, star: null, arch: null,
    });
  }
  // nada de objeto em cima da linha de largada/chegada
  for (const s of [startSeg, finishSeg]) for (let i = s - 3; i <= s + 3; i++) segs[i].sprites = segs[i].sprites.filter((sp) => Math.abs(sp.x) > 1.6);
  segs[startSeg].arch = 'largada';
  segs[finishSeg].arch = 'chegada';
  for (const st of stars) segs[st.seg].star = st;

  // minimapa: integra a direção pelas curvas
  const pts = [];
  let hd = 0, px = 0, pz = 0;
  for (let i = startSeg; i <= finishSeg; i++) {
    hd += segs[i].curve * 0.0016;
    px += Math.sin(hd); pz += Math.cos(hd);
    if ((i - startSeg) % 8 === 0) pts.push([px, pz]);
  }
  notes.sort((a, b) => a.seg - b.seg);
  return {
    def, segs, notes, jumps, stars, startSeg, finishSeg,
    startZ: startSeg * segLen - ROAD.playerZ - segLen * 22,
    finishZ: finishSeg * segLen,
    length: (finishSeg - startSeg) * segLen,
    minimap: normalizeMinimap(pts),
  };
}

function normalizeMinimap(pts) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const s = 1 / Math.max(x1 - x0, z1 - z0, 1);
  return pts.map(([x, z]) => [(x - (x0 + x1) / 2) * s, (z - (z0 + z1) / 2) * s]);
}

export function findSegment(track, z) {
  const i = clamp(Math.floor(z / segLen), 0, track.segs.length - 1);
  return track.segs[i];
}

// ------------------------------------------------------------- projeção
function project(p, camX, camY, camZ, W, depth) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = (p.world.y || 0) - camY;
  p.camera.z = (p.world.z || 0) - camZ;
  p.screen.scale = depth / p.camera.z;
  p.screen.x = W / 2 + p.screen.scale * p.camera.x * projX;
  p.screen.y = ROAD.horizon - p.screen.scale * p.camera.y * ROAD.projY;
  p.screen.w = p.screen.scale * RW * projX;
}

// ------------------------------------------------------------- desenho
function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function drawLayer(ctx, img, W, offset, yBottom, extraY) {
  const w = img.width / 2, h = img.height / 2; // imagens em 2x
  let x = -(((offset % 1) + 1) % 1) * w;
  const y = yBottom - h + extraY;
  for (; x < W; x += w) ctx.drawImage(img, x, y, w + 0.5, h);
}

/**
 * Desenha a cena. view = { z, x (posição lateral do jogador -1..1), y (altura extra da câmera),
 *   bg: { sky, hill, tree } offsets, W, drawDist, shake }
 */
export function renderWorld(ctx, track, view, sprites3d) {
  const { W } = view;
  const segs = track.segs;
  const def = track.def;
  const base = findSegment(track, view.z);
  const basePct = (view.z % segLen) / segLen;
  const pseg = findSegment(track, view.z + ROAD.playerZ);
  const ppct = ((view.z + ROAD.playerZ) % segLen) / segLen;
  const playerY = lerp(pseg.p1.world.y, pseg.p2.world.y, ppct);
  const camY = playerY + ROAD.camHeight + (view.camLift || 0);
  const hz = ROAD.horizon; // horizonte em terreno plano

  // céu, serra e vegetação (parallax)
  const yOff = clamp(-playerY * 0.0025, -30, 30);
  const art = def.art || def.id;
  ctx.fillStyle = def.skyTop || '#0655F2';
  ctx.fillRect(0, 0, W, hz + 10);
  drawLayer(ctx, IMG[def.sky || `ceu-${art}`] || IMG[`ceu-${art}`], W, view.bg.sky, hz + 22, yOff * 0.3);
  drawLayer(ctx, IMG[`serra-${art}`], W, view.bg.hill, hz + 8, yOff * 0.6);
  ctx.fillStyle = def.colors.ground[1];
  ctx.fillRect(0, hz + 6, W, H - hz);
  drawLayer(ctx, IMG[`vegetacao-${art}`], W, view.bg.tree, hz + 14, yOff);
  if (def.tint) { ctx.fillStyle = def.tint; ctx.fillRect(0, 0, W, hz + 16); } // céu de chuva: fundo mais escuro

  // passo 1 (perto → longe): projeta e decide o que aparece
  let x = 0;
  let dx = -(base.curve * basePct);
  let maxy = H;
  const vis = [];
  const n0 = base.index;
  const dd = view.drawDist;
  const depth = view.depth || camDepth; // turbo abre um pouco o campo de visão
  for (let n = 0; n < dd; n++) {
    const seg = segs[n0 + n];
    if (!seg) break;
    seg.fog = n / dd;
    project(seg.p1, view.x * RW - x, camY, view.z, W, depth);
    project(seg.p2, view.x * RW - x - dx, camY, view.z, W, depth);
    x += dx;
    dx += seg.curve;
    seg.clip = maxy;
    seg.visible = false;
    if (seg.p1.camera.z <= depth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
    seg.visible = true;
    vis.push(seg);
    maxy = seg.p2.screen.y;
  }

  // passo 2 (longe → perto): chão, acostamento e pista
  const c = def.colors;
  for (let i = vis.length - 1; i >= 0; i--) {
    const s = vis[i];
    const p1 = s.p1.screen, p2 = s.p2.screen;
    const d = s.dark;
    // cores por piso: lama, vau e ponte trazem pista, acostamento e borda próprios
    const sc = c.surf?.[s.surface];
    const roadCol = sc ? sc.road[d] : s.surface === 'cascalho' ? c.cascalho[d] : s.surface === 'areia' ? c.areia[d] : c.road[d];
    ctx.fillStyle = sc ? sc.ground[d] : c.ground[d];
    ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1);
    const r1 = p1.w / 9, r2 = p2.w / 9;
    const rum = sc ? sc.rumble[d] : c.rumble[d];
    poly(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, rum);
    poly(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, rum);
    poly(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, roadCol);
    if (s.surface === 'vau') {
      // água rasa: faixas com leve brilho refletindo o céu
      const a = 0.1 + 0.07 * Math.sin(view.time * 3 + s.index * 0.7);
      ctx.fillStyle = `rgba(215,235,255,${a.toFixed(3)})`;
      const k1 = d ? 0.35 : 0.8, k2 = d ? 0.35 : 0.8;
      poly(ctx, p1.x - p1.w * k1, p1.y, p1.x + p1.w * k1, p1.y, p2.x + p2.w * k2, p2.y, p2.x - p2.w * k2, p2.y, ctx.fillStyle);
    } else if (s.surface === 'ponte') {
      // juntas entre as tábuas
      if (s.index % 2 === 0 && p1.y - p2.y >= 1) {
        ctx.fillStyle = 'rgba(40,24,12,0.35)';
        ctx.fillRect(p2.x - p2.w, p2.y, p2.w * 2, Math.max(1, (p1.y - p2.y) * 0.25));
      }
    } else if (def.rain && s.index % 11 < 2 && p1.w > 4) {
      // chuva: poças brilhando na pista
      const side = (s.index * 7919) % 3 - 1;
      const cx1 = p1.x + side * p1.w * 0.45, cx2 = p2.x + side * p2.w * 0.45;
      ctx.fillStyle = 'rgba(190,215,240,0.28)';
      poly(ctx, cx1 - p1.w * 0.28, p1.y, cx1 + p1.w * 0.28, p1.y, cx2 + p2.w * 0.22, p2.y, cx2 - p2.w * 0.22, p2.y, ctx.fillStyle);
    }
    // marcas de pneu no meio da pista (terra)
    if (!d && p1.w > 6 && s.surface !== 'vau' && s.surface !== 'ponte') {
      ctx.fillStyle = 'rgba(0,0,0,0.07)';
      const t1 = p1.w * 0.42, t2 = p2.w * 0.42, tw1 = p1.w * 0.1, tw2 = p2.w * 0.1;
      poly(ctx, p1.x - t1 - tw1, p1.y, p1.x - t1 + tw1, p1.y, p2.x - t2 + tw2, p2.y, p2.x - t2 - tw2, p2.y, ctx.fillStyle);
      poly(ctx, p1.x + t1 - tw1, p1.y, p1.x + t1 + tw1, p1.y, p2.x + t2 + tw2, p2.y, p2.x + t2 - tw2, p2.y, ctx.fillStyle);
    }
    const f0 = def.fogStart ?? 0.35;
    if (s.fog > f0) {
      ctx.globalAlpha = Math.min(def.fogMax ?? 0.6, (s.fog - f0) * 1.1);
      ctx.fillStyle = c.fog;
      ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1);
      ctx.globalAlpha = 1;
    }
  }

  // passo 3 (longe → perto): objetos, arcos, estrelas e carros
  for (let i = vis.length - 1; i >= 0; i--) drawSegmentSprites(ctx, vis[i], view, sprites3d, W);
  // segmentos escondidos atrás de morro ainda podem ter objetos altos aparecendo
  return { playerY, camY };
}

function drawClipped(ctx, img, dx, dy, dw, dh, clipY, flip, alpha = 1, pixel = false) {
  if (dw < 0.6 || dh < 0.6) return;
  const clipH = clipY ? Math.max(0, dy + dh - clipY) : 0;
  if (clipH >= dh) return;
  const sh = img.height - (img.height * clipH) / dh;
  const smooth = !pixel && dw < img.width * 0.9; // objetos diminuindo: suaviza; carros: sempre pixel nítido
  ctx.imageSmoothingEnabled = smooth;
  if (alpha < 1) ctx.globalAlpha = alpha;
  if (flip) {
    ctx.save(); ctx.translate(dx + dw, dy); ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0, img.width, sh, 0, 0, dw, dh - clipH);
    ctx.restore();
  } else {
    ctx.drawImage(img, 0, 0, img.width, sh, dx, dy, dw, dh - clipH);
  }
  if (alpha < 1) ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = false;
}

function drawSegmentSprites(ctx, seg, view, extra, W) {
  const p1 = seg.p1.screen;
  const sc = p1.scale;
  for (const sp of seg.sprites) {
    const dw = sp.w * sc * projX;
    const dh = sp.h * sc * projX;
    const sx = p1.x + sc * sp.x * RW * projX;
    if (sx + dw < -40 || sx - dw > W + 40) continue;
    if (sp.flee0 != null) {
      // bicho atingido: o tuiuiú voa para fora da tela, o jacaré desliza para fora (sem dano visual)
      const ft = view.time - sp.flee0;
      if (ft > 1.4) continue;
      const out = Math.sign(sp.x) || 1;
      const fx = sp.animal === 'voa' ? out * dw * ft * 2.2 : out * dw * ft * 2.6;
      const fy = sp.animal === 'voa' ? -dh * ft * (1.2 + ft * 1.5) : 0;
      drawClipped(ctx, sp.img, sx - dw / 2 + fx, p1.y - dh + fy, dw, dh, sp.animal === 'voa' ? 0 : seg.clip, sp.flip, Math.max(0, 1 - ft / 1.4));
      continue;
    }
    drawClipped(ctx, sp.img, sx - dw / 2, p1.y - dh, dw, dh, seg.clip, sp.flip);
  }
  if (seg.arch) drawArch(ctx, seg, seg.arch);
  if (seg.star && !seg.star.got) drawStar3d(ctx, seg, view.time);
  // carros (rivais, fantasma) que estão neste segmento
  for (const car of seg.cars) {
    const pct = car.pct;
    const p2 = seg.p2.screen;
    const s = lerp(p1.scale, seg.p2.screen.scale, pct);
    const cx = lerp(p1.x, p2.x, pct) + s * car.x * RW * projX;
    const cy = lerp(p1.y, p2.y, pct);
    const img = car.img;
    const dw = car.worldW * s * projX;
    const dh = (dw * img.height / img.width) * CAR_FLAT;
    const anc = car.anchor;
    const k = dw / img.width;
    drawClipped(ctx, img, cx - anc[0] * k, cy - anc[1] * k * CAR_FLAT - (car.lift || 0) * s * projX, dw, dh, seg.clip, false, car.alpha ?? 1, true);
    if (car.dust && dw > 4) extra?.carDust?.(cx, cy, dw, car);
  }
}

function drawArch(ctx, seg, kind) {
  const p = seg.p1.screen;
  const s = p.scale;
  const postW = Math.max(1, 70 * s * projX);
  const hgt = 1500 * s * projX;
  const lx = p.x - p.w * 1.18, rx = p.x + p.w * 1.18;
  const top = p.y - hgt;
  if (seg.clip && top > seg.clip) return;
  ctx.save();
  if (seg.clip) { ctx.beginPath(); ctx.rect(-10, -10, 2000, seg.clip + 10); ctx.clip(); }
  ctx.fillStyle = '#3D2145';
  ctx.fillRect(lx - postW / 2, top, postW, hgt);
  ctx.fillRect(rx - postW / 2, top, postW, hgt);
  const bh = hgt * 0.24;
  if (kind === 'chegada') {
    const cells = 16;
    const cw = (rx - lx) / cells;
    for (let i = 0; i < cells; i++) for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#111' : '#FFF';
      ctx.fillRect(lx + i * cw, top + (j * bh) / 2, cw + 0.5, bh / 2 + 0.5);
    }
  } else {
    ctx.fillStyle = '#84397E';
    ctx.fillRect(lx, top, rx - lx, bh);
    ctx.fillStyle = '#E3B04B';
    ctx.fillRect(lx, top + bh - Math.max(1, bh * 0.12), rx - lx, Math.max(1, bh * 0.12));
  }
  const fs = Math.floor(bh * 0.55);
  if (fs >= 5) {
    ctx.font = `${fs}px PressStart2P, monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (kind === 'chegada') {
      ctx.fillStyle = '#84397E';
      ctx.fillRect(p.x - fs * 4.6, top + bh, fs * 9.2, fs * 1.5);
      ctx.fillStyle = '#FFF';
      ctx.fillText('CHEGADA', p.x, top + bh + fs * 0.8);
    } else {
      ctx.fillStyle = '#FFF6EC';
      ctx.fillText('FIFI RALLY', p.x, top + bh * 0.5);
    }
  }
  ctx.restore();
}

export function starPath(ctx, cx, cy, r, squash = 1) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(cx + Math.cos(a) * rr * squash, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}

function drawStar3d(ctx, seg, time) {
  const p = seg.p1.screen;
  const s = p.scale;
  const cx = p.x + s * seg.star.x * RW * projX;
  const r = 220 * s * projX;
  const cy = p.y - r * 2.2 - Math.sin(time * 4) * r * 0.25;
  if (r < 1 || (seg.clip && cy > seg.clip)) return;
  const sq = Math.abs(Math.cos(time * 3)) * 0.8 + 0.2;
  ctx.fillStyle = 'rgba(255,240,150,0.35)';
  ctx.beginPath(); ctx.arc(cx, cy, r * 1.6, 0, Math.PI * 2); ctx.fill();
  starPath(ctx, cx, cy, r, sq);
  ctx.fillStyle = '#E3B04B'; ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.15); ctx.strokeStyle = '#84397E'; ctx.stroke();
}

export { RW, segLen };
export const PLAYER_SCALE = camDepth / ROAD.playerZ;
export const playerScreenScale = PLAYER_SCALE * projX;
export const _phys = PHYS;
