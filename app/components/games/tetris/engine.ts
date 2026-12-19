// Motor de Tetris portado desde references/started-games/03-tetris/game.js.
// Sin React y sin acceso a window/document a nivel de módulo: todo vive dentro
// de createTetrisEngine(), que registra su listener y lo quita en destroy().

export const TETRIS_WIDTH = 800;
export const TETRIS_HEIGHT = 600;

export type TetrisState = 'playing' | 'gameover';

export interface TetrisSnapshot {
  score: number;
  lines: number;
  level: number;
  state: TetrisState;
  paused: boolean;
}

export interface TetrisEngineOptions {
  canvas: HTMLCanvasElement;
  onChange: (snapshot: TetrisSnapshot) => void; // solo cuando cambia algún campo
  onGameOver: (finalScore: number) => void; // una vez por partida
}

export interface TetrisEngine {
  pause(): void;
  resume(): void;
  togglePause(): void;
  restart(): void;
  end(): void; // fuerza game over y llama a onGameOver
  destroy(): void; // cancela el rAF y quita los listeners
}

// ── Constantes ────────────────────────────────────────────────────────────────

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

// El tablero ocupa 300×600 en el centro del canvas; los paneles van a los lados.
const BOARD_W = COLS * BLOCK;
const BOARD_H = ROWS * BLOCK;
const BOARD_X = (TETRIS_WIDTH - BOARD_W) / 2;
const PANEL_GAP = 30;
const NEXT_CELLS = 4;

const LINE_SCORES = [0, 100, 300, 500, 800]; // por líneas limpiadas a la vez
const LINES_PER_LEVEL = 10;
const SOFT_DROP_POINTS = 1; // por fila
const HARD_DROP_POINTS = 2; // por fila

const BASE_INTERVAL = 1000; // ms entre caídas en nivel 1
const INTERVAL_STEP = 90; // ms menos por nivel
const MIN_INTERVAL = 100;
const MAX_DT = 50; // ms; evita saltos tras un frame largo

// Desplazamientos horizontales que se prueban al rotar, en este orden.
const KICKS = [0, -1, 1, -2, 2];

// ── Piezas ────────────────────────────────────────────────────────────────────

// Cada celda guarda 0 (vacía) o el índice de la pieza, que también es su color.
type Grid = number[][];

// prettier-ignore
const PIECES: Grid[] = [
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // 1: I
  [[2,2],[2,2]],                             // 2: O
  [[0,3,0],[3,3,3],[0,0,0]],                 // 3: T
  [[0,4,4],[4,4,0],[0,0,0]],                 // 4: S
  [[5,5,0],[0,5,5],[0,0,0]],                 // 5: Z
  [[6,0,0],[6,6,6],[0,0,0]],                 // 6: J
  [[0,0,7],[7,7,7],[0,0,0]],                 // 7: L
  // [[8,8,8],[8,0,8],[8,8,8]],                 // 8: tuerca
];

interface Piece {
  shape: Grid;
  x: number;
  y: number;
}

function randomPiece(): Piece {
  const shape = PIECES[Math.floor(Math.random() * PIECES.length)].map((row) => [...row]);
  return { shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function rotateCW(shape: Grid): Grid {
  const rows = shape.length;
  const cols = shape[0].length;
  const result: Grid = Array.from({ length: cols }, () => new Array<number>(rows).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) result[c][rows - 1 - r] = shape[r][c];
  }
  return result;
}

// Paleta de game.js; el índice es el valor de la celda.
const COLORS = [
  '', // 0: vacía
  '#4dd0e1', // I
  '#ffd54f', // O
  '#ba68c8', // T
  '#81c784', // S
  '#e57373', // Z
  '#90caf9', // J
  '#ffb74d', // L
  '#9e9e9e', // tuerca
];

// Tema oscuro de style.css.
const COLOR_BG = '#0f0f17';
const COLOR_BOARD = '#1a1a25';
const COLOR_GRID = '#22222e';
const COLOR_BORDER = '#2a2a3a';
const COLOR_LABEL = '#555570';
const COLOR_VALUE = '#7aa2f7';
const FONT = "'Courier New', Courier, monospace";
const GHOST_ALPHA = 0.2;

// ── Estado del juego ──────────────────────────────────────────────────────────

interface GameState {
  board: Grid;
  current: Piece;
  next: Piece;
  score: number;
  lines: number;
  level: number;
  state: TetrisState;
  dropAccum: number; // ms acumulados desde la última caída
}

const emptyRow = () => new Array<number>(COLS).fill(0);

function initGame(): GameState {
  return {
    board: Array.from({ length: ROWS }, emptyRow),
    current: randomPiece(),
    next: randomPiece(),
    score: 0,
    lines: 0,
    level: 1,
    state: 'playing',
    dropAccum: 0,
  };
}

const dropInterval = (level: number) =>
  Math.max(MIN_INTERVAL, BASE_INTERVAL - (level - 1) * INTERVAL_STEP);

// ── Reglas ────────────────────────────────────────────────────────────────────

function collide(board: Grid, shape: Grid, ox: number, oy: number): boolean {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const x = ox + c;
      const y = oy + r;
      if (x < 0 || x >= COLS || y >= ROWS) return true;
      if (y >= 0 && board[y][x]) return true;
    }
  }
  return false;
}

