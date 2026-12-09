// Os 2 mapas da Versão 1. Cada traçado é uma sequência de trechos:
//   n      = comprimento em segmentos
//   c      = nota de curva do navegador: 0 reta; -1..-6 Esquerda (1 = mais fechada); +1..+6 Direita
//   hill   = variação de altura no trecho (unidades do mundo); ease = 'inout' | 'in' | 'out'
//   roll   = ondulação (amplitude) que volta à altura de origem no fim do trecho
//   s      = piso: 'terra' | 'cascalho' | 'areia' | 'asfalto' | 'lama' | 'vau' | 'ponte'
//   bridge = ponte de madeira (guarda-corpos colados e água dos lados) ; animals = tuiuiús e jacarés na beira
//   deco   = objetos da beira [[nome, peso], ...] ; dens = chance por segmento e lado
//   signs  = placas de curva no lado de fora ; fence = mourões de cerca dos dois lados
//   exit   = objeto que pune quem sai da pista na saída da curva
//   alert  = nota extra do navegador ('crista' | 'salto' | 'areia' | 'pedras' | 'cuidado' | 'vau' | 'lama' | 'ponte')
//   jump   = o primeiro segmento é uma crista de salto ; star = 'L' | 'R' (estrela Fifi)

// Tamanho no mundo de cada objeto (altura) e fração da largura que bate (0 = não bate)
export const OBJECTS = {
  goias: {
    eucalipto: { h: 3900, hit: 0.22 },
    'ipe-amarelo': { h: 2900, hit: 0.18 },
    'arvore-retorcida': { h: 2500, hit: 0.2 },
    cupinzeiro: { h: 1150, hit: 0.75 },
    'mourao-cerca': { h: 560, hit: 0.35 },
    'placa-curva': { h: 950, hit: 0.3 },
  },
  jalapao: {
    buriti: { h: 4000, hit: 0.18 },
    'capim-dourado': { h: 480, hit: 0 },
    duna: { h: 700, hit: 0, slow: true },
    'pedra-arenito': { h: 950, hit: 0.8 },
    'mourao-madeira': { h: 560, hit: 0.35 },
    'placa-curva': { h: 950, hit: 0.3 },
  },
  pantanal: {
    piuva: { h: 2900, hit: 0.18 },
    caranda: { h: 3900, hit: 0.15 },
    // bichos: bater conta como batida, mas o bicho só foge (voa ou desliza), sem dano
    tuiuiu: { h: 900, hit: 0.45, animal: 'voa' },
    jacare: { h: 330, hit: 0.75, animal: 'desliza', edge: true },
    // porteira: ~1/3 da altura do carandá; x é a borda de dentro (objeto largo)
    porteira: { h: 1300, hit: 0.9, edge: true },
    'placa-curva': { h: 950, hit: 0.3 },
    // a batida no guarda-corpo é tratada pela física da ponte
    'guarda-corpo': { h: 520, hit: 0, edge: true },
  },
};

const G = {
  euc: [['eucalipto', 5], ['arvore-retorcida', 2], ['cupinzeiro', 1]],
  mix: [['eucalipto', 3], ['ipe-amarelo', 2], ['arvore-retorcida', 3], ['cupinzeiro', 1]],
  ipe: [['ipe-amarelo', 6], ['eucalipto', 2], ['cupinzeiro', 1]],
  ret: [['arvore-retorcida', 6], ['cupinzeiro', 2], ['ipe-amarelo', 1]],
  cup: [['cupinzeiro', 5], ['arvore-retorcida', 2]],
};

const J = {
  bur: [['buriti', 5], ['capim-dourado', 4]],
  cap: [['capim-dourado', 6], ['buriti', 2], ['pedra-arenito', 1]],
  dun: [['duna', 5], ['pedra-arenito', 3], ['capim-dourado', 2]],
  ped: [['pedra-arenito', 5], ['capim-dourado', 3], ['buriti', 1]],
  mix: [['buriti', 3], ['capim-dourado', 3], ['pedra-arenito', 2], ['duna', 1]],
};

const PA = {
  car: [['caranda', 5], ['piuva', 2]],
  mix: [['caranda', 3], ['piuva', 3]],
  piu: [['piuva', 6], ['caranda', 2]],
};

