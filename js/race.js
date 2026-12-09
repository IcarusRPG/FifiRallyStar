// Uma especial: estrada, CR7, rivais, fantasma, navegador, estrelas, partículas e cronômetro.
import { H, ROAD, PHYS, KMH, CAR_WORLD_W, GEARS, setCarBase, CAR_FLAT, MAX_TURN_FRAME } from './config.js';
import { IMG, CAR, RIVAL_FRAMES, carFrameName } from './assets.js';
import { TRACKS } from './tracks.js';
import { buildTrack, renderWorld, findSegment, mulberry32, clamp, lerp } from './road.js';
import { Player } from './player.js';
import { Rival } from './rivals.js';
import { loadGhost } from './save.js';
import { sfx, say, engineStart, engineUpdate, engineStop } from './audio.js';

const PLAYER_SCALE = ROAD.camDepth / ROAD.playerZ;
export const PLAYER_CAR_W = CAR_WORLD_W * PLAYER_SCALE * ROAD.projX;


const NOMES = ['Bia Serrana', 'Zé do Pó', 'Lu Ventania', 'Caio Barro', 'Nina Atalho', 'Beto Rampa', 'Gabi Faísca',
  'Juca Curva', 'Mari Trilha', 'Téo Cascudo', 'Ana Duna', 'Vini Valeta', 'Rô Pedregulho', 'Dani Vau', 'Leo Cupim', 'Cris Buriti'];

const VOZ_ALERTA = { crista: 'Crista!', salto: 'Salto!', areia: 'Cuidado, areia!', pedras: 'Pedras!', cuidado: 'Cuidado!' };
const NUM = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis'];

export class Race {
  constructor(mapId, opts) {
    this.mapId = mapId;
    this.def = TRACKS[mapId];
    this.opts = opts; // { manual, easy, voice, perf }
    this.track = buildTrack(this.def);
    this.player = new Player(this.track, opts);
    this.rivals = [0, 1, 2].map((i) => new Rival(this.track, i));
    this.state = 'countdown';
    this.cd = 3.6;
    this.lastBeep = 4;
    this.goBanner = 0;
    this.time = 0;
    this.finishTime = null;
    this.afterFinish = 0;
    this.bg = { sky: 0, hill: 0, tree: 0 };
    this.particles = [];
    this.portrait = { name: 'neutro', until: 0, prio: 0 };
    this.note = null;
    this.noteShownAt = 0;
    this.announced = new Set();
    this.starsGot = [false, false, false];
    this.ghost = loadGhost(mapId);
    this.ghostRec = [];
    this.ghostAcc = 0;
    this.dustVis = 0;
    this.shakeT = 0;
    this.flash = 0;
    this.clock = 0;
    this.messages = [];
    this.field = this.makeField();
    this.livePos = null;
    this.done = false;
    this.depth = ROAD.camDepth;
    // no celular o carro sobe um pouco, para ficar acima da faixa dos botões de toque
    setCarBase(H * (opts.touch ? 0.9 : 0.94));
    if (!opts.silent) engineStart();
  }

  makeField() {
    const rng = mulberry32(this.def.seed * 7 + 3);
    const ref = this.track.length / (158 * KMH);
    const out = NOMES.map((nome, i) => ({ nome, tempo: ref * (0.93 + i * 0.024 + (rng() - 0.5) * 0.012), numero: 2 + i * 3 }));
    return out;
  }

