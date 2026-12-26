import type { Paddle, PlayerSide, Puck, TableBounds } from './types';

export interface WallBounceEvent {
  x: number;
  y: number;
  intensity: number;
}

export interface PaddleHitEvent {
  x: number;
  y: number;
  color: string;
  intensity: number;
}

export function clampPaddleToHalf(paddle: Paddle, table: TableBounds): void {
  const r = paddle.radius;
  const centerX = table.x + table.width * 0.5;
  const margin = 4;

  const minY = table.y + r + margin;
  const maxY = table.y + table.height - r - margin;

  let minX: number;
  let maxX: number;
  if (paddle.side === 'left') {
    minX = table.x + r + margin;
    maxX = centerX - r - 2;
  } else {
    minX = centerX + r + 2;
    maxX = table.x + table.width - r - margin;
  }

  paddle.x = Math.max(minX, Math.min(maxX, paddle.x));
  paddle.y = Math.max(minY, Math.min(maxY, paddle.y));
}

export function clampPuckSpeed(puck: Puck, maxSpeed: number): void {
  const speed = Math.hypot(puck.vx, puck.vy);
  if (speed > maxSpeed && speed > 0) {
    const scale = maxSpeed / speed;
    puck.vx *= scale;
    puck.vy *= scale;
  }
}

export function resolvePaddlePuckCollision(
  paddle: Paddle,
  puck: Puck,
  maxPuckSpeed: number,
): PaddleHitEvent | null {
  const dx = puck.x - paddle.x;
  const dy = puck.y - paddle.y;
  const dist = Math.hypot(dx, dy);
  const minDist = paddle.radius + puck.radius;

  if (dist >= minDist) return null;

  // Normal apontando do taco para o disco
  const nx = dist > 0.0001 ? dx / dist : paddle.side === 'left' ? 1 : -1;
  const ny = dist > 0.0001 ? dy / dist : 0;

  // Separa penetração imediatamente para evitar disco "preso"
  const overlap = minDist - dist;
  puck.x += nx * (overlap + 0.6);
  puck.y += ny * (overlap + 0.6);

  // Velocidade relativa ao longo da normal
  const rvx = puck.vx - paddle.vx;
  const rvy = puck.vy - paddle.vy;
  const velAlongNormal = rvx * nx + rvy * ny;

  const restitution = 0.86;
  if (velAlongNormal < 0) {
    const impulse = -(1 + restitution) * velAlongNormal;
    puck.vx += impulse * nx;
    puck.vy += impulse * ny;
  }

  // Transferência direta da velocidade vetorial do taco (bater mais forte = disco mais rápido)
  const paddleSpeed = Math.hypot(paddle.vx, paddle.vy);
  const forwardDot = (paddle.vx * nx + paddle.vy * ny);
  if (forwardDot > 0) {
    puck.vx += paddle.vx * 0.42;
    puck.vy += paddle.vy * 0.42;
  }

  // Impulso mínimo de segurança se colidir quase parado
  const resultingSpeed = Math.hypot(puck.vx, puck.vy);
  const minBounce = Math.max(220, paddleSpeed * 0.6);
  if (resultingSpeed < minBounce && forwardDot >= -30) {
    puck.vx += nx * (minBounce - resultingSpeed) * 0.55;
    puck.vy += ny * (minBounce - resultingSpeed) * 0.55;
  }

  clampPuckSpeed(puck, maxPuckSpeed);

  const intensity = Math.min(1, Math.max(0.2, Math.hypot(puck.vx, puck.vy) / maxPuckSpeed));
  return {
    x: paddle.x + nx * paddle.radius,
    y: paddle.y + ny * paddle.radius,
    color: paddle.color,
    intensity,
  };
}

export function resolveTableWallsAndGoals(
  puck: Puck,
  table: TableBounds,
  maxPuckSpeed: number,
): { bounce: WallBounceEvent | null; goalFor: PlayerSide | null } {
  const r = puck.radius;
  const bounceFactor = 0.94;
  let bounce: WallBounceEvent | null = null;

  // Topo e base
  if (puck.y - r < table.y) {
    puck.y = table.y + r;
    puck.vy = Math.abs(puck.vy) * bounceFactor;
    bounce = { x: puck.x, y: table.y, intensity: Math.min(1, Math.abs(puck.vy) / maxPuckSpeed) };
  } else if (puck.y + r > table.y + table.height) {
    puck.y = table.y + table.height - r;
    puck.vy = -Math.abs(puck.vy) * bounceFactor;
    bounce = {
      x: puck.x,
      y: table.y + table.height,
      intensity: Math.min(1, Math.abs(puck.vy) / maxPuckSpeed),
    };
  }

  const inGoalMouth = puck.y > table.goalYTop + r * 0.2 && puck.y < table.goalYBottom - r * 0.2;

  // Parede esquerda / Gol da esquerda (ponto para J2/direita)
  if (puck.x - r < table.x) {
    if (inGoalMouth) {
      if (puck.x + r < table.x - 10) {
        return { bounce: null, goalFor: 'right' };
      }
    } else {
      puck.x = table.x + r;
      puck.vx = Math.abs(puck.vx) * bounceFactor;
      bounce = { x: table.x, y: puck.y, intensity: Math.min(1, Math.abs(puck.vx) / maxPuckSpeed) };
    }
  }

  // Parede direita / Gol da direita (ponto para J1/esquerda)
  if (puck.x + r > table.x + table.width) {
    if (inGoalMouth) {
      if (puck.x - r > table.x + table.width + 10) {
        return { bounce: null, goalFor: 'left' };
      }
    } else {
      puck.x = table.x + table.width - r;
      puck.vx = -Math.abs(puck.vx) * bounceFactor;
      bounce = {
        x: table.x + table.width,
        y: puck.y,
        intensity: Math.min(1, Math.abs(puck.vx) / maxPuckSpeed),
      };
    }
  }

  return { bounce, goalFor: null };
}