// Pantanal: terra batida escura; lama, vau e ponte têm cores próprias (tabela do prompt do Mapa 3)
const PANTANAL_COLORS = {
  road: ['#8A6440', '#7E5A39'],
  ground: ['#5E7F2E', '#52712A'],
  rumble: ['#CFC3A0', '#8A6440'],
  cascalho: ['#8E7A62', '#827058'],
  areia: ['#C9A46A', '#BD9860'],
  fog: '#E8A25C',
  dust: '#9C7A52',
  surf: {
    lama: { road: ['#6B4A2B', '#5E4025'], ground: ['#5E7F2E', '#52712A'], rumble: ['#CFC3A0', '#6B4A2B'] },
    vau: { road: ['#4F7E8C', '#45707D'], ground: ['#5E7F2E', '#52712A'], rumble: ['#CFC3A0', '#4F7E8C'] },
    ponte: { road: ['#8A6A44', '#7A5C3A'], ground: ['#4F7E8C', '#45707D'], rumble: ['#5A4128', '#8A6A44'] },
  },
  splash: { lama: '#4A3220', vau: '#D8ECF2' },
};

/** Escurece todas as cores (strings #rrggbb) de um objeto de cores, recursivamente. */
function darken(o, k) {
  if (typeof o === 'string') {
    const n = parseInt(o.slice(1), 16);
    const f = (v) => Math.round(v * k).toString(16).padStart(2, '0');
    return `#${f((n >> 16) & 255)}${f((n >> 8) & 255)}${f(n & 255)}`;
  }
  if (Array.isArray(o)) return o.map((v) => darken(v, k));
  return Object.fromEntries(Object.entries(o).map(([key, v]) => [key, darken(v, k)]));
}

