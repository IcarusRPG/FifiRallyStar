// Constantes do jogo: nome, tela lógica, estrada e física.
export const GAME_TITLE = 'Fifi Rally Rush';
export const GAME_SUBTITLE = 'Rota 321';
export const VERSION = '1.0.0';

// Tela lógica 16:9 com altura fixa; a largura cresce até 780 em telas mais largas.
export const H = 360;
export const MIN_W = 640;
export const MAX_W = 780;

export const PALETTE = {
  roxo: '#84397E', lilas: '#8E4F8C', terra: '#C45A2A', dourado: '#E3B04B',
  ceu: '#6FA8DC', verde: '#00703C', amarelo: '#F2E500',
  escuro: '#2A1530', escuro2: '#3D2145', branco: '#FFF6EC',
};

// Estrada pseudo-3D (técnica clássica: segmentos projetados de trás para frente)
export const ROAD = {
  segLen: 200,        // comprimento de cada segmento
  halfWidth: 750,     // meia largura da pista (unidades do mundo)
  rumbleLen: 3,       // faixas claras/escuras a cada 3 segmentos
  camHeight: 1000,
  fov: 100,
  drawDist: 300,      // segmentos desenhados (reduz sozinho se o fps cair)
  projX: 320,         // escala de projeção fixa (tela mais larga = mais cenário)
};
ROAD.camDepth = 1 / Math.tan((ROAD.fov / 2) * Math.PI / 180);
// o carro fica um pouco à frente da câmera, com as rodas ~16 px acima da borda de baixo
ROAD.playerZ = ROAD.camHeight * ROAD.camDepth * 1.1;

// Física (arcade). Velocidade interna em unidades/s; 1 km/h = 60 un/s.
export const KMH = 60;
export const PHYS = {
  vMax: 180 * KMH,
  vTurbo: 240 * KMH,
  vOffroad: 90 * KMH,
  manualBonus: 1.03,
  accel: 100 * KMH / 3.5 * 1.18, // compensado pela queda de aceleração perto do máximo
  brake: 180 * KMH / 2.0,
  coast: 22 * KMH,
  offroadDecel: 120 * KMH,
  turboTime: 4,
  turboCharges: 3,
  steer: 2.2,          // velocidade lateral (larguras de meia pista por segundo, no máximo)
  centrifugal: 0.34,
  grip: { asfalto: 1.0, terra: 0.85, cascalho: 0.75, areia: 0.65 },
  carHalfW: 0.27,      // meia largura do carro em meias-pistas
  xLimit: 2.4,
  jumpMinKmh: 150,
  driftMinKmh: 130,
  slipstream: 1.03,
};

// Marchas: velocidade máxima de cada uma (km/h) — câmbio manual dá ~3% a mais no fim
export const GEARS = [52, 88, 118, 146, 168, 185.4];

export const CAR_WORLD_W = 400; // largura do CR7 no mundo
