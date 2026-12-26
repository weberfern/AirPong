export type GameMode = '1p' | '2p' | 'mouse';

export type GameState = 'IDLE_PERMISSION' | 'MENU' | 'PLAYING' | 'GAME_OVER';

export type PlayerSide = 'left' | 'right';

export interface Vec2 {
  x: number;
  y: number;
}

export interface ControlSample {
  /** Coordenada normalizada [0, 1] no espaço da tela (já espelhada e com compensação cover). */
  x: number;
  y: number;
  /** Timestamp em ms (performance.now). */
  timestamp: number;
  /** Verdadeiro se a mão/ponteiro está ativo ou dentro da janela de tolerância. */
  active: boolean;
  /** Verdadeiro se veio de frame fresco (não de hold/tolerância). */
  fresh: boolean;
}

export interface TrackingFrame {
  left: ControlSample | null;
  right: ControlSample | null;
  rawHandCount: number;
  /** FPS estimado apenas da inferência de visão. */
  visionFps: number;
  /** Landmarks normalizados (espelhados) para desenhar overlay discreto no mini-preview. */
  debugPalms: Array<{ x: number; y: number; side: PlayerSide }>;
}

export interface Paddle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  glow: string;
  side: PlayerSide;
  active: boolean;
}

export interface Puck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  trail: Vec2[];
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface TableBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  goalYTop: number;
  goalYBottom: number;
  goalHeight: number;
  cornerRadius: number;
}

export interface MatchSnapshot {
  state: GameState;
  mode: GameMode;
  paused: boolean;
  scoreP1: number;
  scoreP2: number;
  winner: PlayerSide | null;
  visionFps: number;
  renderFps: number;
  handsDetected: number;
}

export interface RecordsData {
  wins1P: number;
  losses1P: number;
  winsP1Local: number;
  winsP2Local: number;
  currentStreak1P: number;
  bestStreak1P: number;
  biggestMargin1P: number;
}

export const WINNING_SCORE = 7;
export const HAND_LOSS_TOLERANCE_MS = 220;