export const TRACKS = {
  goias: {
    id: 'goias',
    nome: 'Goiás — Cerrado',
    curto: 'Goiás',
    desc: 'Terra vermelha e cascalho',
    musica: 'goias',
    skyTop: '#6E1FA0',
    fence: 'mourao-cerca',
    seed: 321,
    scale: 1.2,
    piso: 'terra',
    colors: {
      road: ['#C45A2A', '#B04E22'],
      ground: ['#8A8A2E', '#7C7C28'],
      rumble: ['#E8D9B5', '#C45A2A'],
      cascalho: ['#9C7B60', '#8E6E55'],
      areia: ['#E0A65A', '#D49A50'],
      fog: '#E58A4E',
      dust: '#C9763F',
    },
    rivalKmh: [140, 150, 160],
    sections: [
      { n: 90, c: 0, fence: true, start: true, deco: G.euc, dens: 0.05 },
      { n: 130, c: 0, hill: 500, deco: G.euc },
      { n: 260, c: 5, signs: true, deco: G.euc },
      { n: 130, c: 0, hill: -500, deco: G.euc },
      { n: 280, c: -5, deco: G.euc, star: 'R' },
      { n: 150, c: 0, deco: G.euc },
      { n: 260, c: 4, signs: true, deco: G.euc },
      { n: 120, c: 0, deco: G.mix },
      { n: 260, c: -4, signs: true, deco: G.euc },
      { n: 150, c: 0, hill: 600, deco: G.mix },
      // subida longa terminando numa crista com salto
      { n: 450, c: 0, hill: 3600, deco: G.mix },
      { n: 110, c: 0, hill: 1300, ease: 'in', alert: 'salto', deco: G.mix, dens: 0.12 },
      { n: 70, c: 0, hill: -2300, ease: 'out', jump: true, deco: G.mix, dens: 0.12 },
      { n: 120, c: 0, hill: -800, deco: G.mix },
      // S com placas
      { n: 220, c: 3, signs: true, deco: G.mix },
      { n: 220, c: -3, signs: true, deco: G.mix, star: 'L' },
      { n: 100, c: 0, deco: G.ipe },
      // reta longa com ipês: lugar do turbo
      { n: 760, c: 0, roll: 700, deco: G.ipe, dens: 0.3 },
      { n: 150, c: 0, alert: 'cuidado', deco: G.ipe },
      // curva fechada com cupinzeiros na saída
      { n: 200, c: -2, signs: true, deco: G.euc, exit: 'cupinzeiro' },
      { n: 110, c: 0, deco: G.cup },
      // trecho de cascalho
      { n: 200, c: 4, s: 'cascalho', alert: 'pedras', deco: G.ret },
      { n: 120, c: 0, s: 'cascalho', deco: G.ret },
      { n: 200, c: -3, s: 'cascalho', signs: true, deco: G.ret },
      { n: 120, c: 0, s: 'cascalho', deco: G.ret, star: 'R' },
      { n: 200, c: 3, s: 'cascalho', signs: true, deco: G.ret },
      { n: 160, c: -5, s: 'cascalho', deco: G.ret },
      { n: 100, c: 0, s: 'cascalho', deco: G.ret },
      // descida, curva longa e chegada
      { n: 400, c: 0, hill: -3600, deco: G.mix },
      { n: 420, c: 4, signs: true, deco: G.euc },
      { n: 330, c: 0, fence: true, finish: true, deco: G.euc, dens: 0.05 },
    ],
  },

  jalapao: {
    id: 'jalapao',
    nome: 'Jalapão — Tocantins',
    curto: 'Jalapão',
    desc: 'Terra batida e areia fofa',
    requires: 'goias',
    musica: 'jalapao',
    skyTop: '#0655F2',
    fence: 'mourao-madeira',
    seed: 77,
    scale: 1.32,
    piso: 'terra',
    colors: {
      road: ['#E0A65A', '#D49A50'],
      ground: ['#C9A23C', '#BD9634'],
      rumble: ['#F2E7C9', '#E0A65A'],
      areia: ['#EFC98A', '#E6BD7A'],
      cascalho: ['#B8875A', '#AB7B50'],
      fog: '#9FD4F0',
      dust: '#E9BF7C',
    },
    rivalKmh: [140, 150, 160],
    sections: [
      { n: 90, c: 0, fence: true, start: true, deco: J.bur, dens: 0.06 },
      { n: 200, c: 0, hill: 400, deco: J.bur },
      { n: 240, c: -4, signs: true, deco: J.cap },
      { n: 120, c: 0, deco: J.cap },
      { n: 240, c: 4, signs: true, deco: J.cap, star: 'L' },
      { n: 120, c: 0, hill: -400, deco: J.bur },
      { n: 220, c: -5, deco: J.cap },
      { n: 120, c: 0, alert: 'cuidado', deco: J.mix },
      // zona de dunas: 3 cristas seguidas com salto
      { n: 90, c: 0, hill: 900, ease: 'in', s: 'areia', alert: 'crista', deco: J.dun, dens: 0.18 },
      { n: 60, c: 0, hill: -900, ease: 'out', s: 'areia', jump: true, deco: J.dun, dens: 0.18 },
      { n: 80, c: 0, s: 'areia', deco: J.dun },
      { n: 90, c: 0, hill: 1000, ease: 'in', s: 'areia', alert: 'salto', deco: J.dun, dens: 0.18 },
      { n: 60, c: 0, hill: -1000, ease: 'out', s: 'areia', jump: true, deco: J.dun, dens: 0.18 },
      { n: 80, c: 0, s: 'areia', deco: J.dun, star: 'R' },
      { n: 90, c: 0, hill: 1100, ease: 'in', s: 'areia', alert: 'salto', deco: J.dun, dens: 0.18 },
      { n: 60, c: 0, hill: -1100, ease: 'out', s: 'areia', jump: true, deco: J.dun, dens: 0.18 },
      { n: 120, c: 0, deco: J.mix },
      // areia fofa em curva longa
      { n: 460, c: -4, s: 'areia', alert: 'areia', signs: true, deco: J.dun },
      { n: 120, c: 0, deco: J.ped },
      // reta com pedras de arenito: lugar do turbo
      { n: 720, c: 0, roll: 600, alert: 'pedras', deco: J.ped, dens: 0.28 },
      { n: 150, c: 0, alert: 'cuidado', deco: J.ped },
      // curvas fechadas com placas
      { n: 200, c: 2, signs: true, deco: J.cap, exit: 'pedra-arenito' },
      { n: 90, c: 0, deco: J.cap },
      { n: 220, c: -3, signs: true, deco: J.cap },
      { n: 150, c: 0, deco: J.bur },
      { n: 300, c: 5, deco: J.bur, hill: 300 },
      { n: 300, c: -4, signs: true, deco: J.mix, star: 'L' },
      { n: 250, c: 0, s: 'areia', deco: J.mix, hill: -300 },
      { n: 280, c: 3, signs: true, deco: J.cap },
      { n: 150, c: 0, deco: J.bur },
      // última duna com salto grande e chegada
      { n: 160, c: 0, hill: 1800, ease: 'in', s: 'areia', alert: 'salto', deco: J.dun, dens: 0.16 },
      { n: 90, c: 0, hill: -1800, ease: 'out', s: 'areia', jump: true, deco: J.dun, dens: 0.16 },
      { n: 330, c: 0, fence: true, finish: true, deco: J.bur, dens: 0.06 },
    ],
  },

  pantanal: {
    id: 'pantanal',
    nome: 'Pantanal — Mato Grosso do Sul',
    curto: 'Pantanal',
    desc: 'Lama, vau e ponte de madeira',
    requires: 'jalapao',
    musica: 'pantanal',
    skyTop: '#4B2A6E',
    fence: 'porteira',
    fenceStep: 26,
    fenceX: 1.3,
    seed: 2024,
    scale: 1.45,
    refKmh: 144,
    piso: 'terra',
    colors: PANTANAL_COLORS,
    sections: [
      // largada na lama, com porteiras nas laterais
      { n: 90, c: 0, s: 'lama', fence: true, start: true, deco: PA.car, dens: 0.05 },
      { n: 110, c: 0, s: 'lama', deco: PA.car },
      // curvas suaves entre carandás e piúvas
      { n: 240, c: -5, deco: PA.mix },
      { n: 100, c: 0, deco: PA.car },
      { n: 240, c: 4, signs: true, deco: PA.mix },
      { n: 110, c: 0, deco: PA.car },
      // primeiro vau, em reta
      { n: 90, c: 0, s: 'vau', alert: 'vau', deco: PA.car, dens: 0.05 },
      { n: 80, c: 0, deco: PA.piu },
      // reta longa com piúvas floridas: lugar do turbo
      { n: 720, c: 0, roll: 300, deco: PA.piu, dens: 0.3 },
      { n: 60, c: 0, deco: PA.piu, dens: 0.04 },
      // ponte de madeira longa e reta
      { n: 260, c: 0, s: 'ponte', alert: 'ponte', bridge: true },
      { n: 120, c: 0, deco: PA.car, star: 'R' },
      // S na lama com placas
      { n: 220, c: 3, s: 'lama', alert: 'lama', signs: true, deco: PA.mix },
      { n: 220, c: -3, s: 'lama', signs: true, deco: PA.mix },
      { n: 100, c: 0, deco: PA.car },
      // segundo vau, em curva (o carro escorrega)
      { n: 240, c: -4, s: 'vau', alert: 'vau', deco: PA.car, dens: 0.05, star: 'L' },
      { n: 100, c: 0, deco: PA.car },
      // tuiuiús e jacarés na beira da pista
      { n: 440, c: 0, roll: 200, animals: true, alert: 'cuidado', deco: PA.car, dens: 0.06, star: 'R' },
      { n: 120, c: 0, deco: PA.mix },
      // curva fechada com porteiras na saída
      { n: 200, c: 2, signs: true, deco: PA.car, exit: 'porteira' },
      { n: 120, c: 0, deco: PA.mix },
      { n: 300, c: -4, signs: true, deco: PA.mix },
      { n: 200, c: 0, s: 'lama', deco: PA.car },
      { n: 280, c: 5, deco: PA.mix },
      // reta final e chegada
      { n: 330, c: 0, fence: true, finish: true, deco: PA.car, dens: 0.05 },
    ],
  },
};

