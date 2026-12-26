---
tipo: decisao
area: core
status: ativo
tokens: baixo
fonte: []
decisao: aceita
data: 2026-12-26
atualizado: 2026-12-26
tags: [adr, mediapipe, canvas, performance]
---

> [!tldr] TL;DR
> Usaremos **`@mediapipe/tasks-vision` (Hand Landmarker) no navegador** renderizado em **HTML5 Canvas 2D**, com **desacoplamento total entre o FPS da inferência da IA e o FPS do Game Loop** (`requestAnimationFrame` + *delta time*).

# ADR-002 — MediaPipe Tasks Vision no navegador com loop desacoplado

## Contexto
Jogos controlados por webcam exigem baixa latência e taxa de quadros estável para que a física do disco pareça responsiva e justa. A detecção de até 2 mãos varia em FPS conforme iluminação, CPU/GPU e resolução da câmera; rodar a visão computacional em um servidor adicionaria latência de rede, custo de infraestrutura e barreiras de privacidade.

## Decisão
Executar `@mediapipe/tasks-vision` (Hand Landmarker com `numHands: 2`) **100% no cliente** via WebAssembly/GPU (com fallback para CPU), renderizando a mesa em **HTML5 Canvas 2D**. O loop de detecção atualiza apenas o estado-alvo dos tacos (com smoothing adaptativo e tolerância de `~220ms`), enquanto o `requestAnimationFrame` roda física e renderização de forma independente usando *delta time*.

## Alternativas consideradas
- **Backend Python + OpenCV via WebSocket** — latência de rede prejudicial ao timing de rebatidas, custo de hospedagem e envio contínuo de vídeo do usuário.
- **Engine pesada (Phaser/Three.js)** — complexidade e bundle desnecessários para uma mesa arcade 2D com formas geométricas e efeitos neon.
- **Inferência síncrona dentro do render frame** — travaria a animação e deixaria o disco em câmera lenta sempre que a webcam caísse para 15–20 FPS.

## Consequências
- ✅ Zero custo de servidor e privacidade total (vídeo nunca sai do dispositivo).
- ✅ Renderização e física permanecem suaves mesmo quando o tracking oscila ou perde frames breves.
- ✅ Deploy simples como aplicação estática (Vite) e fallback natural para mouse/toque.
- ⚠️ Desempenho de inferência depende do hardware do usuário (mitigado por fallback CPU e modo mouse/toque).
- ⚠️ Exige HTTPS ou `localhost` para acesso à webcam e download inicial dos assets do modelo `.task`/`.wasm`.

## Relacionado
- Afeta: [[pipeline-visao-e-gameloop]]
- Visão geral: [[visao-geral]]
- Padrão do cofre: [[ADR-001-cofre-de-contexto]]
