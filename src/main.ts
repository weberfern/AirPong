import './styles.css';
import { SynthAudio } from './audio/synthAudio';
import { AirHockeyEngine } from './game/engine';
import type { GameMode, MatchSnapshot, PlayerSide, RecordsData } from './game/types';
import { loadRecords } from './storage/records';
import { HandTracker } from './vision/handTracker';

function mustEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Elemento #${id} não encontrado.`);
  return el as T;
}

const video = mustEl<HTMLVideoElement>('webcam');
const gameCanvas = mustEl<HTMLCanvasElement>('game-canvas');
const miniCamWrap = mustEl<HTMLElement>('mini-cam-wrap');
const miniCamCanvas = mustEl<HTMLCanvasElement>('mini-cam-canvas');
const miniCamStatus = mustEl<HTMLElement>('mini-cam-status');

const hud = mustEl<HTMLElement>('hud');
const scoreP1El = mustEl<HTMLElement>('score-p1');
const scoreP2El = mustEl<HTMLElement>('score-p2');
const p1LabelEl = mustEl<HTMLElement>('p1-label');
const p2LabelEl = mustEl<HTMLElement>('p2-label');
const hudModeBadge = mustEl<HTMLElement>('hud-mode-badge');

const screenPermission = mustEl<HTMLElement>('screen-permission');
const screenMenu = mustEl<HTMLElement>('screen-menu');
const screenPause = mustEl<HTMLElement>('screen-pause');
const screenGameOver = mustEl<HTMLElement>('screen-gameover');

const loaderDot = mustEl<HTMLElement>('loader-dot');
const loaderText = mustEl<HTMLElement>('loader-text');
const menuInputBadge = mustEl<HTMLElement>('menu-input-badge');
const menuHint = mustEl<HTMLElement>('menu-hint');

const btnEnableCam = mustEl<HTMLButtonElement>('btn-enable-cam');
const btnPlayMouse = mustEl<HTMLButtonElement>('btn-play-mouse');
const btnStartMatch = mustEl<HTMLButtonElement>('btn-start-match');
const btnBackPerm = mustEl<HTMLButtonElement>('btn-back-perm');
const btnPause = mustEl<HTMLButtonElement>('btn-pause');
const btnMute = mustEl<HTMLButtonElement>('btn-mute');
const btnResume = mustEl<HTMLButtonElement>('btn-resume');
const btnRestartPause = mustEl<HTMLButtonElement>('btn-restart-from-pause');
const btnMenuPause = mustEl<HTMLButtonElement>('btn-menu-from-pause');
const btnRematch = mustEl<HTMLButtonElement>('btn-rematch');
const btnToMenu = mustEl<HTMLButtonElement>('btn-to-menu');

const gameoverWinner = mustEl<HTMLElement>('gameover-winner');
const finalP1 = mustEl<HTMLElement>('final-p1');
const finalP2 = mustEl<HTMLElement>('final-p2');
const goalBanner = mustEl<HTMLElement>('goal-banner');

const permRecords = mustEl<HTMLElement>('perm-records');
const menuRecords = mustEl<HTMLElement>('menu-records');
const gameoverRecords = mustEl<HTMLElement>('gameover-records');

const modeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.mode-card'));

let selectedMode: GameMode = '1p';
let goalBannerTimer: number | null = null;

const audio = new SynthAudio();
const tracker = new HandTracker(video);

function renderRecords(data: RecordsData): void {
  const html = `
    <span>1P: <b>${data.wins1P}V</b> / <b>${data.losses1P}D</b></span>
    <span>Melhor sequência: <b>${data.bestStreak1P}</b></span>
    <span>2P Local: <b>J1 ${data.winsP1Local}</b> × <b>${data.winsP2Local} J2</b></span>
  `;
  permRecords.innerHTML = html;
  menuRecords.innerHTML = html;
  gameoverRecords.innerHTML = html;
}

function syncModeButtons(mode: GameMode): void {
  selectedMode = mode;
  for (const btn of modeButtons) {
    btn.classList.toggle('selected', btn.dataset.mode === mode);
  }
  engine.setMode(mode);
  updateMenuTexts();
}

function updateMenuTexts(): void {
  if (selectedMode === 'mouse') {
    menuInputBadge.textContent = 'MODO MOUSE / TOQUE';
    menuHint.textContent = 'Mova o mouse ou arraste o dedo no lado azul para controlar seu taco contra a IA.';
  } else if (selectedMode === '2p') {
    menuInputBadge.textContent = tracker.isReady ? 'WEBCAM PRONTA (2 MÃOS)' : 'WEBCAM NECESSÁRIA';
    menuHint.textContent = 'Duas mãos na mesma câmera: mão esquerda controla J1 (azul) e direita controla J2 (rosa).';
  } else {
    menuInputBadge.textContent = tracker.isReady
      ? `WEBCAM PRONTA (${tracker.delegateInUse ?? 'GPU'})`
      : 'FALLBACK MOUSE DISPONÍVEL';
    menuHint.textContent = 'Use a palma da mão para controlar o taco azul contra a IA progressiva.';
  }
}

