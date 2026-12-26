---
tipo: contexto
area: projeto
status: ativo
tokens: baixo
fonte:
  - package.json
  - index.html
  - src/main.ts
  - src/game/engine.ts
atualizado: 2026-12-26
tags: [overview, stack, air-hockey, mediapipe]
---

> [!tldr] TL;DR
> **Webcam Air Hockey** é um jogo arcade 2D neon no navegador onde a palma da mão na webcam atua como taco (*mallet*) para rebater o disco (*puck*). Roda 100% no cliente em TypeScript + HTML5 Canvas 2D + `@mediapipe/tasks-vision` (até 2 mãos) + Web Audio API, com fallback para mouse/toque e recordes em `localStorage`.

# Visão Geral do Projeto

## O que é
Jogo estilo *Air Hockey / Pong* com estética neon escura e resposta física baseada na velocidade real da mão. Permite partidas rápidas de até 7 gols contra IA progressiva ou 2 jogadores locais na mesma webcam, sem backend e sem instalação.

## Stack
| Camada | Tecnologia |
|---|---|
| Frontend / Build | TypeScript + Vite |
| Renderização | HTML5 Canvas 2D (`requestAnimationFrame` com *delta time*) |
| Visão Computacional | `@mediapipe/tasks-vision` (Hand Landmarker, `numHands: 2`, WebAssembly/GPU com fallback CPU) |
| Áudio | Web Audio API (efeitos sonoros sintetizados, sem MP3 externos) |
| Persistência | Estado em memória + `localStorage` (recordes/placar histórico) |

## Pipeline de captura da câmera (resumo)
`Webcam (espelhada)` → `MediaPipe Hand Landmarker (Landmark 9)` → `Mapeamento Cover + Smoothing Adaptativo` → `Posição/Velocidade dos Tacos` → `Física do Disco & Colisão` → `Canvas 2D / Web Audio`. Detalhes completos em [[pipeline-visao-e-gameloop]].

## Modos de jogo
- **`1 JOGADOR (vs IA)`**: a mão controla o taco da esquerda contra uma IA de dificuldade progressiva.
- **`2 JOGADORES (LOCAL)`**: duas mãos na mesma webcam — mão no lado esquerdo controla J1 (azul) e mão no lado direito controla J2 (rosa/vermelho).
- **Fallback Mouse / Toque**: acionado automaticamente ou por escolha caso não haja webcam ou permissão seja negada.

## Estados / Telas
1. `IDLE_PERMISSION`: solicita acesso à webcam, carrega o Hand Landmarker, permite escolher modo (1P vs IA / 2P Local / Mouse) e exibe favicon SVG próprio.
2. `MENU`: preview da webcam ao fundo com overlay neon da mesa e botões para iniciar.
3. `PLAYING`: mesa neon, disco com rastro, tacos por jogador, partículas/faíscas, *screen shake* nos gols, placar até 7, pausa rápida e mini-preview discreto da webcam.
4. `GAME_OVER`: vencedor, placar final, recorde salvo em `localStorage` e revanche rápida.

## Como rodar (dev)
```bash
npm install
npm run dev      # servidor local (webcam exige localhost ou HTTPS)
npm run build    # tsc --noEmit && vite build
```

## Estrutura do código
- `src/vision/` → `handTracker.ts` (webcam, MediaPipe, compensação `cover`), `oneEuroFilter.ts`
- `src/game/` → `types.ts`, `engine.ts` (loop/estados), `physics.ts`, `ai.ts`
- `src/render/` → `canvasRenderer.ts` (mesa neon, partículas, rastro, *screen shake*, mini-cam)
- `src/audio/` → `synthAudio.ts` (Web Audio API)
- `src/storage/` → `records.ts` (`localStorage`)

## Decisões e dívidas que moldam o projeto
- Decisões: [[ADR-001-cofre-de-contexto]], [[adr-002-mediapipe-web-canvas]]
- Arquitetura: [[pipeline-visao-e-gameloop]]
- Dívidas: ver painel em [[_INDICE]]
