---
tipo: arquitetura
area: core
camada: frontend
status: ativo
tokens: baixo
fonte:
  - src/vision/handTracker.ts
  - src/vision/oneEuroFilter.ts
  - src/game/engine.ts
  - src/game/physics.ts
  - src/game/ai.ts
  - src/render/canvasRenderer.ts
  - src/audio/synthAudio.ts
  - src/storage/records.ts
atualizado: 2026-12-26
tags: [arquitetura, visao, gameloop, fisica, canvas]
---

> [!tldr] TL;DR
> O jogo separa estritamente a **inferência de visão (MediaPipe, taxa variável)** do **Game Loop (Canvas + física via `requestAnimationFrame` com *delta time*)**. O fluxo `Webcam → Landmark 9 → Cover + Smoothing → Tacos → Física do Disco → Canvas/Áudio` garante alinhamento espacial e jogabilidade fluida mesmo com perda breve de frames (`~220ms`).

# Pipeline de Visão e Game Loop

## Responsabilidade
Define o fluxo de ponta a ponta entre captura da webcam, rastreamento de até 2 mãos, simulação física do disco/tacos, renderização neon e áudio sintetizado. **Não** inclui backend nem banco de dados — recordes ficam apenas em `localStorage`.

## Como funciona (essencial)
1. **Webcam (entrada):** vídeo capturado com espelhamento horizontal (`scaleX(-1)` visual e `1 - x` nos dados). Em ausência ou recusa de permissão, o controle cai para **Mouse / Toque**.
2. **MediaPipe Hand Landmarker (`numHands: 2`):** roda no cliente via WebAssembly/GPU (com fallback CPU). Extrai o **Centro da Palma (Landmark 9)** com limiares moderados (`~0.38 / 0.35`) para robustez em pouca luz e tolerância a perdas breves (`~220ms`) antes de soltar o taco.
3. **Mapeamento e atribuição de tacos (*paddles*):** aplica compensação exata de recorte **`cover`** para telas widescreen e **smoothing adaptativo** (tipo *One-Euro*: estável parado, rápido em rebatidas).
   - `1 JOGADOR`: mão controla o taco esquerdo; IA progressiva controla o direito.
   - `2 JOGADORES`: mão à esquerda controla J1 (azul); mão à direita controla J2 (rosa/vermelho).
4. **Física do disco (*puck*) e colisão:** passo fixo/limitado com *delta time*. Colisão **círculo-círculo** separa penetração e transfere a **velocidade vetorial do taco** ao disco, com limite de velocidade máxima, atrito leve e **rebote de mesa** nas bordas (fora das áreas de gol).
5. **Canvas 2D / Web Audio:** desenha mesa neon, linha central, gols, rastro do disco, partículas/faíscas de impacto, *screen shake* em gols e mini-preview discreto da webcam. Áudio é sintetizado sob demanda na Web Audio API (sem arquivos MP3 externos).

## Interface / contrato
- **Entrada de controle (unificada):** posição normalizada + velocidade estimada `(x, y, vx, vy, ativo)` por jogador, vinda da webcam ou do fallback mouse/toque.
- **Máquina de estados:** `IDLE_PERMISSION` → `MENU` → `PLAYING` (com pausa) → `GAME_OVER` → revanche (`PLAYING`).
- **Condição de vitória:** primeiro jogador a atingir **7 gols**; placar/recorde persistido em `localStorage`.

## Dependências e relações
- Visão geral: [[visao-geral]]
- Termos de domínio: [[glossario]]
- Decisões: [[adr-002-mediapipe-web-canvas]]
- Dívidas conhecidas: nenhuma registrada ainda.

## Gotchas
- **Recorte `cover` em widescreen:** mapear `(x, y)` direto do vídeo para o Canvas desloca o taco nas bordas — a compensação de aspect ratio é obrigatória.
- **Oscilação de FPS da webcam:** nunca amarrar a velocidade da física ao ritmo da câmera; use o último estado válido dentro da janela de tolerância (`~220ms`) e *delta time* limitado (*clamped*).
- **Pouca luz:** limiares muito altos derrubam o tracking com frequência; manter na faixa `~0.38 / 0.35`.
