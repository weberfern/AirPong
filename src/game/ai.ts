import { clampPaddleToHalf } from './physics';
import type { Paddle, Puck, TableBounds } from './types';

/**
 * IA progressiva do modo 1P:
 * - Começa moderada e acelera/antecipa melhor conforme o placar sobe.
 * - Defende o gol quando o disco está do lado do jogador e avança para rebater quando entra na sua metade.
 */
export function updateAIPaddle(
  paddle: Paddle,
  puck: Puck,
  table: TableBounds,
  dt: number,
  totalPointsPlayed: number,
  scoreDiffAI: number,
): void {
  const prevX = paddle.x;
  const prevY = paddle.y;

  // Dificuldade sobe gradualmente com o andamento da partida
  const baseDifficulty = Math.min(1, 0.36 + totalPointsPlayed * 0.065);
  // Pequeno ajuste dinâmico para partidas disputadas
  const rubberBand = scoreDiffAI < -1 ? 0.1 : scoreDiffAI > 2 ? -0.1 : 0;
  const difficulty = Math.max(0.28, Math.min(0.95, baseDifficulty + rubberBand));

  const centerX = table.x + table.width * 0.5;
  const homeX = table.x + table.width * 0.84;
  const homeY = table.y + table.height * 0.5;

  let targetX = homeX;
  let targetY = homeY;

  const puckOnAISide = puck.x > centerX - puck.radius * 0.6;
  const puckMovingRight = puck.vx > 20;

  if (puckOnAISide) {
    // Ataca / intercepta o disco quando está na metade direita
    const behindPuckX = puck.x + paddle.radius * 0.7;
    if (puck.x > paddle.x + paddle.radius * 0.4) {
      // Se o disco ficou atrás do taco, contorna sem empurrar contra o próprio gol
      targetX = Math.min(table.x + table.width - paddle.radius - 10, puck.x + paddle.radius * 1.6);
      targetY = puck.y + (puck.y > homeY ? -paddle.radius * 1.8 : paddle.radius * 1.8);
    } else if (puckMovingRight) {
      // Interceptação preditiva
      const predictT = Math.min(0.22, Math.max(0, (paddle.x - puck.x) / Math.max(80, puck.vx)));
      targetX = Math.max(centerX + paddle.radius + 14, puck.x + puck.vx * predictT);
      targetY = puck.y + puck.vy * predictT * (0.45 + difficulty * 0.4);
    } else {
      // Disco lento na metade da IA: avança para dar uma rebatida
      targetX = Math.max(centerX + paddle.radius + 12, behindPuckX - paddle.radius * 1.4);
      targetY = puck.y;
    }
  } else {
    // Posicionamento defensivo alinhado ao disco
    targetX = homeX;
    const goalSpan = table.goalHeight * 0.42;
    const desiredY = homeY + (puck.y - homeY) * (0.48 + difficulty * 0.25);
    targetY = Math.max(homeY - goalSpan, Math.min(homeY + goalSpan, desiredY));
  }

  const maxSpeed = table.width * (0.58 + difficulty * 0.68);
  const dx = targetX - paddle.x;
  const dy = targetY - paddle.y;
  const dist = Math.hypot(dx, dy);

  if (dist > 1) {
    const step = Math.min(dist, maxSpeed * dt);
    const smoothing = Math.min(1, dt * (8 + difficulty * 10));
    const moveX = (dx / dist) * step * (0.75 + smoothing * 0.25);
    const moveY = (dy / dist) * step * (0.75 + smoothing * 0.25);
    paddle.x += moveX;
    paddle.y += moveY;
  }

  clampPaddleToHalf(paddle, table);

  if (dt > 0.0001) {
    paddle.vx = (paddle.x - prevX) / dt;
    paddle.vy = (paddle.y - prevY) / dt;
  }
}