  // ------------------------------------------------------------------ atualização
  update(dt, inp) {
    this.clock += dt;
    const p = this.player;
    if (this.state === 'countdown') {
      this.cd -= dt;
      const n = Math.ceil(this.cd);
      if (n < this.lastBeep && n >= 1 && n <= 3) { sfx.beep(false); this.lastBeep = n; }
      if (this.cd <= 0) { this.state = 'racing'; this.goBanner = 1; sfx.beep(true); }
    }
    if (this.goBanner > 0) this.goBanner -= dt;

    const racing = this.state === 'racing';
    const finished = this.state === 'finished';
    let pin = inp;
    if (finished) pin = { steer: clamp(-p.x * 0.8, -1, 1), accel: 0, brake: p.kmh > 60 ? 0.4 : 0 };
    const prevSegIdx = p.segment.index;
    p.update(dt, pin, racing || finished);
    if (racing) this.time += dt;

    // rivais (só se movem depois da largada)
    if (racing || finished) for (const r of this.rivals) r.step(dt);
    this.updateRivalInteraction(dt);

    // fantasma: grava a cada 100 ms
    if (racing) {
      this.ghostAcc += dt;
      while (this.ghostAcc >= 0.1) { this.ghostAcc -= 0.1; this.ghostRec.push([p.worldZ, p.x]); }
    }

    // estrelas
    const seg = p.segment;
    for (let s = prevSegIdx; s <= seg.index; s++) {
      const st = this.track.segs[s].star;
      if (st && !st.got && !p.air && Math.abs(p.x - st.x) < 0.38) {
        st.got = true;
        this.starsGot[this.track.stars.indexOf(st)] = true;
        sfx.star(); this.react('rindo', 1.6, 3); this.msg('ESTRELA FIFI!', '#E3B04B');
      }
    }

    // navegador
    this.updateNotes();

    // eventos do carro
    for (const ev of p.events) {
      if (ev === 'batida') { sfx.crash(); this.react('assustado', 1.6, 5); this.shakeT = 0.5; vibrate(140); }
      if (ev === 'salto') { sfx.jump(); }
      if (ev === 'pouso') { sfx.land(false); vibrate(40); }
      if (ev === 'pousoTorto') { sfx.land(true); this.react('assustado', 1, 4); vibrate(90); this.shakeT = 0.3; }
      if (ev === 'turbo') { sfx.turbo(); vibrate(60); }
    }
    if (p.turbo.time > 0) this.react('gritando', 0.1, 2);
    else if (p.drift) this.react('cerrado', 0.1, 1);
    if (this.dustVis > 0.2) this.react('suando', 0.1, 1);

    // chegada
    if (racing && p.worldZ >= this.track.finishZ) {
      this.state = 'finished';
      this.finishTime = this.time;
      this.react('piscadela', 99, 9);
      sfx.finish();
    }
    if (finished) {
      this.afterFinish += dt;
      if (this.afterFinish > 2.6) this.done = true;
    }

    // posição estimada na geral
    const prog = (p.worldZ - this.track.startSeg * ROAD.segLen) / this.track.length;
    if (racing && prog > 0.04) {
      const proj = this.time / prog;
      this.livePos = 1 + this.allTimes().filter((t) => t < proj).length;
    }

    // fundo em parallax: desliza conforme a curva por segmento percorrido
    const segMoved = (p.speed * dt) / ROAD.segLen;
    this.bg.sky += 0.0007 * seg.curve * segMoved;
    this.bg.hill += 0.0018 * seg.curve * segMoved;
    this.bg.tree += 0.0034 * seg.curve * segMoved;

    // turbo abre o campo de visão
    const targetDepth = ROAD.camDepth * (p.turbo.time > 0 ? 0.9 : 1);
    this.depth += (targetDepth - this.depth) * Math.min(1, dt * 3);

    this.updateParticles(dt);
    if (this.shakeT > 0) this.shakeT -= dt;
    for (const m of this.messages) m.t -= dt;
    this.messages = this.messages.filter((m) => m.t > 0);

    // som do motor
    const g = p.gear;
    const lo = g > 1 ? GEARS[g - 2] : 0, hi = GEARS[g - 1];
    const rpm = clamp((p.kmh - lo * 0.7) / (hi - lo * 0.7), 0.05, 1.05);
    if (!this.opts.silent) engineUpdate(this.state === 'countdown' ? 0.25 + Math.max(0, Math.sin(this.clock * 9)) * 0.1 : rpm, p.speed / PHYS.vMax, {
      turbo: p.turbo.time > 0, offroad: p.offroad, drift: !!p.drift,
      sand: p.surface === 'areia', surfaceNoise: { asfalto: 0.02, terra: 0.07, cascalho: 0.16, areia: 0.12 }[p.surface] ?? 0.08,
    });
  }

  allTimes() { return [...this.field.map((f) => f.tempo), ...this.rivals.map((r) => r.stageTime())]; }

