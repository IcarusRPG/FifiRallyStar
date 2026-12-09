// Rivais: largam antes do jogador e seguem o traçado sem física complexa.
import { ROAD, KMH, PHYS } from './config.js';
import { findSegment, clamp } from './road.js';
import { RIVAL_COLORS } from './assets.js';

// Largada antes do jogador (s) e velocidade média (km/h). O prompt sugeria 30/60/90 s com 140-160 km/h,
// mas assim ninguém alcança ninguém numa especial de 2-3 min; com estes valores um ritmo bom
// ultrapassa os três perto dos 2/3 da especial.
export const RIVAL_SETUP = [
  { ahead: 10, kmh: 146, numero: 12, nome: 'Rafa Poeira' },
  { ahead: 20, kmh: 136, numero: 47, nome: 'Duda Cascalho' },
  { ahead: 30, kmh: 126, numero: 88, nome: 'Tonhão Turbo' },
];

export class Rival {
  constructor(track, i) {
    const cfg = RIVAL_SETUP[i];
    this.i = i;
    this.track = track;
    this.cfg = cfg;
    this.color = RIVAL_COLORS[i];
    this.vAvg = cfg.kmh * KMH;
    this.z = track.startZ + ROAD.playerZ;
    this.x = [-0.35, 0.3, -0.1][i];
    this.lane = this.x;
    this.speed = 0;
    this.t = 0;
    this.passed = false;
    this.finished = false;
    // já rodou `ahead` segundos quando o jogador larga
    for (let t = 0; t < cfg.ahead; t += 1 / 30) this.step(1 / 30);
  }

  step(dt) {
    this.t += dt;
    const seg = findSegment(this.track, this.z);
    const c = Math.abs(seg.curve);
    let target = this.vAvg * 1.07 * (1 - c * 0.03);
    // lama e vau também seguram os rivais; na chuva eles andam um pouco menos
    const lim = PHYS.surfMax[seg.surface];
    if (lim) target = Math.min(target, lim * 0.92 * KMH);
    if (this.track.def.rain) target *= 0.96;
    this.speed += clamp(target - this.speed, -PHYS.brake * dt * 0.5, PHYS.accel * dt * 0.6);
    this.z += this.speed * dt;
    const wob = Math.sin(this.t * 0.7 + this.i * 2) * 0.12;
    const tx = clamp(this.lane - seg.curve * 0.07 + wob, -0.7, 0.7);
    this.x += (tx - this.x) * Math.min(1, dt * 1.5);
    if (this.finishT == null && this.z >= this.track.finishZ) this.finishT = this.t;
    if (this.z > this.track.finishZ + ROAD.segLen * 40) this.finished = true;
  }

  /** Tempo total desta especial (para a classificação geral). */
  stageTime() {
    return this.finishT ?? this.t + Math.max(0, this.track.finishZ - this.z) / this.vAvg;
  }
}
