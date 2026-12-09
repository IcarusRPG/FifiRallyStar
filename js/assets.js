// Carregamento de imagens e preparação de variantes (rivais com outra cor, placas espelhadas).
import { MAX_TURN_FRAME } from './config.js';
export const IMG = {};
export let CAR = null; // metadados do carro (manifest)
const MUSIC = new Set(); // músicas que o pipeline gerou
/** Música do mapa; se ela ainda não existe (ex.: Pantanal), usa a de Goiás provisoriamente. */
export const musicFor = (name) => (MUSIC.has(name) ? name : 'goias');

const CAR_FRAMES = [];
for (let i = -7; i <= 7; i++) CAR_FRAMES.push(i === 0 ? 'turn0' : `turn${i > 0 ? '+' : ''}${i}`);
CAR_FRAMES.push('salto', 'drift-esq', 'drift-dir', 'danificado');

export const OBJ_NAMES = {
  goias: ['eucalipto', 'ipe-amarelo', 'arvore-retorcida', 'cupinzeiro', 'mourao-cerca', 'placa-curva'],
  jalapao: ['buriti', 'capim-dourado', 'duna', 'pedra-arenito', 'mourao-madeira', 'placa-curva'],
  pantanal: ['piuva', 'caranda', 'tuiuiu', 'jacare', 'porteira', 'placa-curva', 'guarda-corpo'],
};
// imagens que podem não existir (o jogo usa um substituto)
const OPTIONAL = new Set(['pantanal-guarda-corpo', 'ceu-pantanal-chuva']);
export const PORTRAITS = ['neutro', 'sorrindo', 'cerrado', 'assustado', 'rindo', 'gritando', 'suando', 'piscadela'];
const NOTES = ['esq1', 'esq2', 'esq3', 'esq4', 'esq5', 'esq6', 'dir1', 'dir2', 'dir3', 'dir4', 'dir5', 'dir6'];
const ALERTS = ['crista', 'salto', 'vau', 'pedras', 'cuidado', 'areia', 'lama', 'ponte'];
const LELINHO = ['feliz', 'turbo', 'focado', 'assustado', 'piscada', 'comemorando'];

function list() {
  const L = {
    titulo: 'art/titulo.jpg', destaque: 'art/cr7-destaque.jpg', parque: 'art/parque.jpg',
    podio: 'art/podio.jpg', logo: 'art/logo.png',
  };
  for (const r of Object.keys(OBJ_NAMES)) {
    for (const l of ['ceu', 'serra', 'vegetacao']) L[`${l}-${r}`] = `bg/${l}-${r}.png`;
    for (const o of OBJ_NAMES[r]) L[`${r}-${o}`] = `obj/${r}-${o}.png`;
  }
  L['ceu-pantanal-chuva'] = 'bg/ceu-pantanal-chuva.png';
  for (const f of CAR_FRAMES) L[`car-${f}`] = `car/cr7-${f}.png`;
  for (const p of PORTRAITS) L[`retrato-${p}`] = `hud/lelinho-${p}.png`;
  for (const n of NOTES) L[`nota-${n}`] = `hud/nota-${n}.png`;
  for (const a of ALERTS) L[`alerta-${a}`] = `hud/alerta-${a}.png`;
  for (const p of LELINHO) L[`lelinho-${p}`] = `lelinho/lelinho-${p}.png`;
  return L;
}

function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error(`Falha ao carregar ${src}`));
    im.src = src;
  });
}

export async function loadAll(onProgress) {
  const man = await fetch('assets/manifest.json').then((r) => r.json());
  CAR = man.car;
  for (const k of Object.keys(man.music || {})) MUSIC.add(k.replace(/\.mp3$/, ''));
  // opcionais só entram se o pipeline gerou o arquivo
  const entries = Object.entries(list()).filter(([k, rel]) => !OPTIONAL.has(k) || man.images[`img/${rel}`]);
  let done = 0;
  await Promise.all(entries.map(async ([k, rel]) => {
    IMG[k] = await loadImage(`assets/img/${rel}`);
    done++;
    onProgress?.(done / entries.length);
  }));
  buildVariants();
}

// ---- rivais: troca o matiz só dos pixels roxos (pneus e luzes ficam iguais)
export const RIVAL_COLORS = [
  { nome: 'vermelho', hue: 0, sat: 1.1 },
  { nome: 'azul', hue: 215, sat: 1.0 },
  { nome: 'verde', hue: 125, sat: 0.95 },
];
export const RIVAL_FRAMES = []; // RIVAL_FRAMES[i][frame] = canvas

function rgb2hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let h = 0, s = 0; const l = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
function hsl2rgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x]; else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

function tint(img, hue, satMul) {
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] < 10) continue;
    const [h, s, l] = rgb2hsl(p[i], p[i + 1], p[i + 2]);
    if (h > 255 && h < 345 && s > 0.22) {
      const [r, gg, b] = hsl2rgb(hue, Math.min(1, s * satMul), l);
      p[i] = r; p[i + 1] = gg; p[i + 2] = b;
    }
  }
  g.putImageData(d, 0, 0);
  return c;
}

function flip(img) {
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(img, 0, 0);
  return c;
}

function buildVariants() {
  RIVAL_FRAMES.length = 0;
  for (const col of RIVAL_COLORS) {
    const fr = {};
    for (const f of CAR_FRAMES) fr[f] = tint(IMG[`car-${f}`], col.hue, col.sat);
    RIVAL_FRAMES.push(fr);
  }
  // placa de curva aponta para a direita; versão espelhada para curvas à esquerda
  for (const r of Object.keys(OBJ_NAMES)) IMG[`${r}-placa-curva-esq`] = flip(IMG[`${r}-placa-curva`]);
  // sem o guarda-corpo do Pantanal, a ponte usa os mourões do Jalapão
  if (!IMG['pantanal-guarda-corpo']) IMG['pantanal-guarda-corpo'] = IMG['jalapao-mourao-madeira'];
}

export function carFrameName(turn) {
  const t = Math.max(-MAX_TURN_FRAME, Math.min(MAX_TURN_FRAME, Math.round(turn)));
  return t === 0 ? 'turn0' : `turn${t > 0 ? '+' : ''}${t}`;
}
