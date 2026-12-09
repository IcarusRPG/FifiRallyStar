// Constantes do jogo: nome, tela lógica, estrada e física.
export const GAME_TITLE = 'Fifi Rally Rush';
export const GAME_SUBTITLE = 'Rota 321';
export const VERSION = '1.1.0';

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
  camHeight: 1600,    // câmera alta: a estrada é vista de cima, no mesmo ângulo do sprite do CR7
  drawDist: 300,      // segmentos desenhados (reduz sozinho se o fps cair)
  projX: 320,         // escala de projeção fixa (tela mais larga = mais cenário)
  horizon: H * 0.38,  // horizonte em terreno plano (~38% da altura, como nos clássicos de 16 bits)
  carPx: 112,         // largura do CR7 na tela (pixels lógicos)
  // "inclinação" da câmera: quanto o chão perto do carro aparece achatado. É definida pelo campo de
  // visão (camDepth × projX); menor = mais de cima. 235 ≈ fov 107°.
  lens: 235,
};
{
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  if (q?.get('lente')) ROAD.lens = Number(q.get('lente'));
  if (q?.get('camh')) ROAD.camHeight = Number(q.get('camh'));
}
ROAD.camDepth = ROAD.lens / ROAD.projX;
ROAD.fov = (2 * Math.atan(1 / ROAD.camDepth) * 180) / Math.PI;
// o carro fica à distância em que sua largura no mundo vira `carPx` na tela
ROAD.playerZ = (400 * ROAD.lens) / ROAD.carPx;

/** Base das rodas do CR7 na tela; a escala vertical da projeção se ajusta para o chão bater nela. */
export function setCarBase(y) {
  ROAD.carBaseY = y;
  ROAD.projY = ((y - ROAD.horizon) * ROAD.playerZ) / (ROAD.camDepth * ROAD.camHeight);
}
setCarBase(H * 0.94); // ~6% acima da borda de baixo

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
  grip: { asfalto: 1.0, terra: 0.85, cascalho: 0.75, areia: 0.65, lama: 0.55, vau: 0.6, ponte: 0.95 },
  // pisos com velocidade máxima própria (km/h), normal e com turbo
  surfMax: { lama: 150, vau: 100 },
  surfTurbo: { lama: 220, vau: 130 },
  vauEntryKmh: 120,    // entrar no vau acima disso dá um tranco
  vauEntryLoss: 0.15,  // perde 15% da velocidade no tranco
  rainGrip: 0.9,       // chuva: aderência −10% em todos os pisos
  carHalfW: 0.27,      // meia largura do carro em meias-pistas
  xLimit: 2.4,
  jumpMinKmh: 150,
  driftMinKmh: 130,
  slipstream: 1.03,
};

// Marchas: velocidade máxima de cada uma (km/h) — câmbio manual dá ~3% a mais no fim
export const GEARS = [52, 88, 118, 146, 168, 185.4];

export const CAR_WORLD_W = 400; // largura do CR7 no mundo
// ângulo máximo do sprite nas curvas: o último (±7) gira demais e parece empinar, então para no penúltimo
export const MAX_TURN_FRAME = 6;
// fator vertical dos sprites de carro (mostra menos teto; mesmo valor em todos os quadros)
export const CAR_FLAT = 0.87;