  updateRivalInteraction(dt) {
    const p = this.player;
    let dust = 0;
    p.slip = false;
    for (const r of this.rivals) {
      const dz = r.z - p.worldZ;
      if (dz > 0 && dz < 6500) dust = Math.max(dust, (1 - dz / 6500) * 0.6 * clamp(r.speed / (100 * KMH), 0.3, 1));
      if (dz > 120 && dz < 1700 && Math.abs(r.x - p.x) < 0.5) p.slip = true;
      // colisão: empurrão leve, nunca injusta
      if (Math.abs(dz) < 230 && Math.abs(r.x - p.x) < PHYS.carHalfW * 1.8 && !p.air) {
        const push = r.x > p.x ? -1 : 1;
        p.x += push * dt * 2.5;
        if (dz > 0 && p.speed > r.speed) p.speed = Math.max(r.speed * 0.92, p.speed - 40 * KMH * dt * 6);
        if (!r.bumpCd || r.bumpCd < this.clock) { r.bumpCd = this.clock + 0.8; sfx.land(false); this.shakeT = 0.15; }
      }
      // ultrapassagem
      if (!r.passed && dz < -150 && this.state === 'racing') {
        r.passed = true;
        sfx.overtake();
        this.react('sorrindo', 2, 4);
        this.msg(`PASSOU O #${r.cfg.numero}!`, '#FFF6EC');
      }
    }
    this.dustVis += (dust - this.dustVis) * Math.min(1, dt * 2.5);
  }

  updateNotes() {
    const p = this.player;
    const segIdx = p.segment.index;
    const look = Math.max(p.speed * 2.1, 2600);
    // a nota fica na tela ~3 s ou até o carro passar do ponto (o que vier depois)
    if (this.note && this.clock - this.noteShownAt > 3 && this.note.seg + 10 < segIdx) this.note = null;
    for (const n of this.track.notes) {
      if (n.seg < segIdx - 2) continue;
      const dist = n.seg * ROAD.segLen - p.worldZ;
      if (dist > look) break;
      if (!this.announced.has(n)) {
        this.announced.add(n);
        this.note = n;
        this.noteShownAt = this.clock;
        if (this.opts.voice) {
          say(n.kind === 'curva' ? `${n.dir === 'esq' ? 'Esquerda' : 'Direita'} ${NUM[n.n]}` : VOZ_ALERTA[n.alerta]);
        }
      }
      break;
    }
  }

  react(name, dur, prio) {
    const now = this.clock;
    if (this.portrait.until > now && this.portrait.prio > prio) return;
    this.portrait = { name, until: now + dur, prio };
  }
  portraitName() { return this.portrait.until > this.clock ? this.portrait.name : 'neutro'; }

  msg(text, color) { this.messages.push({ text, color, t: 1.6 }); }

  // ------------------------------------------------------------------ partículas de poeira
  updateParticles(dt) {
    const p = this.player;
    const sp = p.speed / PHYS.vMax;
    const surf = { asfalto: 2, terra: 22, cascalho: 26, areia: 46 }[p.surface] ?? 20;
    let rate = sp * surf + (p.drift ? 90 : 0) + (p.offroad ? 50 * sp : 0) + (p.turbo.time > 0 ? 15 : 0);
    if (p.air) rate = 0;
    this.emitAcc = (this.emitAcc || 0) + rate * dt;
    const carW = PLAYER_CAR_W;
    const color = shade(p.surface === 'areia' ? this.def.colors.areia[0] : p.surface === 'cascalho' ? this.def.colors.cascalho[0] : this.def.colors.dust, p.surface === 'areia' ? 0.86 : 0.92);
    while (this.emitAcc >= 1 && this.particles.length < 180) {
      this.emitAcc -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      const driftBias = p.drift ? -p.drift * 1.6 : 0;
      this.particles.push({
        x: side * carW * 0.36 + (Math.random() - 0.5) * 8,
        y: -4 - Math.random() * 4,
        vx: (side * (25 + Math.random() * 70) + driftBias * 60),
        vy: -(12 + Math.random() * 28),
        r: 4 + Math.random() * 4,
        life: 0, max: 0.45 + Math.random() * 0.45,
        color,
      });
    }
    for (const q of this.particles) {
      q.life += dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.vy += 25 * dt; q.vx *= 0.97;
      q.r += dt * 16;
    }
    this.particles = this.particles.filter((q) => q.life < q.max);
  }

