import { SynthAudio } from '../audio/synthAudio';
import { CanvasRenderer } from '../render/canvasRenderer';
import { saveMatchResult } from '../storage/records';
import type { HandTracker } from '../vision/handTracker';
import { updateAIPaddle } from './ai';
import {
  clampPaddleToHalf,
  clampPuckSpeed,
  resolvePaddlePuckCollision,
  resolveTableWallsAndGoals,
} from './physics';
import {
  WINNING_SCORE,
  type GameMode,
  type GameState,
  type MatchSnapshot,
  type Paddle,
  type Particle,
  type PlayerSide,
  type Puck,
  type RecordsData,
  type TableBounds,
} from './types';

export interface EngineCallbacks {
  onSnapshot: (snap: MatchSnapshot) => void;
  onGoal: (scorer: PlayerSide) => void;
  onMatchOver: (winner: PlayerSide, scoreP1: number, scoreP2: number, records: RecordsData) => void;
}

export class AirHockeyEngine {
  private readonly renderer: CanvasRenderer;
  private rafId: number | null = null;
  private lastTimeMs = 0;
  private timeSec = 0;
  private renderFpsSamples: number[] = [];
  private lastUiSyncMs = 0;

  private width = 1280;
  private height = 720;
  private table: TableBounds;

  private state: GameState = 'IDLE_PERMISSION';
  private mode: GameMode = '1p';
  private paused = false;

  private scoreP1 = 0;
  private scoreP2 = 0;
  private winner: PlayerSide | null = null;

  private goalCooldownSec = 0;
  private shakeIntensity = 0;
  private goalFlashAlpha = 0;
  private goalFlashColor = '#00f0ff';

  private particles: Particle[] = [];
  private paddleLeft: Paddle;
  private paddleRight: Paddle;
  private puck: Puck;

