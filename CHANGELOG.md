# Changelog

## 1.0.1 — 2026-12-09

- Câmera da estrada mais alta (altura 1600, horizonte a 38% da tela): a estrada é vista de cima, no mesmo ângulo do sprite do CR7, que não parece mais empinar.
- Carro com a base a 6% da borda de baixo (10% no celular, acima dos botões).
- Sprites de carro achatados para 0,87 na vertical, sem suavizar os pixels (jogador, rivais e fantasma).
- Sombra de corpo inteiro (trapézio arredondado, opacidade 0,35, borda suave), que acompanha a frente do carro nas curvas.
- Curva máxima limitada ao penúltimo ângulo do sprite.
- tools/car-shots.mjs e tools/car-panel.py: capturas em zoom do carro para comparar antes e depois.

## 1.0.0 — 2026-12-09 (Versão 1)

- [x] **Fase 1 — Inventário e análise visual:** os 27 arquivos de imagem e 4 músicas foram abertos e descritos em `docs/assets.md`, incluindo a ordem dos 15 ângulos do CR7, os 4 quadros especiais, os elementos da folha de HUD e o uso da pasta `Capa`.
- [x] **Fase 2 — Pipeline de assets:** `tools/build-assets.py` faz o chroma key do azul com descontaminação, remove o fundo branco, separa e normaliza os quadros do carro (âncora comum), corta os objetos, ajusta a emenda dos fundos, recodifica as músicas e gera o `manifest.json`. Pacote final: ~18 MB.
- [x] **Fase 3 — Motor:** estrada pseudo-3D por segmentos (curvas, morros, 4 pisos, faixas alternadas, neblina), fundo em 3 camadas com parallax, física arcade do CR7 (centrífuga ∝ v² × curva, aderência por piso, fora da pista, batidas, saltos, derrapagem, turbo com campo de visão aberto e linhas de velocidade, câmbio automático/manual), poeira em partículas, rivais com cor trocada, poeira de rival, vácuo e ultrapassagem, navegador com voz, estrelas Fifi e classificação geral com 19 pilotos.
- [x] **Fase 4 — Mapas:** Goiás (terra vermelha + cascalho, crista com salto, S com placas, reta dos ipês, Esquerda 2 com cupinzeiros, chegada com arco quadriculado) e Jalapão (buritis, capim dourado, 3 dunas com salto, areia fofa em Esquerda 4, reta de arenito, curvas fechadas, duna grande). O Jalapão só é liberado depois de completar Goiás.
- [x] **Fase 5 — HUD e telas:** velocímetro em arco com marcha, estrelas de turbo, nota do navegador com retrato do Lelinho (8 reações), cronômetro com diferença para o recorde, minimapa e posição. Telas: carregamento, abertura, título, menu, seleção de mapa (Brasil com 4 regiões "Em breve"), antes da largada, contagem, pausa, resultado com iniciais, pódio, ranking, opções e créditos.
- [x] **Fase 6 — Celular na horizontal:** aviso "Gire o celular", tela cheia e trava de orientação, PWA, botões de toque com multitoque, acelerador automático, inclinação, vibração, pausa automática, sem zoom e sem rolagem, área segura, ajuste automático de desempenho.
- [x] **Fase 7 — Áudio:** músicas em loop com troca suave; motor, turbo, derrapagem, areia, batida, salto, ultrapassagem, contagem, estrela e cliques gerados com Web Audio; volumes salvos.
- [x] **Fase 8 — Ranking e salvamento:** top 10 local por mapa, progresso e opções no `localStorage`, `ranking.js` pronto para backend (`RANKING_ONLINE`) e fantasma do melhor tempo.
- [x] **Fase 9 — Testes:** Playwright em PC 1920×1080, iPhone 844×390, Android 915×412 e retrato 390×844. Zero erros no console. Corrida completa automatizada: Goiás 2:28 (ritmo bom) / 2:45 (médio); Jalapão 2:24 / 2:39.
- [x] **Fase 10 — Publicação:** repositório no GitHub com GitHub Pages.
