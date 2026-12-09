# Inventário e análise dos assets

Originais em `FRR/img` e `FRR/music` (nunca alterados). Tudo em `game/assets` é gerado por `python tools/build-assets.py`.

## Músicas

| Original | No jogo | Duração | Original | Gerado |
| --- | --- | --- | --- | --- |
| `Intro.mp3` | `music/intro.mp3` (abertura e título) | 1:45 | 2,4 MB · 185 kbps | 1,7 MB · 128 kbps |
| `BoxFifi.mp3` | `music/boxfifi.mp3` (menus e resultado) | 2:40 | 4,1 MB · 205 kbps | 2,6 MB · 128 kbps |
| `Goias.mp3` | `music/goias.mp3` (mapa Cerrado) | 2:40 | 3,7 MB · 183 kbps | 2,6 MB · 128 kbps |
| `Jalapão.mp3` | `music/jalapao.mp3` (mapa Jalapão) | 3:15 | 4,7 MB · 191 kbps | 3,1 MB · 128 kbps |

Nenhuma passava de 5 MB, mas todas foram recodificadas em 128 kbps para o pacote ficar abaixo de 20 MB (total final: ~18 MB).

## Imagens

| Original | Tamanho | Fundo | O que mostra / como foi usado |
| --- | --- | --- | --- |
| `Capa/Tela de título.png` | 1672×941 | opaco | Lelinho com joinha, CR7 saltando, cerrado e praia ao pôr do sol. **Fundo da tela de título** (`art/titulo.jpg`). |
| `Capa/logo do jogo.png` | 1774×887 | transparente | Logo "Fifi Rally Rush — Rota 321" com estrela. Carregamento, título, menu, créditos e ícones do app. |
| `Artes/CR7 — arte de destaque.png` | 1672×941 | opaco | CR7 levantando poeira, logos cashcash e bcj. Fundo do menu, resultado e ranking. |
| `Artes/Parque de assistência.png` | 1672×941 | opaco | Tenda roxa, mecânicos e Lelinho. Tela antes da largada e opções. |
| `Artes/Pódio.png` | 1672×941 | opaco | Lelinho no 1º lugar com champanhe. Tela de pódio e créditos. |
| `HUD/Elementos de HUD.png` | 1536×1024 | transparente | Velocímetro, painel TURBO (3 estrelas), diagrama de dano, cronômetro, posição "6º", minimapa, faixa "Anotações do navegador", **12 notas de curva** (esq 1–6, dir 1–6), **5 alertas** (crista, salto, vado, pedras, cuidado), logo pequeno e selo "Rota 321". Recortados: notas e alertas (`hud/nota-*.png`, `hud/alerta-*.png`). O resto do HUD é desenhado em código, usando a folha como referência de formas e cores. |
| `sprite/CR7 — sprite sheet.png` | 2172×724 | transparente | Linha de cima: **15 ângulos de trás**, numerados de 1 a 15: 1 = curva forte à esquerda, 8 = reto, 15 = curva forte à direita. Linha de baixo: **SALTO**, **DRIFT (ESQUERDA)**, **DRIFT (DIREITA)** e **DANIFICADO**, desenhados maiores e com câmera mais baixa. Etiquetas descartadas. |
| `sprite/lelinho — retratos para o HUD.png` | 1774×887 | transparente | 8 retratos 2×4: neutro, sorrindo, dentes cerrados, assustado (com poeira), rindo, gritando, suando (na poeira), piscadela (com bandeira). |
| `sprite/lelinho — folha de personagem.png` | 1536×1024 | branco | Pose grande (com cenário pintado atrás, por isso não foi usada), 6 vistas de corpo e **6 expressões de corpo inteiro**: feliz, turbo, focado, assustado, piscada, comemorando. Recortadas as 6 expressões (`lelinho/*.png`). |
| `Mapas/Céu*.png` | 2172×724 | opaco | Céu de Goiás (roxo → laranja, nuvens douradas) e do Jalapão (azul, nuvens brancas). |
| `Mapas/Serra*.png` | 2172×724 | azul `#0000FF` | Chapadões; a faixa de baixo é um roxo chapado, que fica escondido sob o chão. |
| `Mapas/Vegetação*.png` | 2172×724 | azul | Goiás: árvores do cerrado, ipês e arbustos floridos. Jalapão: buritis, arbustos e capim dourado. |
| `Mapas/ObjetoGoiás01..06.png` | 1254×1254 | azul | 01 eucalipto, 02 ipê amarelo, 03 árvore retorcida, 04 cupinzeiro, 05 mourão com arame, 06 placa de curva (seta para a direita). |
| `Mapas/ObjetoJalapão01..06.png` | 1254×1254 | azul | 01 buriti, 02 capim dourado, 03 duna pequena, 04 pedra de arenito, 05 mourão de madeira, 06 placa de curva. |

