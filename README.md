# Fifi Rally Rush — Rota 321

Jogo de rally arcade da **Fifi Rally Team**, inspirado nos clássicos de corrida pseudo-3D dos anos 90: câmera atrás do carro, estrada até o horizonte, curvas que jogam o carro para fora, turbo limitado e música grudenta. É rally: você corre **contra o cronômetro**, da largada até a chegada, sem voltas.

- **Piloto:** Lelinho (versão cartoon do piloto Lélio Jr.)
- **Carro:** Century CR7 roxo, nº 321, com as marcas CashCash e bcj
- **Versão 1:** 2 especiais, **Goiás (Cerrado)** e **Jalapão**. O Jalapão é liberado depois de completar Goiás.

**Jogar:** https://game.icarusrpg.com.br/FifiRallyStar/

## Como jogar

Chegue ao fim da especial no menor tempo possível. Três rivais largam antes de você: alcance-os e ultrapasse-os. Quando estiver perto de um rival, a poeira dele atrapalha a visão. Ficar no vácuo dá um pouco mais de velocidade.

- **Turbo:** 3 cargas por especial, 4 s cada (até 240 km/h). Use nas retas: em curva, joga o carro para fora.
- **Navegador:** no topo da tela aparece a próxima nota, uns 2 s antes do trecho. Esquerda/Direita 1 a 6 (1 = mais fechada), Crista, Salto, Areia, Pedras e Cuidado. Pode ser falada, se o aparelho tiver voz em português.
- **Saltos:** cristas a mais de 150 km/h fazem o carro voar. Aterrissar virando, ou fora da pista, custa 10% da velocidade.
- **Fora da pista**, a velocidade máxima cai para 90 km/h. **Batida** em árvore, placa ou pedra corta a velocidade para 25%.
- **Estrelas Fifi:** 3 por especial, fora da linha ideal. Pegar custa tempo e conta no seu progresso.
- **Ranking:** top 10 de cada mapa, com 3 iniciais estilo arcade, e o **fantasma** do seu melhor tempo correndo junto.

## Controles

| | Computador | Gamepad | Celular (na horizontal) |
| --- | --- | --- | --- |
| Acelerar | ↑ ou X | A | automático (nas Opções dá para ter botão) |
| Frear | ↓ ou Z | B | botão FREIO (direita, embaixo) |
| Virar | ← → | direcional ou analógico | ◀ ▶ (esquerda) ou inclinação |
| Turbo | Espaço | Y | botão TURBO (direita, acima do freio) |
| Marchas (manual) | A / S | LB / RB | — |
| Pausa | Esc ou P | Start | botão II no topo |

Os menus funcionam por toque, mouse, teclado (setas + Enter, Esc volta) e gamepad.

No celular o jogo pede tela cheia e trava a orientação na horizontal (no iPhone, gire o aparelho). Também dá para instalar como app pelo menu do navegador ("Adicionar à tela inicial").

## Rodar localmente

Não há etapa de build: são arquivos estáticos (HTML5 Canvas 2D + JavaScript ES modules).

```powershell
python -m http.server 8000
```

Depois abra http://localhost:8000. Precisa ser por um servidor: abrir o `index.html` direto do disco não carrega os módulos.

Parâmetros úteis na URL: `?fps` mostra fps e tempo por quadro; `?tela=corrida&mapa=jalapao` vai direto para uma corrida; `&auto=1` liga o piloto automático.

## Regerar os assets

Os originais ficam **fora** do repositório, na pasta-mãe (`FRR/img` e `FRR/music`), e nunca são alterados.

```powershell
python tools/build-assets.py
```

Requer Python 3.10+ com `pillow`, `numpy` e `scipy`, e `ffmpeg` no PATH para as músicas. Use `--src CAMINHO` se os originais estiverem em outra pasta, e `--skip-music` para não recodificar as músicas. A análise de cada imagem está em [docs/assets.md](docs/assets.md).

## Testes

```powershell
npm install
```

```powershell
node tools/test-playwright.mjs
```

Os testes sobem um servidor local, usam o Microsoft Edge instalado, tiram capturas em PC 1920×1080, iPhone 844×390, Android 915×412 e retrato 390×844 (pasta `test-shots/`), conferem o console e correm as 2 especiais com piloto automático.

## Estrutura

```
index.html               página única do jogo
manifest.webmanifest     PWA: tela cheia, horizontal
sw.js                    cache para jogar offline depois da 1ª visita
css/style.css            tela, fontes, aviso "Gire o celular"
js/main.js               loop, escala da tela, transições, desempenho
js/config.js             constantes (tela lógica 640×360, estrada, física)
js/road.js               construção do traçado e desenho pseudo-3D
js/tracks.js             os 2 mapas (trechos, objetos, cores)
js/player.js             física do CR7
js/rivals.js             rivais
js/race.js               uma especial: navegador, estrelas, poeira, fantasma, piloto automático
js/hud.js                HUD e botões de toque
js/input.js              teclado, gamepad, toque, inclinação
js/audio.js              músicas + efeitos gerados com Web Audio + voz do navegador
js/ranking.js            ranking (local; pronto para ligar um backend)
js/save.js               opções e progresso no localStorage
js/screens.js            todas as telas
assets/                  imagens, músicas, fontes e ícones gerados
docs/assets.md           inventário e análise dos assets
tools/build-assets.py    pipeline de assets
tools/test-playwright.mjs testes automatizados
```

### Ranking online (depois)

`js/ranking.js` expõe `enviarTempo(mapa, nome, tempo, estrelas)` e `buscarTop10(mapa)`. Para usar um backend (ex.: PocketBase), ligue `RANKING_ONLINE = true` e preencha `RANKING_URL`. O resto do jogo não muda.

## Créditos

Fifi Rally Team · CashCash · bcj · piloto Lélio Jr. Fontes: Press Start 2P e Silkscreen (SIL Open Font License, em `assets/fonts`).
