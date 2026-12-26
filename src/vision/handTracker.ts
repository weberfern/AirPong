import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { HAND_LOSS_TOLERANCE_MS, type PlayerSide, type TrackingFrame } from '../game/types';
import { OneEuroFilter2D } from './oneEuroFilter';

const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

interface TrackedSlot {
  x: number;
  y: number;
  lastSeenMs: number;
  filter: OneEuroFilter2D;
}

export type VisionInitCallback = (message: string, phase: 'loading' | 'ready' | 'error') => void;

/**
 * Converte coordenadas normalizadas do frame de vídeo (já espelhado em X)
 * para coordenadas normalizadas [0, 1] da viewport com `object-fit: cover`,
 * compensando exatamente o recorte lateral ou vertical.
 */
export function mapVideoToCoverViewport(
  mirroredX: number,
  y: number,
  videoWidth: number,
  videoHeight: number,
  viewportWidth: number,
  viewportHeight: number,
): { x: number; y: number } {
  if (videoWidth <= 0 || videoHeight <= 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return { x: mirroredX, y };
  }

  const videoAspect = videoWidth / videoHeight;
  const viewAspect = viewportWidth / viewportHeight;

  let drawX = mirroredX;
  let drawY = y;

  if (viewAspect > videoAspect) {
    // Viewport mais larga: vídeo preenche largura e corta topo/base
    const visibleHeightRatio = videoAspect / viewAspect;
    const offsetY = (1 - visibleHeightRatio) * 0.5;
    drawY = (y - offsetY) / visibleHeightRatio;
  } else {
    // Viewport mais alta: vídeo preenche altura e corta laterais
    const visibleWidthRatio = viewAspect / videoAspect;
    const offsetX = (1 - visibleWidthRatio) * 0.5;
    drawX = (mirroredX - offsetX) / visibleWidthRatio;
  }

  return {
    x: Math.max(0, Math.min(1, drawX)),
    y: Math.max(0, Math.min(1, drawY)),
  };
}

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private lastVideoTime = -1;
  private rafId: number | null = null;
  private running = false;
  private fpsSamples: number[] = [];
  private lastDetectMs = 0;

  private readonly leftSlot: TrackedSlot = {
    x: 0.25,
    y: 0.5,
    lastSeenMs: -Infinity,
    filter: new OneEuroFilter2D(1.8, 15, 1.2),
  };
  private readonly rightSlot: TrackedSlot = {
    x: 0.75,
    y: 0.5,
    lastSeenMs: -Infinity,
    filter: new OneEuroFilter2D(1.8, 15, 1.2),
  };

  public latestFrame: TrackingFrame = {
    left: null,
    right: null,
    rawHandCount: 0,
    visionFps: 0,
    debugPalms: [],
  };

  public delegateInUse: 'GPU' | 'CPU' | null = null;

  constructor(private readonly video: HTMLVideoElement) {}

  get isReady(): boolean {
    return this.landmarker !== null && this.stream !== null;
  }

  async init(onStatus?: VisionInitCallback): Promise<boolean> {
    try {
      onStatus?.('Solicitando acesso à webcam...', 'loading');
      if (!navigator.mediaDevices?.getUserMedia) {
        onStatus?.('Navegador sem suporte a webcam. Use o modo Mouse / Toque.', 'error');
        return false;
      }

      this.stop();

      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      this.video.srcObject = this.stream;
      await this.video.play();

      onStatus?.('Carregando MediaPipe Hand Landmarker...', 'loading');
      const vision = await FilesetResolver.forVisionTasks(WASM_CDN);

      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.38,
          minHandPresenceConfidence: 0.35,
          minTrackingConfidence: 0.35,
        });
        this.delegateInUse = 'GPU';
      } catch {
        // Fallback automático para CPU caso WebGL/GPU não esteja disponível
        onStatus?.('GPU indisponível, ativando fallback CPU...', 'loading');
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.38,
          minHandPresenceConfidence: 0.35,
          minTrackingConfidence: 0.35,
        });
        this.delegateInUse = 'CPU';
      }

      this.startLoop();
      onStatus?.(`Webcam e tracking ativos (${this.delegateInUse}).`, 'ready');
      return true;
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Permissão da câmera negada. Você pode jogar no modo Mouse / Toque.'
          : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'Nenhuma webcam encontrada. Use o modo Mouse / Toque.'
            : 'Falha ao iniciar câmera/MediaPipe. Use o modo Mouse / Toque.';
      onStatus?.(msg, 'error');
      this.stop();
      return false;
    }
  }

  private startLoop(): void {
    if (this.running) return;
    this.running = true;
    this.lastVideoTime = -1;
    this.lastDetectMs = 0;

    const tick = () => {
      if (!this.running) return;
      this.processFrame();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private processFrame(): void {
    if (!this.landmarker || this.video.readyState < 2) return;
    const now = performance.now();

    // Evita reprocessar exatamente o mesmo frame de vídeo
    if (this.video.currentTime === this.lastVideoTime) {
      this.updateHoldOnly(now);
      return;
    }
    this.lastVideoTime = this.video.currentTime;

    const results = this.landmarker.detectForVideo(this.video, now);

    if (this.lastDetectMs > 0) {
      const instFps = 1000 / Math.max(1, now - this.lastDetectMs);
      this.fpsSamples.push(instFps);
      if (this.fpsSamples.length > 15) this.fpsSamples.shift();
    }
    this.lastDetectMs = now;

    const visionFps =
      this.fpsSamples.length > 0
        ? Math.round(this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length)
        : 0;

    const vw = this.video.videoWidth || 1280;
    const vh = this.video.videoHeight || 720;
    const rectW = window.innerWidth || vw;
    const rectH = window.innerHeight || vh;

    const palms: Array<{ x: number; y: number; rawX: number; rawY: number }> = [];
    for (const hand of results.landmarks) {
      // Landmark 9 = articulação MCP do dedo médio (centro da palma)
      const palm = hand[9];
      if (!palm) continue;
      const mirroredX = 1 - palm.x;
      const mapped = mapVideoToCoverViewport(mirroredX, palm.y, vw, vh, rectW, rectH);
      palms.push({ x: mapped.x, y: mapped.y, rawX: mirroredX, rawY: palm.y });
    }

    // Ordena da esquerda para a direita no espaço espelhado
    palms.sort((a, b) => a.x - b.x);

    let freshLeft = false;
    let freshRight = false;
    const debugPalms: Array<{ x: number; y: number; side: PlayerSide }> = [];

    if (palms.length === 1) {
      const p = palms[0];
      if (p.x < 0.5) {
        this.applySample(this.leftSlot, p.x, p.y, now);
        freshLeft = true;
        debugPalms.push({ x: p.rawX, y: p.rawY, side: 'left' });
      } else {
        this.applySample(this.rightSlot, p.x, p.y, now);
        freshRight = true;
        debugPalms.push({ x: p.rawX, y: p.rawY, side: 'right' });
      }
    } else if (palms.length >= 2) {
      // Mais à esquerda -> J1 (azul), mais à direita -> J2 (rosa/vermelho)
      const pLeft = palms[0];
      const pRight = palms[palms.length - 1];
      this.applySample(this.leftSlot, pLeft.x, pLeft.y, now);
      this.applySample(this.rightSlot, pRight.x, pRight.y, now);
      freshLeft = true;
      freshRight = true;
      debugPalms.push({ x: pLeft.rawX, y: pLeft.rawY, side: 'left' });
      debugPalms.push({ x: pRight.rawX, y: pRight.rawY, side: 'right' });
    }

    this.latestFrame = {
      left: this.buildControl(this.leftSlot, now, freshLeft),
      right: this.buildControl(this.rightSlot, now, freshRight),
      rawHandCount: palms.length,
      visionFps,
      debugPalms,
    };
  }

  private updateHoldOnly(now: number): void {
    this.latestFrame = {
      ...this.latestFrame,
      left: this.buildControl(this.leftSlot, now, false),
      right: this.buildControl(this.rightSlot, now, false),
    };
  }

  private applySample(slot: TrackedSlot, x: number, y: number, now: number): void {
    if (now - slot.lastSeenMs > HAND_LOSS_TOLERANCE_MS) {
      slot.filter.reset();
    }
    const smoothed = slot.filter.filter(x, y, now);
    slot.x = smoothed.x;
    slot.y = smoothed.y;
    slot.lastSeenMs = now;
  }

  private buildControl(slot: TrackedSlot, now: number, fresh: boolean) {
    const active = now - slot.lastSeenMs <= HAND_LOSS_TOLERANCE_MS;
    if (!active) return null;
    return {
      x: slot.x,
      y: slot.y,
      timestamp: now,
      active: true,
      fresh,
    };
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
    this.video.srcObject = null;
    this.delegateInUse = null;
    this.leftSlot.lastSeenMs = -Infinity;
    this.rightSlot.lastSeenMs = -Infinity;
    this.latestFrame = {
      left: null,
      right: null,
      rawHandCount: 0,
      visionFps: 0,
      debugPalms: [],
    };
  }
}