function tryMove(g: GameState, dx: number) {
  if (!collide(g.board, g.current.shape, g.current.x + dx, g.current.y)) g.current.x += dx;
}

function tryRotate(g: GameState) {
  const rotated = rotateCW(g.current.shape);
  for (const kick of KICKS) {
    if (!collide(g.board, rotated, g.current.x + kick, g.current.y)) {
      g.current.shape = rotated;
      g.current.x += kick;
      return;
    }
  }
}

function ghostY(g: GameState): number {
  let y = g.current.y;
  while (!collide(g.board, g.current.shape, g.current.x, y + 1)) y++;
  return y;
}

function merge(g: GameState) {
  const { shape, x, y } = g.current;
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c]) g.board[y + r][x + c] = shape[r][c];
    }
  }
}

function clearLines(g: GameState) {
  const kept = g.board.filter((row) => row.some((cell) => cell === 0));
  const cleared = ROWS - kept.length;
  if (cleared === 0) return;
  g.board = [...Array.from({ length: cleared }, emptyRow), ...kept];
  g.lines += cleared;
  // Se puntúa con el nivel anterior a sumar estas líneas.
  g.score += LINE_SCORES[cleared] * g.level;
  g.level = Math.floor(g.lines / LINES_PER_LEVEL) + 1;
}

function spawn(g: GameState) {
  g.current = g.next;
  g.next = randomPiece();
  if (collide(g.board, g.current.shape, g.current.x, g.current.y)) g.state = 'gameover';
}

function lockPiece(g: GameState) {
  merge(g);
  clearLines(g);
  spawn(g);
}

// Baja una fila o fija la pieza si no puede. Devuelve true si ha bajado.
function stepDown(g: GameState): boolean {
  if (collide(g.board, g.current.shape, g.current.x, g.current.y + 1)) {
    lockPiece(g);
    return false;
  }
  g.current.y++;
  return true;
}

function softDrop(g: GameState) {
  if (stepDown(g)) g.score += SOFT_DROP_POINTS;
}

function hardDrop(g: GameState) {
  const y = ghostY(g);
  g.score += (y - g.current.y) * HARD_DROP_POINTS;
  g.current.y = y;
  lockPiece(g);
}

// Gravedad: no da puntos.
function update(g: GameState, dtMs: number) {
  if (g.state === 'gameover') return;
  g.dropAccum += dtMs;
  if (g.dropAccum >= dropInterval(g.level)) {
    g.dropAccum = 0;
    stepDown(g);
  }
}

// ── Dibujo ────────────────────────────────────────────────────────────────────

function drawBlock(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  cell: number,
  alpha: number,
) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = COLORS[cell];
  ctx.fillRect(px + 1, py + 1, BLOCK - 2, BLOCK - 2);
  // Brillo superior
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(px + 1, py + 1, BLOCK - 2, 4);
  ctx.globalAlpha = 1;
}

// Dibuja las celdas ocupadas de una cuadrícula con su esquina en (px, py).
function drawCells(ctx: CanvasRenderingContext2D, cells: Grid, px: number, py: number, alpha = 1) {
  for (let r = 0; r < cells.length; r++) {
    for (let c = 0; c < cells[r].length; c++) {
      if (cells[r][c]) drawBlock(ctx, px + c * BLOCK, py + r * BLOCK, cells[r][c], alpha);
    }
  }
}

function drawFrame(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = COLOR_BOARD;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLOR_BORDER;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
}

function drawGrid(ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = COLOR_GRID;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  for (let c = 1; c < COLS; c++) {
    ctx.moveTo(BOARD_X + c * BLOCK, 0);
    ctx.lineTo(BOARD_X + c * BLOCK, BOARD_H);
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.moveTo(BOARD_X, r * BLOCK);
    ctx.lineTo(BOARD_X + BOARD_W, r * BLOCK);
  }
  ctx.stroke();
}

function drawLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
  ctx.fillStyle = COLOR_LABEL;
  ctx.font = `bold 14px ${FONT}`;
  ctx.fillText(text, x, y);
}

function drawPanels(ctx: CanvasRenderingContext2D, g: GameState) {
  ctx.textBaseline = 'alphabetic';

  // Izquierda: valores alineados contra el tablero
  const statsX = BOARD_X - PANEL_GAP;
  const stats: [string, number][] = [
    ['SCORE', g.score],
    ['LINES', g.lines],
    ['LEVEL', g.level],
  ];
  ctx.textAlign = 'right';
  stats.forEach(([label, value], i) => {
    const y = 40 + i * 80;
    drawLabel(ctx, label, statsX, y);
    ctx.fillStyle = COLOR_VALUE;
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillText(value.toLocaleString('es-ES'), statsX, y + 30);
  });

  // Derecha: siguiente pieza
  const nextX = BOARD_X + BOARD_W + PANEL_GAP;
  const nextY = 54;
  const size = NEXT_CELLS * BLOCK;
  ctx.textAlign = 'left';
  drawLabel(ctx, 'NEXT', nextX, 40);
  drawFrame(ctx, nextX, nextY, size, size);
  const { shape } = g.next;
  const offX = Math.floor((NEXT_CELLS - shape[0].length) / 2);
  const offY = Math.floor((NEXT_CELLS - shape.length) / 2);
  drawCells(ctx, shape, nextX + offX * BLOCK, nextY + offY * BLOCK);
}

