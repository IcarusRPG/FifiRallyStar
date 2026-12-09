// Opções e progresso salvos no localStorage.
import { TRACKS, TRACK_ORDER } from './tracks.js';
const KEY = 'frr.save.v1';
const perMap = (v) => Object.fromEntries(TRACK_ORDER.map((id) => [id, typeof v === 'function' ? v(id) : v]));

const DEFAULTS = {
  options: {
    music: 0.7, sfx: 0.8, voice: true,
    touchMode: 'botoes',      // 'botoes' | 'inclinacao'
    autoAccel: true,          // acelerador automático no celular
    gearbox: 'auto',          // 'auto' | 'manual' (só no computador)
    difficulty: 'normal',     // 'facil' | 'normal'
    controlsHint: true,       // legenda de teclas/botões na corrida (computador e controle)
  },
  progress: {
    unlocked: perMap((id) => !TRACKS[id].requires),
    stars: perMap(() => [false, false, false]),
    best: perMap(null),
    completed: perMap(false),
  },
  lastInitials: 'AAA',
};

function merge(base, extra) {
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return extra ?? base;
  const out = { ...base };
  for (const k of Object.keys(extra || {})) out[k] = merge(base[k], extra[k]);
  return out;
}

let data = load();
// quem já completou um mapa antes desta versão ganha o mapa seguinte liberado
for (const id of TRACK_ORDER) {
  const req = TRACKS[id].requires;
  if (req && data.progress.completed[req]) data.progress.unlocked[id] = true;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return merge(structuredClone(DEFAULTS), raw ? JSON.parse(raw) : {});
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* armazenamento cheio ou bloqueado */ }
}

export const options = () => data.options;
export const progress = () => data.progress;
export function setLastInitials(s) { data.lastInitials = s; save(); }
export const lastInitials = () => data.lastInitials;

export function setOption(k, v) { data.options[k] = v; save(); }

export function recordFinish(map, time, starsGot) {
  const p = data.progress;
  p.completed[map] = true;
  // libera as especiais que dependem desta (Goiás → Jalapão → Pantanal → Pantanal com chuva)
  for (const id of TRACK_ORDER) if (TRACKS[id].requires === map) p.unlocked[id] = true;
  starsGot.forEach((got, i) => { if (got) p.stars[map][i] = true; });
  const isRecord = p.best[map] == null || time < p.best[map];
  if (isRecord) p.best[map] = time;
  save();
  return isRecord;
}

// Fantasma do melhor tempo: [z, x] a cada 100 ms, compactado
export function saveGhost(map, samples) {
  try {
    const packed = samples.map(([z, x]) => [Math.round(z), Math.round(x * 100) / 100]);
    localStorage.setItem(`frr.ghost.${map}`, JSON.stringify(packed));
  } catch { /* ignora */ }
}
export function loadGhost(map) {
  try { return JSON.parse(localStorage.getItem(`frr.ghost.${map}`) || 'null'); } catch { return null; }
}
