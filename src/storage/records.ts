import type { GameMode, PlayerSide, RecordsData } from '../game/types';

const STORAGE_KEY = 'webcam-air-hockey:records:v1';

const DEFAULT_RECORDS: RecordsData = {
  wins1P: 0,
  losses1P: 0,
  winsP1Local: 0,
  winsP2Local: 0,
  currentStreak1P: 0,
  bestStreak1P: 0,
  biggestMargin1P: 0,
};

export function loadRecords(): RecordsData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RECORDS };
    const parsed = JSON.parse(raw) as Partial<RecordsData>;
    return {
      wins1P: Number(parsed.wins1P) || 0,
      losses1P: Number(parsed.losses1P) || 0,
      winsP1Local: Number(parsed.winsP1Local) || 0,
      winsP2Local: Number(parsed.winsP2Local) || 0,
      currentStreak1P: Number(parsed.currentStreak1P) || 0,
      bestStreak1P: Number(parsed.bestStreak1P) || 0,
      biggestMargin1P: Number(parsed.biggestMargin1P) || 0,
    };
  } catch {
    return { ...DEFAULT_RECORDS };
  }
}

export function saveMatchResult(
  mode: GameMode,
  winner: PlayerSide,
  scoreP1: number,
  scoreP2: number,
): RecordsData {
  const data = loadRecords();

  if (mode === '2p') {
    if (winner === 'left') {
      data.winsP1Local += 1;
    } else {
      data.winsP2Local += 1;
    }
  } else {
    if (winner === 'left') {
      data.wins1P += 1;
      data.currentStreak1P += 1;
      if (data.currentStreak1P > data.bestStreak1P) {
        data.bestStreak1P = data.currentStreak1P;
      }
      const margin = scoreP1 - scoreP2;
      if (margin > data.biggestMargin1P) {
        data.biggestMargin1P = margin;
      }
    } else {
      data.losses1P += 1;
      data.currentStreak1P = 0;
    }
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // localStorage indisponível (modo privado/quota) — ignora silenciosamente
  }
  return data;
}
