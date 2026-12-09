// Os 2 mapas da Versão 1. Cada traçado é uma sequência de trechos:
//   n      = comprimento em segmentos
//   c      = nota de curva do navegador: 0 reta; -1..-6 Esquerda (1 = mais fechada); +1..+6 Direita
//   hill   = variação de altura no trecho (unidades do mundo); ease = 'inout' | 'in' | 'out'
//   roll   = ondulação (amplitude) que volta à altura de origem no fim do trecho
//   s      = piso: 'terra' | 'cascalho' | 'areia' | 'asfalto'
//   deco   = objetos da beira [[nome, peso], ...] ; dens = chance por segmento e lado
//   signs  = placas de curva no lado de fora ; fence = mourões de cerca dos dois lados
//   exit   = objeto que pune quem sai da pista na saída da curva
//   alert  = nota extra do navegador ('crista' | 'salto' | 'areia' | 'pedras' | 'cuidado')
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

export const TRACKS = {
  goias: {
    id: 'goias',
    nome: 'Goiás — Cerrado',
    curto: 'Goiás',
    musica: 'goias',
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
    musica: 'jalapao',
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
};

export const TRACK_ORDER = ['goias', 'jalapao'];

// Regiões que aparecem no mapa como "Em breve" (posição relativa no mapa do Brasil desenhado)
export const SOON = [
  { nome: 'Pantanal', x: 0.34, y: 0.64 },
  { nome: 'Serras de Minas', x: 0.64, y: 0.7 },
  { nome: 'Caatinga', x: 0.77, y: 0.38 },
  { nome: 'Lençóis', x: 0.66, y: 0.17 },
];
export const MAP_POS = { goias: { x: 0.5, y: 0.58 }, jalapao: { x: 0.52, y: 0.4 } };