// Pantanal com chuva: mesmo traçado, ranking/fantasma próprios, aderência −10%, cores ~15% mais escuras
TRACKS['pantanal-chuva'] = {
  ...TRACKS.pantanal,
  id: 'pantanal-chuva',
  art: 'pantanal',
  nome: 'Pantanal — Chuva',
  curto: 'P. Chuva',
  desc: 'Lama, vau e ponte, com chuva',
  requires: 'pantanal',
  rain: true,
  refKmh: 147,
  sky: 'ceu-pantanal-chuva',
  skyTop: '#26323F',
  tint: 'rgba(30,40,60,0.18)',
  fogStart: 0.18,
  fogMax: 0.75,
  colors: { ...darken(PANTANAL_COLORS, 0.85), fog: '#6E7C88', splash: PANTANAL_COLORS.splash },
};

export const TRACK_ORDER = ['goias', 'jalapao', 'pantanal', 'pantanal-chuva'];

// Regiões que aparecem no mapa como "Em breve" (posição relativa no mapa do Brasil desenhado)
export const SOON = [
  { nome: 'Serras de Minas', x: 0.64, y: 0.7 },
  { nome: 'Caatinga', x: 0.77, y: 0.38 },
  { nome: 'Lençóis', x: 0.66, y: 0.17 },
];
export const MAP_POS = {
  goias: { x: 0.5, y: 0.58 }, jalapao: { x: 0.52, y: 0.4 },
  pantanal: { x: 0.33, y: 0.62 }, 'pantanal-chuva': { x: 0.44, y: 0.84 },
};