function draw(ctx: CanvasRenderingContext2D, g: GameState) {
  ctx.fillStyle = COLOR_BG;
  ctx.fillRect(0, 0, TETRIS_WIDTH, TETRIS_HEIGHT);

  drawFrame(ctx, BOARD_X, 0, BOARD_W, BOARD_H);
  drawGrid(ctx);
  drawCells(ctx, g.board, BOARD_X, 0);

  const { shape, x, y } = g.current;
  const px = BOARD_X + x * BLOCK;
  // En gameover la pieza nueva se solapa con la pila: no hay fantasma que marcar.
  if (g.state === 'playing') drawCells(ctx, shape, px, ghostY(g) * BLOCK, GHOST_ALPHA);
  drawCells(ctx, shape, px, y * BLOCK);

  drawPanels(ctx, g);
  // Sin overlay "GAME OVER": el fin de partida lo muestra el modal de la plataforma.
}

// ── Motor ─────────────────────────────────────────────────────────────────────

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

// Acción de cada tecla. Mantenerla pulsada repite con la autorepetición del teclado.
const KEY_ACTIONS: Partial<Record<string, (g: GameState) => void>> = {
  ArrowLeft: (g) => tryMove(g, -1),
  ArrowRight: (g) => tryMove(g, 1),
  ArrowDown: softDrop,
  ArrowUp: tryRotate,
  KeyX: tryRotate,
  Space: hardDrop,
};

export function createTetrisEngine(opts: TetrisEngineOptions): TetrisEngine {
  const { canvas, onChange, onGameOver } = opts;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Tetris: el canvas no soporta contexto 2D');

  let g = initGame();
  let paused = false;
  let destroyed = false;
  let rafId: number | null = null;
  let lastTime: number | null = null;
  let gameOverNotified = false;
  let lastSnapshot: TetrisSnapshot | null = null;

  const emit = () => {
    const snapshot: TetrisSnapshot = {
      score: g.score,
      lines: g.lines,
      level: g.level,
      state: g.state,
      paused,
    };
    const prev = lastSnapshot;
    if (
      prev &&
      prev.score === snapshot.score &&
      prev.lines === snapshot.lines &&
      prev.level === snapshot.level &&
      prev.state === snapshot.state &&
      prev.paused === snapshot.paused
    ) {
      return;
    }
    lastSnapshot = snapshot;
    onChange(snapshot);
  };

  const stopLoop = () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
  };

  // Pinta y notifica el estado actual; si la partida ha terminado, detiene el loop.
  const sync = () => {
    draw(ctx, g);
    emit();
    if (g.state !== 'gameover') return;
    stopLoop();
    if (gameOverNotified) return;
    gameOverNotified = true;
    onGameOver(g.score);
  };

  const loop = (ts: number) => {
    const dt = lastTime === null ? 0 : Math.min(ts - lastTime, MAX_DT);
    lastTime = ts;
    rafId = requestAnimationFrame(loop);
    update(g, dt);
    sync();
  };

  const startLoop = () => {
    if (rafId !== null) return;
    // lastTime a null: el primer frame tras arrancar/reanudar usa dt = 0 (sin saltos).
    lastTime = null;
    rafId = requestAnimationFrame(loop);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (paused || g.state === 'gameover') return;
    if (isEditableTarget(e.target)) return;
    const action = KEY_ACTIONS[e.code];
    if (!action) return;
    // Las flechas y Espacio harían scroll o activarían el botón con foco.
    e.preventDefault();
    action(g);
    sync();
  };

  window.addEventListener('keydown', onKeyDown);

  const pause = () => {
    if (destroyed || paused || g.state === 'gameover') return;
    paused = true;
    stopLoop();
    emit();
  };

  const resume = () => {
    if (destroyed || !paused) return;
    paused = false;
    startLoop();
    emit();
  };

  const engine: TetrisEngine = {
    pause,
    resume,
    togglePause() {
      if (paused) resume();
      else pause();
    },
    restart() {
      if (destroyed) return;
      stopLoop();
      g = initGame();
      paused = false;
      gameOverNotified = false;
      sync();
      startLoop();
    },
    end() {
      if (destroyed || g.state === 'gameover') return;
      g.state = 'gameover';
      paused = false;
      sync();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      window.removeEventListener('keydown', onKeyDown);
    },
  };

  // Arranque
  sync();
  startLoop();

  return engine;
}
