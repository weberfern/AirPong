# 🏒 Webcam Air Hockey

<p align="center">
  <a href="https://airpong-six.vercel.app/">
    <img src="https://img.shields.io/badge/%F0%9F%8E%AE%20JOGAR%20AGORA-airpong--six.vercel.app-00f0ff?style=for-the-badge&labelColor=0a0f1e" alt="Jogar Agora no Vercel" />
  </a>
</p>

> **▶ Jogue agora no navegador (sem instalar nada):** **[https://airpong-six.vercel.app/](https://airpong-six.vercel.app/)**

Jogo arcade 2D estilo **Air Hockey / Pong** com estética neon escura que roda **100% no navegador**. Use a palma da mão na frente da webcam como taco (*mallet*) para rebater o disco (*puck*) e fazer gols contra uma **IA progressiva** ou contra um amigo em **2 jogadores locais na mesma câmera**.

<p align="center">
  <img src="./assets/demo.gif" alt="Demonstração do Webcam Air Hockey com rastreamento de duas mãos" width="100%" />
</p>

---

## ✨ Destaques

- **Controle por Visão Computacional no Cliente:** rastreamento em tempo real de até **2 mãos** com `@mediapipe/tasks-vision` (*Hand Landmarker*), sem enviar vídeo para nenhum servidor.
- **Alinhamento 1:1 em Telas Widescreen:** espelhamento horizontal (`scaleX(-1)` e `1 - x`) com **compensação exata do recorte `cover`**.
- **Suavização Adaptativa (One-Euro Filter):** elimina tremores quando a mão está parada e responde quase instantaneamente em rebatidas rápidas.
- **Tolerância a Pouca Luz e Quedas Breves:** âncora no centro da palma (*Landmark 9*), limiares calibrados (`0.38 / 0.35 / 0.35`) e *hold* de até `220ms` para perdas breves de frame.
- **Física Arcade Responsiva:** colisão círculo-círculo com transferência da velocidade vetorial do taco, 2 *sub-steps* físicos por frame, limite de velocidade máxima, atrito leve e rebote elástico nas bordas.
- **Feedback Visual & Áudio Leve:** rastro luminoso do disco, faíscas neon nos impactos, *screen shake* nos gols, flash de placar e efeitos sonoros sintetizados via **Web Audio API** (zero arquivos MP3 externos).
- **Loop Desacoplado:** o FPS da inferência de IA é totalmente independente do `requestAnimationFrame` da física e da renderização.
- **Fallback Automático:** suporte completo a **Mouse / Toque** caso não haja webcam disponível.

---

## 🎮 Modos de Jogo

| Modo | Descrição |
|---|---|
| **1 JOGADOR (vs IA)** | Sua mão controla o taco azul contra uma IA com dificuldade progressiva. |
| **2 JOGADORES (LOCAL)** | Duas mãos na mesma webcam: mão esquerda controla **J1 (azul)** e mão direita controla **J2 (rosa)**. |
| **MOUSE / TOQUE** | Controle direto pelo ponteiro ou toque, ideal para jogar sem câmera. |

> **Regra:** primeiro jogador a marcar **7 gols** vence. Recordes, vitórias e melhor sequência são salvos automaticamente no `localStorage`.

### Atalhos
- `Espaço` ou `P` — pausar / retomar partida
- `M` — ativar / silenciar áudio

---

## 🛠️ Stack

- **TypeScript** + **Vite**
- **HTML5 Canvas 2D**
- **`@mediapipe/tasks-vision`** (Hand Landmarker em WebAssembly/GPU com fallback automático para CPU)
- **Web Audio API** (áudio procedural sintetizado)
- **`localStorage`** (persistência de recordes)

---

## 🚀 Como Jogar

### Online (Recomendado)
Acesse diretamente: **[https://airpong-six.vercel.app/](https://airpong-six.vercel.app/)**  
*(Permita o acesso à webcam ou escolha o modo **Mouse / Toque**.)*

### Executar Localmente

> A API de webcam (`getUserMedia`) exige `localhost` ou **HTTPS**.

```bash
# 1. Clone o repositório
git clone https://github.com/weberfern/AirPong.git
cd AirPong

# 2. Instale as dependências
npm install

# 3. Inicie o servidor de desenvolvimento
npm run dev
```

Acesse a URL exibida no terminal (por padrão `http://localhost:5173`).

### Build de produção
```bash
npm run build
npm run preview
```

---

## 📁 Estrutura do Projeto

```text
├── public/
│   └── favicon.svg              # Ícone SVG neon do jogo
├── assets/
│   └── demo.gif                 # Demonstração usada no README
├── src/
│   ├── vision/
│   │   ├── handTracker.ts       # Captura de câmera, MediaPipe (2 mãos) e mapeamento cover
│   │   └── oneEuroFilter.ts     # Filtro adaptativo One-Euro 2D
│   ├── game/
│   │   ├── types.ts             # Tipos compartilhados e constantes
│   │   ├── physics.ts           # Colisão círculo-círculo, impulso e rebote de mesa
│   │   ├── ai.ts                # IA progressiva do modo 1P
│   │   └── engine.ts            # Loop principal, sub-steps, estados e partículas
│   ├── render/
│   │   └── canvasRenderer.ts    # Mesa neon, rastro, glow, screen shake e mini-preview
│   ├── audio/
│   │   └── synthAudio.ts        # Efeitos sonoros sintetizados (Web Audio API)
│   ├── storage/
│   │   └── records.ts           # Recordes e estatísticas no localStorage
│   ├── styles.css               # Interface neon e overlays responsivos
│   └── main.ts                  # Orquestração da UI e eventos
└── docs/                        # Cofre de Contexto (arquitetura, glossário e ADRs)
```

---

## 📄 Licença

Este projeto é distribuído para fins de estudo e portfólio. Sinta-se à vontade para explorar, adaptar e evoluir.