  // Fallback Mouse / Toque (coordenadas em px)
  private pointerActive = false;
  private pointerX = 0;
  private pointerY = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly miniCamCanvas: HTMLCanvasElement,
    private readonly video: HTMLVideoElement,
    private readonly tracker: HandTracker,
    private readonly audio: SynthAudio,
    private readonly callbacks: EngineCallbacks,
  ) {
    this.renderer = new CanvasRenderer(canvas);
    this.table = this.computeTableBounds(this.width, this.height);

    this.paddleLeft = this.createPaddle('left', '#00f0ff', '#00f0ff');
    this.paddleRight = this.createPaddle('right', '#ff2e93', '#ff2e93');
    this.puck = this.createPuck();

    this.handleResize();
    this.resetPositions(null);
    this.bindPointerEvents();
  }

  private createPaddle(side: PlayerSide, color: string, glow: string): Paddle {
    return {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 30,
      color,
      glow,
      side,
      active: true,
    };
  }

  private createPuck(): Puck {
    return {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 18,
      trail: [],
    };
  }

  private computeTableBounds(w: number, h: number): TableBounds {
    const topHudReserve = this.state === 'PLAYING' ? 76 : 36;
    const padX = Math.max(20, Math.min(54, w * 0.04));
    const padBottom = Math.max(20, Math.min(44, h * 0.05));

    const availW = Math.max(320, w - padX * 2);
    const availH = Math.max(240, h - topHudReserve - padBottom);

    // Proporção clássica de mesa Air Hockey (16:9 / 1.78), adaptada ao viewport
    const targetAspect = 1.78;
    let tw = availW;
    let th = tw / targetAspect;
    if (th > availH) {
      th = availH;
      tw = th * targetAspect;
    }

    const x = (w - tw) * 0.5;
    const y = topHudReserve + (availH - th) * 0.5;
    const goalHeight = th * 0.34;
    const goalYTop = y + (th - goalHeight) * 0.5;
    const goalYBottom = goalYTop + goalHeight;

    return {
      x,
      y,
      width: tw,
      height: th,
      goalYTop,
      goalYBottom,
      goalHeight,
      cornerRadius: Math.max(16, Math.min(34, th * 0.06)),
    };
  }

  handleResize(): void {
    const prevTable = this.table;
    this.width = window.innerWidth || 1280;
    this.height = window.innerHeight || 720;
    this.renderer.resize(this.width, this.height);
    this.table = this.computeTableBounds(this.width, this.height);

    const scaleBase = Math.min(this.table.width, this.table.height);
    const paddleR = Math.max(18, Math.min(36, scaleBase * 0.068));
    const puckR = Math.max(11, Math.min(22, scaleBase * 0.04));

    this.paddleLeft.radius = paddleR;
    this.paddleRight.radius = paddleR;
    this.puck.radius = puckR;

    // Reposiciona proporcionalmente se a mesa mudou de tamanho
    if (prevTable && prevTable.width > 0 && prevTable.height > 0) {
      const remap = (x: number, y: number) => ({
        x: this.table.x + ((x - prevTable.x) / prevTable.width) * this.table.width,
        y: this.table.y + ((y - prevTable.y) / prevTable.height) * this.table.height,
      });
      const pl = remap(this.paddleLeft.x, this.paddleLeft.y);
      const pr = remap(this.paddleRight.x, this.paddleRight.y);
      const pk = remap(this.puck.x, this.puck.y);
      this.paddleLeft.x = pl.x;
      this.paddleLeft.y = pl.y;
      this.paddleRight.x = pr.x;
      this.paddleRight.y = pr.y;
      this.puck.x = pk.x;
      this.puck.y = pk.y;
    }

    clampPaddleToHalf(this.paddleLeft, this.table);
    clampPaddleToHalf(this.paddleRight, this.table);
  }

  private bindPointerEvents(): void {
    const onMove = (e: PointerEvent) => {
      this.pointerActive = true;
      this.pointerX = e.clientX;
      this.pointerY = e.clientY;
    };
    const onDown = (e: PointerEvent) => {
      this.audio.unlock();
      this.pointerActive = true;
      this.pointerX = e.clientX;
      this.pointerY = e.clientY;
    };
    this.canvas.addEventListener('pointermove', onMove);
    this.canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('resize', () => this.handleResize());
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastTimeMs = performance.now();

    const loop = (now: number) => {
      const rawDt = (now - this.lastTimeMs) / 1000;
      this.lastTimeMs = now;
      // Clampa delta time para evitar saltos físicos ao trocar de aba
      const dt = Math.min(0.033, Math.max(0.001, rawDt));
      this.timeSec += dt;

      const instFps = 1 / Math.max(0.001, rawDt);
      this.renderFpsSamples.push(instFps);
      if (this.renderFpsSamples.length > 20) this.renderFpsSamples.shift();

      this.update(dt);
      this.render();

      if (now - this.lastUiSyncMs > 100) {
        this.lastUiSyncMs = now;
        this.emitSnapshot();
      }

      this.rafId = requestAnimationFrame(loop);
    };

    this.rafId = requestAnimationFrame(loop);
  }

  setState(next: GameState): void {
    this.state = next;
    this.paused = false;
    this.table = this.computeTableBounds(this.width, this.height);
    if (next === 'MENU' || next === 'IDLE_PERMISSION') {
      this.resetPositions(null);
    }
    this.emitSnapshot();
  }

  setMode(mode: GameMode): void {
    this.mode = mode;
    this.emitSnapshot();
  }

  startMatch(): void {
    this.audio.unlock();
    this.scoreP1 = 0;
    this.scoreP2 = 0;
    this.winner = null;
    this.paused = false;
    this.particles = [];
    this.state = 'PLAYING';
    this.table = this.computeTableBounds(this.width, this.height);
    this.resetPositions(null, true);
    this.emitSnapshot();
  }

  togglePause(): void {
    if (this.state !== 'PLAYING') return;
    this.paused = !this.paused;
    this.emitSnapshot();
  }

  private resetPositions(scoredBy: PlayerSide | null, initialServe = false): void {
    const cy = this.table.y + this.table.height * 0.5;
    const cx = this.table.x + this.table.width * 0.5;

    this.paddleLeft.x = this.table.x + this.table.width * 0.16;
    this.paddleLeft.y = cy;
    this.paddleLeft.vx = 0;
    this.paddleLeft.vy = 0;

    this.paddleRight.x = this.table.x + this.table.width * 0.84;
    this.paddleRight.y = cy;
    this.paddleRight.vx = 0;
    this.paddleRight.vy = 0;

    // Disco sai no centro; após gol, desloca levemente para quem sofreu o gol
    const offset = scoredBy === 'left' ? this.table.width * 0.1 : scoredBy === 'right' ? -this.table.width * 0.1 : 0;
    this.puck.x = cx + offset;
    this.puck.y = cy;
    this.puck.trail = [];

    if (initialServe) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      const angle = (Math.random() - 0.5) * 0.65;
      const speed = this.table.width * 0.34;
      this.puck.vx = Math.cos(angle) * speed * dir;
      this.puck.vy = Math.sin(angle) * speed;
    } else {
      this.puck.vx = 0;
      this.puck.vy = 0;
    }
  }

  private spawnSparks(x: number, y: number, color: string, count: number, speedScale = 1): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (90 + Math.random() * 290) * speedScale;
      const maxLife = 0.22 + Math.random() * 0.3;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: maxLife,
        maxLife,
        size: 2 + Math.random() * 3.5,
        color,
      });
    }
    if (this.particles.length > 180) {
      this.particles.splice(0, this.particles.length - 180);
    }
  }

  private applyHumanPaddleControl(
    paddle: Paddle,
    normX: number | null,
    normY: number | null,
    active: boolean,
    dt: number,
  ): void {
    const prevX = paddle.x;
    const prevY = paddle.y;
    paddle.active = active;

    if (active && normX !== null && normY !== null) {
      const targetX = normX * this.width;
      const targetY = normY * this.height;
      // Suavização leve adicional no render loop para interpolar entre frames da webcam
      const lerp = Math.min(1, dt * 28);
      paddle.x += (targetX - paddle.x) * lerp;
      paddle.y += (targetY - paddle.y) * lerp;
    }

    clampPaddleToHalf(paddle, this.table);

    if (dt > 0.0001) {
      const rawVx = (paddle.x - prevX) / dt;
      const rawVy = (paddle.y - prevY) / dt;
      paddle.vx = paddle.vx * 0.3 + rawVx * 0.7;
      paddle.vy = paddle.vy * 0.3 + rawVy * 0.7;
    }
  }

  private update(dt: number): void {
    // Decaimento de shake, flash e partículas
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 36);
    this.goalFlashAlpha = Math.max(0, this.goalFlashAlpha - dt * 1.4);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // No menu ou tela de permissão, apenas anima levemente os tacos com a webcam
    if (this.state !== 'PLAYING' || this.paused) {
      const t = this.tracker.latestFrame;
      if (t.left) {
        this.applyHumanPaddleControl(this.paddleLeft, t.left.x, t.left.y, true, dt);
      }
      if (t.right) {
        this.applyHumanPaddleControl(this.paddleRight, t.right.x, t.right.y, true, dt);
      }
      return;
    }

    // Pausa dramática breve após gol
    if (this.goalCooldownSec > 0) {
      this.goalCooldownSec -= dt;
      if (this.goalCooldownSec <= 0) {
        this.resetPositions(this.lastScorer);
      }
      return;
    }

    const tracking = this.tracker.latestFrame;
    const maxPuckSpeed = this.table.width * 1.18;

    // Atualiza controle J1 (esquerda)
    if (this.mode === 'mouse') {
      const nx = this.pointerActive ? this.pointerX / this.width : null;
      const ny = this.pointerActive ? this.pointerY / this.height : null;
      this.applyHumanPaddleControl(this.paddleLeft, nx, ny, this.pointerActive, dt);
    } else {
      // Em 1P, aceita qualquer mão detectada se a mão esquerda não estiver visível
      const chosenLeft =
        this.mode === '1p' ? tracking.left ?? tracking.right : tracking.left;
      if (chosenLeft) {
        this.applyHumanPaddleControl(this.paddleLeft, chosenLeft.x, chosenLeft.y, true, dt);
      } else {
        this.paddleLeft.active = false;
        this.paddleLeft.vx *= 0.8;
        this.paddleLeft.vy *= 0.8;
      }
    }

    // Atualiza controle J2 (direita)
    if (this.mode === '2p') {
      if (tracking.right) {
        this.applyHumanPaddleControl(this.paddleRight, tracking.right.x, tracking.right.y, true, dt);
      } else {
        this.paddleRight.active = false;
        this.paddleRight.vx *= 0.8;
        this.paddleRight.vy *= 0.8;
      }
    } else {
      this.paddleRight.active = true;
      updateAIPaddle(
        this.paddleRight,
        this.puck,
        this.table,
        dt,
        this.scoreP1 + this.scoreP2,
        this.scoreP2 - this.scoreP1,
      );
    }

    // Sub-stepping físico (2 passos) para evitar tunneling em rebatidas fortes
    const subSteps = 2;
    const subDt = dt / subSteps;
    const friction = Math.pow(0.994, subDt * 60);

    for (let s = 0; s < subSteps; s++) {
      this.puck.x += this.puck.vx * subDt;
      this.puck.y += this.puck.vy * subDt;
      this.puck.vx *= friction;
      this.puck.vy *= friction;
      clampPuckSpeed(this.puck, maxPuckSpeed);

      const hitL = resolvePaddlePuckCollision(this.paddleLeft, this.puck, maxPuckSpeed);
      if (hitL) {
        this.spawnSparks(hitL.x, hitL.y, hitL.color, 10, 0.7 + hitL.intensity * 0.6);
        this.audio.playPaddleHit(hitL.intensity);
      }

      const hitR = resolvePaddlePuckCollision(this.paddleRight, this.puck, maxPuckSpeed);
      if (hitR) {
        this.spawnSparks(hitR.x, hitR.y, hitR.color, 10, 0.7 + hitR.intensity * 0.6);
        this.audio.playPaddleHit(hitR.intensity);
      }

      const wall = resolveTableWallsAndGoals(this.puck, this.table, maxPuckSpeed);
      if (wall.bounce) {
        this.spawnSparks(wall.bounce.x, wall.bounce.y, '#7ec8ff', 6, 0.55);
        this.audio.playWallHit(wall.bounce.intensity);
      }

      if (wall.goalFor) {
        this.handleGoal(wall.goalFor);
        break;
      }
    }

    // Atualiza rastro luminoso do disco
    this.puck.trail.push({ x: this.puck.x, y: this.puck.y });
    if (this.puck.trail.length > 14) {
      this.puck.trail.shift();
    }
  }

  private lastScorer: PlayerSide | null = null;

  private handleGoal(scorer: PlayerSide): void {
    this.lastScorer = scorer;
    if (scorer === 'left') {
      this.scoreP1 += 1;
      this.goalFlashColor = 'rgba(0, 240, 255, 0.35)';
    } else {
      this.scoreP2 += 1;
      this.goalFlashColor = 'rgba(255, 46, 147, 0.35)';
    }

    this.goalFlashAlpha = 0.85;
    this.shakeIntensity = 14;
    this.spawnSparks(
      this.puck.x,
      this.puck.y,
      scorer === 'left' ? '#00f0ff' : '#ff2e93',
      38,
      1.35,
    );
    this.audio.playGoal(scorer === 'left');
    this.callbacks.onGoal(scorer);

    if (this.scoreP1 >= WINNING_SCORE || this.scoreP2 >= WINNING_SCORE) {
      this.winner = this.scoreP1 >= WINNING_SCORE ? 'left' : 'right';
      this.state = 'GAME_OVER';
      this.audio.playMatchEnd(this.winner === 'left');
      const records = saveMatchResult(this.mode, this.winner, this.scoreP1, this.scoreP2);
      this.callbacks.onMatchOver(this.winner, this.scoreP1, this.scoreP2, records);
    } else {
      this.goalCooldownSec = 0.95;
    }

    this.emitSnapshot();
  }

  private render(): void {
    const shakeX = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
    const shakeY = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

    const showSubtleBgCam =
      this.mode !== 'mouse' &&
      this.tracker.isReady &&
      (this.state === 'MENU' || this.state === 'PLAYING');

    this.renderer.render(this.width, this.height, {
      table: this.table,
      paddleLeft: this.paddleLeft,
      paddleRight: this.paddleRight,
      puck: this.puck,
      particles: this.particles,
      shakeX,
      shakeY,
      goalFlashAlpha: this.goalFlashAlpha,
      goalFlashColor: this.goalFlashColor,
      showSubtleBgCam,
      video: this.video,
      timeSec: this.timeSec,
    });

    if (this.state === 'PLAYING' && this.mode !== 'mouse' && this.tracker.isReady) {
      this.renderer.renderMiniCam(this.miniCamCanvas, this.video, this.tracker.latestFrame);
    }
  }

  private emitSnapshot(): void {
    const renderFps =
      this.renderFpsSamples.length > 0
        ? Math.round(
            this.renderFpsSamples.reduce((a, b) => a + b, 0) / this.renderFpsSamples.length,
          )
        : 60;

    this.callbacks.onSnapshot({
      state: this.state,
      mode: this.mode,
      paused: this.paused,
      scoreP1: this.scoreP1,
      scoreP2: this.scoreP2,
      winner: this.winner,
      visionFps: this.tracker.latestFrame.visionFps,
      renderFps,
      handsDetected: this.tracker.latestFrame.rawHandCount,
    });
  }
}
