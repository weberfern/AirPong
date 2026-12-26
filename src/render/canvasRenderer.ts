import type { Paddle, Particle, Puck, TableBounds, TrackingFrame } from '../game/types';

export interface RenderState {
  table: TableBounds;
  paddleLeft: Paddle;
  paddleRight: Paddle;
  puck: Puck;
  particles: Particle[];
  shakeX: number;
  shakeY: number;
  goalFlashAlpha: number;
  goalFlashColor: string;
  showSubtleBgCam: boolean;
  video: HTMLVideoElement;
  timeSec: number;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Contexto Canvas 2D indisponível.');
    }
    this.ctx = context;
  }

  resize(width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  render(width: number, height: number, state: RenderState): void {
    const ctx = this.ctx;
    ctx.save();

    // Fundo escuro arcade
    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.1,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72,
    );
    bgGrad.addColorStop(0, '#0d1528');
    bgGrad.addColorStop(1, '#04070e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Opcional: webcam sutil ao fundo com espelhamento horizontal e cover
    if (state.showSubtleBgCam && state.video.readyState >= 2) {
      this.drawMirroredCoverVideo(ctx, state.video, 0, 0, width, height, 0.24);
      ctx.fillStyle = 'rgba(4, 7, 15, 0.55)';
      ctx.fillRect(0, 0, width, height);
    }

    // Screen shake nos gols
    ctx.translate(state.shakeX, state.shakeY);

    this.drawTable(ctx, state.table, state.timeSec);
    this.drawPuckTrail(ctx, state.puck);
    this.drawParticles(ctx, state.particles);
    this.drawPaddle(ctx, state.paddleLeft);
    this.drawPaddle(ctx, state.paddleRight);
    this.drawPuck(ctx, state.puck);

    // Flash suave no gol
    if (state.goalFlashAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = state.goalFlashAlpha;
      ctx.fillStyle = state.goalFlashColor;
      drawRoundedRect(
        ctx,
        state.table.x,
        state.table.y,
        state.table.width,
        state.table.height,
        state.table.cornerRadius,
      );
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  renderMiniCam(
    miniCanvas: HTMLCanvasElement,
    video: HTMLVideoElement,
    tracking: TrackingFrame,
  ): void {
    const mctx = miniCanvas.getContext('2d');
    if (!mctx) return;
    const w = miniCanvas.width;
    const h = miniCanvas.height;

    mctx.clearRect(0, 0, w, h);
    mctx.fillStyle = '#070b15';
    mctx.fillRect(0, 0, w, h);

    if (video.readyState >= 2) {
      this.drawMirroredCoverVideo(mctx, video, 0, 0, w, h, 0.85);
    }

    // Linha divisória central discreta para o modo 2P
    mctx.save();
    mctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    mctx.setLineDash([4, 4]);
    mctx.beginPath();
    mctx.moveTo(w * 0.5, 0);
    mctx.lineTo(w * 0.5, h);
    mctx.stroke();
    mctx.restore();

    // Pontos das palmas detectadas (Landmark 9)
    for (const palm of tracking.debugPalms) {
      const px = palm.x * w;
      const py = palm.y * h;
      const color = palm.side === 'left' ? '#00f0ff' : '#ff2e93';

      mctx.save();
      mctx.beginPath();
      mctx.arc(px, py, 6, 0, Math.PI * 2);
      mctx.fillStyle = color;
      mctx.shadowColor = color;
      mctx.shadowBlur = 10;
      mctx.fill();
      mctx.lineWidth = 1.5;
      mctx.strokeStyle = '#ffffff';
      mctx.stroke();
      mctx.restore();
    }
  }

  private drawMirroredCoverVideo(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    x: number,
    y: number,
    w: number,
    h: number,
    alpha: number,
  ): void {
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const videoAspect = vw / vh;
    const boxAspect = w / h;

    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;

    if (boxAspect > videoAspect) {
      sh = vw / boxAspect;
      sy = (vh - sh) * 0.5;
    } else {
      sw = vh * boxAspect;
      sx = (vw - sw) * 0.5;
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
    ctx.restore();
  }

  private drawTable(ctx: CanvasRenderingContext2D, t: TableBounds, timeSec: number): void {
    const cx = t.x + t.width * 0.5;
    const cy = t.y + t.height * 0.5;

    ctx.save();

    // Superfície escura translúcida da mesa
    drawRoundedRect(ctx, t.x, t.y, t.width, t.height, t.cornerRadius);
    const surfaceGrad = ctx.createLinearGradient(t.x, t.y, t.x + t.width, t.y + t.height);
    surfaceGrad.addColorStop(0, 'rgba(7, 16, 34, 0.86)');
    surfaceGrad.addColorStop(0.5, 'rgba(9, 13, 28, 0.84)');
    surfaceGrad.addColorStop(1, 'rgba(25, 8, 28, 0.86)');
    ctx.fillStyle = surfaceGrad;
    ctx.fill();

    // Grade sutil interna para dar profundidade
    ctx.save();
    drawRoundedRect(ctx, t.x, t.y, t.width, t.height, t.cornerRadius);
    ctx.clip();
    ctx.strokeStyle = 'rgba(110, 160, 255, 0.05)';
    ctx.lineWidth = 1;
    const step = 44;
    for (let gx = t.x + step; gx < t.x + t.width; gx += step) {
      ctx.beginPath();
      ctx.moveTo(gx, t.y);
      ctx.lineTo(gx, t.y + t.height);
      ctx.stroke();
    }
    for (let gy = t.y + step; gy < t.y + t.height; gy += step) {
      ctx.beginPath();
      ctx.moveTo(t.x, gy);
      ctx.lineTo(t.x + t.width, gy);
      ctx.stroke();
    }

    // Linha central neon
    ctx.strokeStyle = 'rgba(140, 200, 255, 0.25)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.moveTo(cx, t.y + 8);
    ctx.lineTo(cx, t.y + t.height - 8);
    ctx.stroke();
    ctx.setLineDash([]);

    // Círculo central
    const centerR = Math.min(t.width, t.height) * 0.16;
    ctx.strokeStyle = 'rgba(140, 200, 255, 0.28)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, centerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fill();

    // Áreas dos gols (semicírculos internos)
    const creaseR = t.goalHeight * 0.56;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(t.x, cy, creaseR, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 46, 147, 0.35)';
    ctx.beginPath();
    ctx.arc(t.x + t.width, cy, creaseR, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();
    ctx.restore();

    // Borda externa com glow neon
    ctx.lineWidth = 4;
    const borderGrad = ctx.createLinearGradient(t.x, t.y, t.x + t.width, t.y);
    borderGrad.addColorStop(0, '#00f0ff');
    borderGrad.addColorStop(0.5, '#5a6dff');
    borderGrad.addColorStop(1, '#ff2e93');
    ctx.strokeStyle = borderGrad;
    ctx.shadowColor = '#3a86ff';
    ctx.shadowBlur = 16;
    drawRoundedRect(ctx, t.x, t.y, t.width, t.height, t.cornerRadius);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Aberturas iluminadas dos gols
    const pulse = 0.72 + Math.sin(timeSec * 4) * 0.18;
    const goalW = 10;

    // Gol esquerdo (azul/ciano)
    ctx.fillStyle = `rgba(0, 240, 255, ${0.22 * pulse})`;
    ctx.fillRect(t.x - goalW, t.goalYTop, goalW + 4, t.goalHeight);
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(t.x - 1, t.goalYTop);
    ctx.lineTo(t.x - 1, t.goalYBottom);
    ctx.stroke();

    // Gol direito (rosa/vermelho)
    ctx.fillStyle = `rgba(255, 46, 147, ${0.22 * pulse})`;
    ctx.fillRect(t.x + t.width - 4, t.goalYTop, goalW + 4, t.goalHeight);
    ctx.strokeStyle = '#ff2e93';
    ctx.shadowColor = '#ff2e93';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(t.x + t.width + 1, t.goalYTop);
    ctx.lineTo(t.x + t.width + 1, t.goalYBottom);
    ctx.stroke();

    ctx.restore();
  }

  private drawPaddle(ctx: CanvasRenderingContext2D, p: Paddle): void {
    ctx.save();
    ctx.globalAlpha = p.active ? 1 : 0.55;

    // Anel externo neon
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10, 14, 24, 0.92)';
    ctx.shadowColor = p.glow;
    ctx.shadowBlur = p.active ? 24 : 8;
    ctx.fill();

    ctx.lineWidth = 5;
    ctx.strokeStyle = p.color;
    ctx.stroke();

    // Miolo brilhante do taco
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * 0.48, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.shadowBlur = 0;
    ctx.fill();

    ctx.restore();
  }

  private drawPuckTrail(ctx: CanvasRenderingContext2D, puck: Puck): void {
    if (puck.trail.length < 2) return;
    ctx.save();
    for (let i = 0; i < puck.trail.length; i++) {
      const pt = puck.trail[i];
      const t = (i + 1) / puck.trail.length;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, puck.radius * (0.28 + t * 0.62), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 243, 160, ${t * 0.34})`;
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPuck(ctx: CanvasRenderingContext2D, puck: Puck): void {
    ctx.save();
    ctx.beginPath();
    ctx.arc(puck.x, puck.y, puck.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#fff9d1';
    ctx.shadowColor = '#ffe45e';
    ctx.shadowBlur = 22;
    ctx.fill();

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(puck.x, puck.y, puck.radius * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 200, 50, 0.55)';
    ctx.shadowBlur = 0;
    ctx.fill();
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
    if (particles.length === 0) return;
    ctx.save();
    for (const pt of particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.4 + alpha * 0.7), 0, Math.PI * 2);
      ctx.fillStyle = pt.color;
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 10;
      ctx.fill();
    }
    ctx.restore();
  }
}
