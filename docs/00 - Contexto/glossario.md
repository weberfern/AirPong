---
tipo: contexto
area: projeto
status: ativo
tokens: baixo
fonte: []
atualizado: 2026-12-26
tags: [glossario, dominio, visao-computacional, fisica]
---

> [!tldr] TL;DR
> Dicionário dos termos de visão computacional e mecânicas do *Webcam Air Hockey*. Evita reexplicar conceitos recorrentes entre sessões; sempre que um termo novo surgir em outra nota, registre-o aqui.

# Glossário

| Termo | Significado | Nota relacionada |
|---|---|---|
| **Hand Landmarks** | Conjunto de 21 pontos anatômicos (x, y, z normalizados) retornados pelo MediaPipe Hand Landmarker para cada mão detectada (`numHands: 2`). | [[pipeline-visao-e-gameloop]] |
| **Centro da Palma / Landmark 9** | Articulação MCP do dedo médio (índice `9`), usada como âncora estável para posicionar o taco (*mallet*) por oscilar menos que pontas de dedos. | [[pipeline-visao-e-gameloop]] |
| **Espelhamento Horizontal** | Inversão do eixo X no preview (`scaleX(-1)`) e nas coordenadas (`1 - x`) para que movimentos à direita/esquerda reflitam naturalmente o jogador. | [[pipeline-visao-e-gameloop]] |
| **Mapeamento Cover** | Conversão das coordenadas normalizadas da webcam para o Canvas compensando o recorte causado por `object-fit: cover` em telas widescreen, preservando alinhamento 1:1 com a mão. | [[pipeline-visao-e-gameloop]] |
| **Smoothing Adaptativo** | Filtro de suavização tipo *One-Euro*: reduz tremor quando a mão está quase parada e eleva a responsividade em rebatidas rápidas. | [[pipeline-visao-e-gameloop]] |
| **Colisão Círculo-Círculo com Impulso** | Resposta física entre taco e disco que separa sobreposição e transfere a velocidade vetorial do taco para o disco (batida forte = disco mais rápido), respeitando velocidade máxima. | [[pipeline-visao-e-gameloop]] |
| **Rebote de Mesa** | Reflexão elástica (com leve perda de energia/atrito) do disco nas bordas laterais e de fundo da mesa, exceto nas aberturas dos gols. | [[pipeline-visao-e-gameloop]] |
| **Game Loop** | Ciclo contínuo via `requestAnimationFrame` com *delta time* desacoplado do FPS de inferência da IA, evitando travar renderização ou física quando o tracking oscila. | [[adr-002-mediapipe-web-canvas]] |
| **Placar / Match Point** | Contagem de gols da partida (primeiro a alcançar **7 gols** vence); o último gol necessário caracteriza o *match point* e o fim leva ao estado `GAME_OVER` com persistência em `localStorage`. | [[visao-geral]] |
