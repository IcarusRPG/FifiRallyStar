// Física arcade do CR7.
import { ROAD, PHYS, KMH, GEARS, MAX_TURN_FRAME } from './config.js';
import { findSegment, clamp } from './road.js';

export class Player {
  constructor(track, opts) {
    this.track = track;
    this.opts = opts; // { manual, easy }
    this.z = track.startZ;
    this.x = 0;
    this.speed = 0;
    this.turbo = { charges: PHYS.turboCharges, time: 0 };
    this.gear = 1;
    this.air = null;          // { t, dur, peak }
    this.lift = 0;            // altura do salto (mundo)
    this.bounce = 0;          // quique da batida
    this.crashCd = 0;
    this.turn = 0;
    this.drift = 0;           // -1 esquerda, 1 direita, 0 nada
    this.offroad = false;
    this.shake = 0;
    this.slip = false;
    this.events = [];         // eventos do quadro para som/HUD: 'batida','salto','pouso','pousoTorto','turbo'
    this.jumpsDone = new Set();
    this.surface = 'terra';
    this.autoBraking = false;
    this.fled = [];           // bichos que fugiram neste quadro (o desenho anima a fuga)
  }

  get kmh() { return this.speed / KMH; }
  get worldZ() { return this.z + ROAD.playerZ; }
  get segment() { return findSegment(this.track, this.worldZ); }

