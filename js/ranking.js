// Ranking: top 10 por mapa. Versão 1 local (localStorage).
// Para ligar um backend (ex.: PocketBase), troque RANKING_ONLINE e implemente as duas funções online.
export const RANKING_ONLINE = false;
export const RANKING_URL = ''; // ex.: 'https://seu-pocketbase/api/collections/frr_ranking/records'

const key = (map) => `frr.rank.${map}`;

function localTop(map) {
  try { return JSON.parse(localStorage.getItem(key(map)) || '[]'); } catch { return []; }
}

/** Retorna se o tempo entra no top 10 (antes de pedir as iniciais). */
export async function entraNoTop10(map, tempo) {
  const top = await buscarTop10(map);
  return top.length < 10 || tempo < top[top.length - 1].tempo;
}

/** Envia um tempo. Retorna a posição (1-10) ou null se não entrou. */
export async function enviarTempo(map, nome, tempo, estrelas = 0) {
  if (RANKING_ONLINE && RANKING_URL) {
    try {
      await fetch(RANKING_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mapa: map, nome, tempo, estrelas }),
      });
    } catch { /* cai para o local */ }
  }
  const top = localTop(map);
  const entry = { nome: nome.slice(0, 3).toUpperCase(), tempo, estrelas, data: Date.now() };
  top.push(entry);
  top.sort((a, b) => a.tempo - b.tempo);
  const cut = top.slice(0, 10);
  try { localStorage.setItem(key(map), JSON.stringify(cut)); } catch { /* ignora */ }
  const pos = cut.indexOf(entry);
  return pos >= 0 ? pos + 1 : null;
}

/** Top 10 do mapa, do mais rápido para o mais lento. */
export async function buscarTop10(map) {
  if (RANKING_ONLINE && RANKING_URL) {
    try {
      const r = await fetch(`${RANKING_URL}?filter=(mapa='${map}')&sort=tempo&perPage=10`);
      if (r.ok) {
        const j = await r.json();
        return (j.items || []).map((i) => ({ nome: i.nome, tempo: i.tempo, estrelas: i.estrelas }));
      }
    } catch { /* cai para o local */ }
  }
  return localTop(map);
}