function showGoalBanner(scorer: PlayerSide): void {
  goalBanner.classList.remove('hidden', 'p2');
  void goalBanner.offsetWidth; // reinicia animação CSS
  if (scorer === 'right') {
    goalBanner.classList.add('p2');
  }
  goalBanner.textContent = 'GOL!';
  if (goalBannerTimer !== null) {
    window.clearTimeout(goalBannerTimer);
  }
  goalBannerTimer = window.setTimeout(() => {
    goalBanner.classList.add('hidden');
  }, 850);
}

function syncUI(snap: MatchSnapshot): void {
  scoreP1El.textContent = String(snap.scoreP1);
  scoreP2El.textContent = String(snap.scoreP2);

  if (snap.mode === '2p') {
    p1LabelEl.textContent = 'J1';
    p2LabelEl.textContent = 'J2';
    hudModeBadge.textContent = '2P LOCAL';
  } else if (snap.mode === 'mouse') {
    p1LabelEl.textContent = 'J1';
    p2LabelEl.textContent = 'IA';
    hudModeBadge.textContent = 'MOUSE vs IA';
  } else {
    p1LabelEl.textContent = 'J1';
    p2LabelEl.textContent = 'IA';
    hudModeBadge.textContent = '1P vs IA';
  }

  screenPermission.classList.toggle('hidden', snap.state !== 'IDLE_PERMISSION');
  screenMenu.classList.toggle('hidden', snap.state !== 'MENU');
  screenPause.classList.toggle('hidden', !(snap.state === 'PLAYING' && snap.paused));
  screenGameOver.classList.toggle('hidden', snap.state !== 'GAME_OVER');
  hud.classList.toggle('hidden', snap.state !== 'PLAYING');

  const showMiniCam = snap.state === 'PLAYING' && snap.mode !== 'mouse' && tracker.isReady;
  miniCamWrap.classList.toggle('hidden', !showMiniCam);
  if (showMiniCam) {
    miniCamStatus.textContent =
      snap.handsDetected > 0
        ? `${snap.handsDetected} mão(s) · ${snap.visionFps} FPS`
        : 'Mostre a palma';
  }
}

const engine = new AirHockeyEngine(gameCanvas, miniCamCanvas, video, tracker, audio, {
  onSnapshot: syncUI,
  onGoal: showGoalBanner,
  onMatchOver: (winner, s1, s2, records) => {
    finalP1.textContent = String(s1);
    finalP2.textContent = String(s2);
    if (selectedMode === '2p') {
      gameoverWinner.textContent = winner === 'left' ? 'JOGADOR 1 VENCEU!' : 'JOGADOR 2 VENCEU!';
    } else {
      gameoverWinner.textContent = winner === 'left' ? 'VITÓRIA!' : 'A IA VENCEU!';
    }
    renderRecords(records);
  },
});

async function enableCameraAndEnterMenu(): Promise<void> {
  audio.unlock();
  btnEnableCam.disabled = true;
  loaderDot.className = 'dot';

  const ok = await tracker.init((message, phase) => {
    loaderText.textContent = message;
    loaderDot.className = phase === 'ready' ? 'dot ready' : phase === 'error' ? 'dot error' : 'dot';
  });

  btnEnableCam.disabled = false;
  if (ok) {
    if (selectedMode === 'mouse') {
      syncModeButtons('1p');
    }
    updateMenuTexts();
    engine.setState('MENU');
  }
}

for (const btn of modeButtons) {
  btn.addEventListener('click', () => {
    audio.unlock();
    const m = (btn.dataset.mode as GameMode) || '1p';
    syncModeButtons(m);
  });
}

btnEnableCam.addEventListener('click', () => {
  void enableCameraAndEnterMenu();
});

btnPlayMouse.addEventListener('click', () => {
  audio.unlock();
  syncModeButtons('mouse');
  engine.setState('MENU');
});

btnStartMatch.addEventListener('click', () => {
  audio.unlock();
  if (selectedMode !== 'mouse' && !tracker.isReady) {
    syncModeButtons('mouse');
  }
  engine.startMatch();
});

btnBackPerm.addEventListener('click', () => {
  engine.setState('IDLE_PERMISSION');
});

btnPause.addEventListener('click', () => engine.togglePause());
btnResume.addEventListener('click', () => engine.togglePause());
btnRestartPause.addEventListener('click', () => engine.startMatch());
btnMenuPause.addEventListener('click', () => engine.setState('MENU'));
btnRematch.addEventListener('click', () => engine.startMatch());
btnToMenu.addEventListener('click', () => engine.setState('MENU'));

btnMute.addEventListener('click', () => {
  audio.unlock();
  const muted = audio.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code === 'KeyP') {
    e.preventDefault();
    engine.togglePause();
  }
  if (e.code === 'KeyM') {
    const muted = audio.toggleMute();
    btnMute.textContent = muted ? '🔇' : '🔊';
  }
});

renderRecords(loadRecords());
updateMenuTexts();
engine.start();