  update(dt, inp, canControl) {
    this.events.length = 0;
    this.fled.length = 0;
    const seg = this.segment;
    // vau: tranco na entrada e gotas na tela na saída
    if (seg.surface === 'vau' && this.surface !== 'vau' && !this.air) {
      if (this.kmh > PHYS.vauEntryKmh) { this.speed *= 1 - PHYS.vauEntryLoss; this.shake = 0.3; }
      this.events.push('vauEntra');
    }
    if (seg.surface !== 'vau' && this.surface === 'vau') this.events.push('vauSai');
    this.surface = seg.surface;
    const grip = (PHYS.grip[seg.surface] ?? 0.85) * (this.track.def.rain ? PHYS.rainGrip : 1);
    const sp = this.speed / PHYS.vMax;
    const easy = this.opts.easy;

    let steer = canControl ? inp.steer : 0;
    let accel = canControl ? inp.accel : 0;
    let brake = canControl ? inp.brake : 0;

    // turbo
    if (canControl && inp.turboPressed && this.turbo.charges > 0 && this.turbo.time <= 0 && !this.air) {
      this.turbo.charges--; this.turbo.time = PHYS.turboTime; this.events.push('turbo');
    }
    if (this.turbo.time > 0) this.turbo.time = Math.max(0, this.turbo.time - dt);
    const turboOn = this.turbo.time > 0;

    // freio automático antes de batidas (Fácil)
    this.autoBraking = false;
    if (easy && canControl && this.kmh > 70 && this.hazardAhead()) { brake = Math.max(brake, 0.7); accel = 0; this.autoBraking = true; }

    // direção e força centrífuga (proporcional a velocidade² × curva)
    const steerRate = PHYS.steer * clamp(0.25 + sp * 1.1, 0, 1.15);
    if (!this.air) {
      this.x += steer * steerRate * dt * (0.72 + 0.28 * grip);
      const centri = PHYS.centrifugal * (easy ? 0.72 : 1) * (1 + (1 - grip) * 1.4);
      this.x -= dt * 2 * sp * sp * seg.curve * centri;
    } else {
      this.x += steer * steerRate * dt * 0.15;
    }

    // fora da pista
    this.offroad = Math.abs(this.x) > 1.0 + PHYS.carHalfW * 0.25;
    let vmax = turboOn ? PHYS.vTurbo : PHYS.vMax * (this.opts.manual ? PHYS.manualBonus : 1);
    if (this.slip) vmax *= PHYS.slipstream;
    if (this.offroad) vmax = Math.min(vmax, PHYS.vOffroad);
    if (Math.abs(this.x) >= PHYS.xLimit) vmax = Math.min(vmax, PHYS.vOffroad * 0.6);
    const surfMax = PHYS.surfMax[seg.surface];
    if (surfMax) vmax = Math.min(vmax, (turboOn ? PHYS.surfTurbo[seg.surface] : surfMax) * KMH);

    // câmbio
    let gearK = 1;
    if (this.opts.manual) {
      if (canControl && inp.gearUpPressed && this.gear < 6) this.gear++;
      if (canControl && inp.gearDownPressed && this.gear > 1) this.gear--;
      const top = GEARS[this.gear - 1] * KMH;
      const low = this.gear > 1 ? GEARS[this.gear - 2] * KMH : 0;
      if (this.speed >= top && !turboOn) vmax = Math.min(vmax, top); // limitador de giro
      gearK = this.speed < low * 0.55 ? 0.45 : 1.15 - this.gear * 0.04;
    } else {
      let g = 1;
      while (g < 6 && this.speed > GEARS[g - 1] * KMH * 0.97) g++;
      this.gear = g;
    }

    // aceleração / freio
    if (!this.air) {
      if (brake > 0) {
        this.speed -= PHYS.brake * brake * dt;
      } else if (accel > 0 && this.speed < vmax) {
        const curveK = 1 - 0.7 * Math.min(1, (this.speed / PHYS.vMax) ** 2);
        this.speed += PHYS.accel * accel * dt * curveK * gearK * (turboOn ? 1.7 : 1);
        this.speed = Math.min(this.speed, vmax);
      } else {
        this.speed -= PHYS.coast * dt;
      }
      if (this.speed > vmax) this.speed = Math.max(vmax, this.speed - (this.offroad ? PHYS.offroadDecel : surfMax ? PHYS.offroadDecel * 0.6 : PHYS.coast * 1.6) * dt);
    } else {
      this.speed -= PHYS.coast * 0.3 * dt;
    }
    this.speed = clamp(this.speed, 0, PHYS.vTurbo);
    this.x = clamp(this.x, -PHYS.xLimit, PHYS.xLimit);
    // ponte: sair da pista é bater no guarda-corpo
    if (seg.surface === 'ponte' && !this.air && Math.abs(this.x) > 0.98) {
      const sgn = Math.sign(this.x);
      if (this.crashCd <= 0) this.crash(sgn * 2);
      this.x = sgn * 0.9;
      this.offroad = false;
    }

    // avanço
    const prevSeg = this.segment.index;
    this.z += this.speed * dt;
    const nowSeg = this.segment.index;

    // saltos em cristas
    for (let s = prevSeg + 1; s <= nowSeg; s++) {
      if (this.track.jumps.has(s) && !this.jumpsDone.has(s)) {
        this.jumpsDone.add(s);
        if (this.kmh > PHYS.jumpMinKmh && !this.air) {
          const dur = clamp(0.3 + ((this.kmh - PHYS.jumpMinKmh) / 90) * 0.5, 0.3, 0.8);
          this.air = { t: 0, dur, peak: 70 + 170 * dur };
          this.events.push('salto');
        }
      }
    }
    if (this.air) {
      this.air.t += dt;
      const k = this.air.t / this.air.dur;
      this.lift = Math.sin(Math.PI * Math.min(1, k)) * this.air.peak;
      if (k >= 1) {
        this.lift = 0;
        const torta = Math.abs(steer) > 0.35 || this.offroad;
        if (torta) { this.speed *= 0.9; this.events.push('pousoTorto'); this.shake = 0.35; }
        else { this.events.push('pouso'); this.shake = 0.15; }
        this.air = null;
      }
    }

    // batida em objetos
    if (this.crashCd > 0) this.crashCd -= dt;
    if (!this.air && this.crashCd <= 0) {
      for (const s of [this.segment, this.track.segs[nowSeg + 1]]) {
        if (!s) continue;
        for (const o of s.sprites) {
          if (o.hit > 0 && Math.abs(this.x - o.x) < PHYS.carHalfW + o.hit) {
            this.crash(o.x);
            if (o.animal) { o.hit = 0; this.fled.push(o); } // o bicho sai correndo/voando
            break;
          }
        }
      }
    }
    if (this.bounce > 0) this.bounce = Math.max(0, this.bounce - dt);

    // derrapagem (visual + poeira) e quadro do carro
    const curveDir = Math.sign(seg.curve);
    this.drift = 0;
    if (!this.air && this.kmh > PHYS.driftMinKmh && Math.abs(seg.curve) >= 3 && Math.abs(steer) > 0.5 && Math.sign(steer) === curveDir) {
      this.drift = curveDir;
    }
    const target = this.air ? 0 : steer * 4.6 + seg.curve * 0.35 * sp;
    this.turn += (clamp(target, -MAX_TURN_FRAME, MAX_TURN_FRAME) - this.turn) * Math.min(1, dt * 9);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);
    this.steerInput = steer;
  }

  crash(objX) {
    this.speed *= 0.25;
    this.bounce = 0.45;
    this.shake = 0.5;
    this.crashCd = 0.8;
    this.x += (objX > this.x ? -1 : 1) * 0.18;
    this.turbo.time = 0;
    this.events.push('batida');
  }

  hazardAhead() {
    const s0 = this.segment.index;
    const look = Math.ceil((this.speed * 0.55) / ROAD.segLen);
    for (let i = 1; i <= look; i++) {
      const s = this.track.segs[s0 + i];
      if (!s) break;
      for (const o of s.sprites) if (o.hit > 0 && Math.abs(this.x - o.x) < PHYS.carHalfW + o.hit + 0.05) return true;
    }
    return false;
  }

  frameName() {
    if (this.air) return 'salto';
    if (this.bounce > 0.2) return 'danificado';
    if (this.drift < 0) return 'drift-esq';
    if (this.drift > 0) return 'drift-dir';
    const t = Math.max(-MAX_TURN_FRAME, Math.min(MAX_TURN_FRAME, Math.round(this.turn)));
    return t === 0 ? 'turn0' : `turn${t > 0 ? '+' : ''}${t}`;
  }
}