  // ------------------------------------------------------------------ desenho
  draw(ctx, W) {
    const p = this.player;
    const track = this.track;
    // rivais e fantasma nos segmentos visíveis
    const base = findSegment(track, p.z).index;
    for (let i = base; i < base + this.opts.perf.drawDist && i < track.segs.length; i++) track.segs[i].cars.length = 0;
    const turnOf = (z) => clamp(findSegment(track, z).curve * 0.9, -MAX_TURN_FRAME, MAX_TURN_FRAME);
    for (const r of this.rivals) {
      if (r.finished) continue;
      const s = findSegment(track, r.z);
      if (s.index < base || s.index >= base + this.opts.perf.drawDist) continue;
      s.cars.push({
        img: RIVAL_FRAMES[r.i][carFrameName(turnOf(r.z))], x: r.x, pct: (r.z % ROAD.segLen) / ROAD.segLen,
        worldW: CAR_WORLD_W * (CAR.w / CAR.body_w), anchor: CAR.anchor, dust: true, rival: r,
      });
    }
    if (this.ghost && this.state !== 'countdown') {
      const k = this.time / 0.1;
      const i0 = Math.floor(k);
      const a = this.ghost[Math.min(i0, this.ghost.length - 1)], b = this.ghost[Math.min(i0 + 1, this.ghost.length - 1)];
      if (a && i0 < this.ghost.length) {
        const gz = lerp(a[0], b[0], k - i0), gx = lerp(a[1], b[1], k - i0);
        const s = findSegment(track, gz);
        if (s.index > base && gz > p.worldZ - 600) {
          s.cars.push({ img: IMG[`car-${carFrameName(turnOf(gz))}`], x: gx, pct: (gz % ROAD.segLen) / ROAD.segLen, worldW: CAR_WORLD_W * (CAR.w / CAR.body_w), anchor: CAR.anchor, alpha: 0.4 });
        }
      }
    }

    // tremida da câmera
    let sx = 0, sy = 0;
    if (this.shakeT > 0 || p.shake > 0) {
      const a = Math.max(this.shakeT, p.shake) * 10;
      sx = (Math.random() - 0.5) * a; sy = (Math.random() - 0.5) * a;
    }
    if (p.offroad && p.speed > 5) sy += Math.sin(this.clock * 45) * 1.2;
    ctx.save();
    ctx.translate(sx, sy);
    renderWorld(ctx, track, {
      z: p.z, x: p.x, W, drawDist: this.opts.perf.drawDist, bg: this.bg, time: this.clock,
      camLift: p.lift * 0.55, depth: this.depth,
    }, { carDust: (cx, cy, dw) => this.drawRivalDust(ctx, cx, cy, dw) });

    // CR7 do jogador: escala vertical achatada (o sprite foi desenhado com a câmera mais alta),
    // sem rotação nenhuma; só desloca na vertical no quique da batida e no salto.
    const baseY = ROAD.carBaseY;
    const frame = p.frameName();
    const img = IMG[`car-${frame}`];
    const k = PLAYER_CAR_W / CAR.body_w;
    const dw = img.width * k, dh = img.height * k * CAR_FLAT;
    const bounce = p.bounce > 0 ? Math.sin((p.bounce / 0.45) * Math.PI) * 10 : 0;
    const vib = p.speed > 10 ? Math.sin(this.clock * 30) * 0.5 : 0; // trepidação de < 1 px
    const lift = p.lift * PLAYER_SCALE * ROAD.projX * 0.45;
    const carX = W / 2, carY = baseY - bounce - lift + vib;
    // sombra de corpo inteiro (antes do carro), fica no chão durante o salto
    const turnShift = frame.startsWith('turn') ? (Math.round(p.turn) / 7) : frame === 'drift-esq' ? -0.6 : frame === 'drift-dir' ? 0.6 : 0;
    drawCarShadow(ctx, carX, baseY, PLAYER_CAR_W, CAR.anchor[1] * k * CAR_FLAT, turnShift, lift);
    // poeira atrás do carro (antes do carro: fica por baixo)
    this.drawParticles(ctx, carX, baseY);
    ctx.imageSmoothingEnabled = false; // sem suavizar os pixels
    ctx.drawImage(img, Math.round(carX - CAR.anchor[0] * k), Math.round(carY - CAR.anchor[1] * k * CAR_FLAT), dw, dh);
    ctx.restore();

    // poeira de rival reduz a visibilidade
    if (this.dustVis > 0.02) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      const col = this.def.colors.dust;
      g.addColorStop(0, hexA(col, this.dustVis * 0.55));
      g.addColorStop(0.55, hexA(col, this.dustVis * 0.95));
      g.addColorStop(1, hexA(col, this.dustVis * 0.6));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    // turbo: linhas de velocidade nas bordas
    if (p.turbo.time > 0) this.drawSpeedLines(ctx, W);
  }