### Pantanal (v1.1)

| Original | Tamanho | Fundo | O que mostra / como foi usado |
| --- | --- | --- | --- |
| `Mapas/CéuPantanal.png` | 2172×724 | opaco | Fim de tarde: nuvens roxo-acinzentadas, raios de luz dourada e faixa laranja no horizonte. `bg/ceu-pantanal.png`. |
| `Mapas/CéuPantanalChuva.png` | 2172×724 | opaco | Céu carregado azul-acinzentado com riscos de chuva já pintados. Ativa a especial **Pantanal — Chuva** (`bg/ceu-pantanal-chuva.png`). |
| `Mapas/SerraPantanal.png` | 2172×724 | azul | Só uma faixa fina de morros baixos azulados (Serra do Amolar) na base; o resto é azul de fundo. Recortada **sem** a regra do azul dominante, porque os morros são azul-arroxeados de verdade (B ≈ 2,6 × R). |
| `Mapas/VegetaçãoPantanal.png` | — | — | **Não veio.** O pipeline monta uma faixa provisória: capões de mata desenhados em código atrás e carandás/piúvas recortados dos objetos na frente, espaçados e com emenda perfeita. |
| `Mapas/ObjetoPantanal01.png` | 1254×1254 | azul | Piúva (ipê-roxo) florida, tronco retorcido. `obj/pantanal-piuva.png`. |
| `Mapas/ObjetoPantanal02.png` | 1254×1254 | azul | Palmeira carandá, tronco alto e copa em leque. `obj/pantanal-caranda.png`. |
| `Mapas/ObjetoPantanal03.png` | 1254×1254 | azul | Tuiuiú em pé, de perfil. `obj/pantanal-tuiuiu.png`. |
| `Mapas/ObjetoPantanal04.png` | 1774×887 | azul | Jacaré deitado, de boca aberta, de perfil, com **sombra azul-escura** embaixo. `obj/pantanal-jacare.png`. |
| `Mapas/ObjetoPantanal05.png` | 1774×887 | azul | Porteira de fazenda fechada entre dois mourões, com **duas sombras azul-escuras** embaixo e vãos entre as tábuas. `obj/pantanal-porteira.png`. |
| `Mapas/ObjetoPantanal06.png` | 1254×1254 | azul | Placa amarela de curva à direita, enlameada. Espelhada no jogo para as curvas à esquerda. |
| `Mapas/ObjetoPantanal07.png` | — | — | **Não veio.** A ponte usa os mourões do Jalapão como guarda-corpo. |
| `music/Pantanal.mp3` | — | — | **Não veio.** O jogo toca `goias.mp3` no Pantanal até ela existir (basta pôr o arquivo em `FRR/music` e rodar o pipeline). |

Ícones novos do navegador, gerados pelo pipeline no estilo da folha de HUD (moldura roxa, desenho claro, rótulo em itálico): **VAU** (água do ícone "VADO", com o nome em português), **LAMA**, **PONTE** e **AREIA** (este faltava desde a V1).

## O que o pipeline faz

1. **Chroma key do azul**, com cor de fundo medida em cada imagem (o azul varia entre `#0005F7` e `#0210F3`). Na franja, o alfa sai proporcional à "azulice" e a cor é desmisturada do fundo, para não ficar contorno azul.
   **Remoção reforçada (v1.1, todos os mapas):** objetos e vegetação também perdem os pixels de azul dominante (B > 1,8 × R e B > 1,8 × G) que estão **ligados ao fundo** — as sombras azul-escuras embaixo dos objetos e nos vãos da porteira. Só os ligados ao fundo, porque os contornos escuros dos desenhos também são azulados e, soltos dentro do objeto, abririam buracos. A sombra no chão é feita pelo código.
2. **Fundo branco** da folha do Lelinho: remove só o branco ligado à borda, preservando estrelas e olhos brancos.
3. **Separação dos 15 quadros do CR7.** Na folha os carros se encostam, então a máscara é erodida até virar 15 "sementes", e cada pixel vai para a semente mais próxima.
4. **Normalização:** todos os quadros do carro ficam em 220×166, com o centro do corpo e a base das rodas na mesma âncora (`manifest.json → car.anchor`). Os 4 especiais foram reduzidos para casar com o corpo dos quadros de cima.
5. **Objetos:** sobra cortada, base encostada embaixo, escala de 30%.
6. **Céu, serra e vegetação** em 1440×480 (2× da tela lógica). A emenda é medida na borda e, se precisar, recebe uma transição espelhada de 24 px.
7. Artes opacas em JPG 1280×720; o resto em PNG otimizado; `manifest.json` com tamanhos e âncoras.