  drawParticles(ctx, cx, cy) {
    for (const q of this.particles) {
      const a = 1 - q.life / q.max;
      ctx.globalAlpha = a * 0.85;
      ctx.fillStyle = q.color;
      const r = q.r;
      ctx.fillRect(Math.round(cx + q.x - r), Math.round(cy + q.y - r), Math.round(r * 2), Math.round(r * 2));
    }
    ctx.globalAlpha = 1;
  }

  drawRivalDust(ctx, cx, cy, dw) {
    ctx.fillStyle = this.def.colors.dust;
    const t = this.clock;
    for (let i = 0; i < 5; i++) {
      const ph = (t * 1.7 + i * 0.37) % 1;
      const side = i % 2 ? 1 : -1;
      ctx.globalAlpha = (1 - ph) * 0.55;
      const r = dw * (0.08 + ph * 0.22);
      ctx.beginPath();
      ctx.arc(cx + side * dw * (0.32 + ph * 0.3), cy - r * 0.6 - ph * dw * 0.1, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawSpeedLines(ctx, W) {
    ctx.strokeStyle = 'rgba(255,246,236,0.55)';
    ctx.lineWidth = 2;
    const cx = W / 2, cy = H * 0.45;
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const r0 = 230 + Math.random() * 120;
      const len = 30 + Math.random() * 60;
      const x0 = cx + Math.cos(a) * r0 * 1.4, y0 = cy + Math.sin(a) * r0;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + Math.cos(a) * len * 1.4, y0 + Math.sin(a) * len);
      ctx.stroke();
    }
  }

  result() {
    const t = this.finishTime;
    const times = this.allTimes();
    const pos = 1 + times.filter((x) => x < t).length;
    const geral = [
      ...this.field.map((f) => ({ nome: f.nome, tempo: f.tempo, numero: f.numero })),
      ...this.rivals.map((r) => ({ nome: r.cfg.nome, tempo: r.stageTime(), numero: r.cfg.numero })),
      { nome: 'Lelinho', tempo: t, numero: 321, jogador: true },
    ].sort((a, b) => a.tempo - b.tempo);
    return { mapa: this.mapId, tempo: t, posicao: pos, estrelas: this.starsGot.slice(), geral, ghost: this.ghostRec };
  }

  stop() { engineStop(); }
}

// ---------------------------------------------------------------------- piloto automático (testes)
/** Direção "em ritmo bom": segue a curva compensando a força centrífuga, freia antes das fechadas
 *  e usa o turbo nas retas. skill < 1 deixa o piloto mais lento/conservador. */
export function autoInput(race, skill = 1) {
  const p = race.player;
  const segs = race.track.segs;
  const s0 = p.segment.index;
  const grip = PHYS.grip[p.surface] ?? 0.85;
  const sp = p.speed / PHYS.vMax;
  const centri = PHYS.centrifugal * (race.opts.easy ? 0.72 : 1) * (1 + (1 - grip) * 1.4);
  const steerRate = PHYS.steer * clamp(0.25 + sp * 1.1, 0, 1.15) * (0.72 + 0.28 * grip);
  const seg = p.segment;
  const ff = (2 * sp * sp * seg.curve * centri) / Math.max(0.2, steerRate);
  const target = clamp(seg.curve * 0.06, -0.5, 0.5);
  let steer = clamp(ff + (target - p.x) * 3, -1, 1);
  // velocidade-limite para as curvas à frente (dentro da distância de frenagem)
  const lookSegs = Math.ceil(((p.speed * p.speed) / (2 * PHYS.brake) + p.speed * 0.4) / ROAD.segLen) + 4;
  let brake = 0;
  for (let i = 1; i < lookSegs; i++) {
    const s = segs[s0 + i];
    if (!s || !s.curve) continue;
    const g2 = PHYS.grip[s.surface] ?? 0.85;
    const c2 = PHYS.centrifugal * (1 + (1 - g2) * 1.4);
    const rate = PHYS.steer * 1.15 * (0.72 + 0.28 * g2);
    const spLim = Math.sqrt((0.85 * skill * rate) / (2 * Math.abs(s.curve) * c2));
    const vLim = spLim * PHYS.vMax;
    const dist = i * ROAD.segLen;
    const needed = (p.speed * p.speed - vLim * vLim) / (2 * PHYS.brake);
    if (p.speed > vLim && needed > dist - 400) { brake = 1; break; }
  }
  let straight = true;
  for (let i = 1; i < 260; i++) { const s = segs[s0 + i]; if (s && Math.abs(s.curve) > 0.5) { straight = false; break; } }
  const turboPressed = skill >= 1 && straight && p.turbo.time <= 0 && p.turbo.charges > 0 && p.kmh > 150 && race.state === 'racing';
  if (p.air) steer = 0;
  return { steer, accel: brake ? 0 : 1, brake, turboPressed, gearUpPressed: false, gearDownPressed: false };
}

/** Roda uma especial inteira sem desenhar. Retorna tempo, batidas e posição final. */
export function simulateRace(mapId, skill = 1, maxT = 600) {
  const r = new Race(mapId, { manual: false, easy: false, voice: false, perf: { drawDist: 300 }, best: null, silent: true });
  let crashes = 0, jumps = 0, t = 0;
  while (!r.done && t < maxT) {
    r.update(1 / 60, autoInput(r, skill));
    crashes += r.player.events.filter((e) => e === 'batida').length;
    jumps += r.player.events.filter((e) => e === 'salto').length;
    t += 1 / 60;
  }
  r.stop();
  const res = r.result();
  return { tempo: r.finishTime, posicao: res.posicao, crashes, jumps, estrelas: r.starsGot.filter(Boolean).length,
    passados: r.rivals.filter((x) => x.passed).length, segs: r.track.finishSeg - r.track.startSeg };
}

/** Sombra de corpo inteiro: trapézio de cantos arredondados, base na linha dos pneus traseiros,
 *  sobe até ~45% da altura do sprite (onde ficam as rodas dianteiras), ~10% mais estreito em cima.
 *  Nas curvas o topo vai para o lado da frente do carro. */
function drawCarShadow(ctx, cx, baseY, carW, spriteH, turn, lift) {
  const s = Math.max(0.55, 1 - lift / 140);
  const wb = carW * 0.98 * s, wt = wb * 0.9;
  const h = spriteH * 0.45 * s;
  const shift = turn * carW * 0.22;
  const yb = baseY + 1, yt = baseY + 1 - h;
  const r = Math.min(8, h * 0.25);
  const px = ctx.getTransform().a || 1;
  ctx.save();
  // sombra desfocada: desenha a forma fora da tela e projeta só o borrão (funciona em todos os navegadores)
  const off = 4000;
  ctx.shadowColor = `rgba(0,0,0,${0.35 * (lift > 0 ? 0.8 : 1)})`;
  ctx.shadowBlur = 5 * px;
  ctx.shadowOffsetX = off * px;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  const x0 = cx - wb / 2 - off, x1 = cx + wb / 2 - off;
  const x2 = cx + shift + wt / 2 - off, x3 = cx + shift - wt / 2 - off;
  ctx.moveTo(x0 + r, yb);
  ctx.lineTo(x1 - r, yb);
  ctx.quadraticCurveTo(x1, yb, x1 - r * 0.2, yb - r);
  ctx.lineTo(x2, yt + r);
  ctx.quadraticCurveTo(x2, yt, x2 - r, yt);
  ctx.lineTo(x3 + r, yt);
  ctx.quadraticCurveTo(x3, yt, x3, yt + r);
  ctx.lineTo(x0 + r * 0.2, yb - r);
  ctx.quadraticCurveTo(x0, yb, x0 + r, yb);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(Math.min(255, v * k));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a, 0, 1).toFixed(3)})`;
}

function vibrate(ms) { try { navigator.vibrate?.(ms); } catch { /* sem vibração */ } }
