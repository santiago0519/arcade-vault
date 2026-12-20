// Motor de Snake. No hay un game.js que portar: las reglas se definen en
// specs/10-juego-snake.md. Sin React y sin acceso a window/document a nivel de módulo:
// todo vive dentro de createSnakeEngine(), que registra sus listeners y los quita en destroy().

import { FRUIT_SPRITES, type FruitSprite } from './sprites';

export const SNAKE_WIDTH = 800;
export const SNAKE_HEIGHT = 600;

export type SnakeState = 'loading' | 'playing' | 'gameover' | 'win' | 'error';

export interface SnakeSnapshot {
  score: number;
  level: number;
  fruits: number; // frutas comidas en la partida
  state: SnakeState;
  paused: boolean;
}

export interface SnakeEngineOptions {
  canvas: HTMLCanvasElement;
  onChange: (snapshot: SnakeSnapshot) => void; // solo cuando cambia algún campo
  onGameOver: (finalScore: number) => void; // una vez por partida, también al ganar
}

export interface SnakeEngine {
  pause(): void;
  resume(): void;
  togglePause(): void;
  restart(): void;
  end(): void; // fuerza gameover y llama a onGameOver
  destroy(): void; // cancela el rAF, quita los listeners y anula la carga pendiente
}

// ── Constantes ────────────────────────────────────────────────────────────────

const COLS = 20;
const ROWS = 14;
const CELL = 40;
const BOARD_Y = 40; // el tablero empieza bajo la franja del HUD

const START_ROW = 7;
const START_HEAD_COL = 5;
const START_LENGTH = 3;

const BASE_STEP_MS = 160; // intervalo por paso en el nivel 1
const STEP_MS_PER_LEVEL = 10;
const MIN_STEP_MS = 70; // se alcanza en el nivel 10
// ms; evita saltos tras un frame largo. Al ser menor que MIN_STEP_MS, nunca hay
// más de un paso por frame.
const MAX_DT = 50;

const MAX_QUEUED_TURNS = 2;
const FRUITS_PER_LEVEL = 5;
const POINTS_PER_LEVEL = 10; // cada fruta vale 10 × nivel

const SWIPE_PX = 24; // px CSS que hay que recorrer con el dedo para girar

const FRUITS_SRC = '/games/snake/fruits.png';

const COLOR_BG = '#0a0f0a';
const COLOR_GRID = '#142014';
const COLOR_DIVIDER = '#2b7a38';
const COLOR_BODY = '#3fa34d';
const COLOR_BODY_EDGE = '#2b7a38';
const COLOR_HEAD = '#5fd068';
const COLOR_EYE = '#0a0f0a';
const COLOR_TEXT = '#fff';

const LINE_W = 2; // rejilla y separador del HUD
const SEGMENT_GAP = 1; // px libres a cada lado del segmento
const SEGMENT_SIZE = CELL - SEGMENT_GAP * 2;
const BODY_EDGE_H = 6;
const EYE_SIZE = 6;
const EYE_NEAR = 8; // distancia de los ojos a los bordes de la celda
const EYE_FAR = CELL - EYE_NEAR - EYE_SIZE;
const FRUIT_SCALE = 0.2; // cada píxel del dibujo (10 px en la hoja) ocupa 2×2

const HUD_FONT = 'bold 18px monospace';
const HUD_MARGIN = 10;
const HUD_TEXT_Y = 20;

// ── Estado ────────────────────────────────────────────────────────────────────

type Direction = 'up' | 'down' | 'left' | 'right';

interface Cell {
  col: number;
  row: number;
}

interface Fruit extends Cell {
  sprite: FruitSprite;
}

interface GameState {
  snake: Cell[]; // la cabeza es el primer elemento
  direction: Direction;
  turns: Direction[]; // giros pendientes, uno por paso
  fruit: Fruit | null; // null solo con el tablero lleno
  score: number;
  level: number;
  fruits: number; // frutas comidas en la partida
  state: SnakeState;
}

const DELTAS: Record<Direction, Cell> = {
  up: { col: 0, row: -1 },
  down: { col: 0, row: 1 },
  left: { col: -1, row: 0 },
  right: { col: 1, row: 0 },
};

const OPPOSITES: Record<Direction, Direction> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

function sameCell(a: Cell, b: Cell): boolean {
  return a.col === b.col && a.row === b.row;
}

// Elige sobre la lista de celdas libres: con el tablero casi lleno, probar celdas
// al azar hasta acertar podría tardar mucho. Devuelve null si no queda ninguna.
function placeFruit(snake: Cell[]): Fruit | null {
  const free: Cell[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const cell = { col, row };
      if (!snake.some((segment) => sameCell(segment, cell))) free.push(cell);
    }
  }
  if (free.length === 0) return null;
  const cell = free[Math.floor(Math.random() * free.length)];
  const sprite = FRUIT_SPRITES[Math.floor(Math.random() * FRUIT_SPRITES.length)];
  return { ...cell, sprite };
}

function initGame(state: SnakeState): GameState {
  const snake = Array.from({ length: START_LENGTH }, (_, i) => ({
    col: START_HEAD_COL - i,
    row: START_ROW,
  }));
  return {
    snake,
    direction: 'right',
    turns: [],
    fruit: placeFruit(snake),
    score: 0,
    level: 1,
    fruits: 0,
    state,
  };
}

// ── Reglas ────────────────────────────────────────────────────────────────────

function stepInterval(level: number): number {
  return Math.max(MIN_STEP_MS, BASE_STEP_MS - (level - 1) * STEP_MS_PER_LEVEL);
}

// Se valida contra el último giro encolado, no contra la dirección actual: así dos
// giros rápidos no pueden invertir la marcha.
function queueTurn(g: GameState, direction: Direction) {
  if (g.turns.length >= MAX_QUEUED_TURNS) return;
  const last = g.turns.at(-1) ?? g.direction;
  if (direction === last || direction === OPPOSITES[last]) return;
  g.turns.push(direction);
}

function isCrash(snake: Cell[], head: Cell): boolean {
  if (head.col < 0 || head.col >= COLS || head.row < 0 || head.row >= ROWS) return true;
  // La cola deja libre su celda en este mismo paso. Al comer no se mueve, pero
  // entonces la cabeza entra en la celda de la fruta, que nunca está sobre la serpiente.
  return snake.slice(0, -1).some((segment) => sameCell(segment, head));
}

function eatFruit(g: GameState) {
  g.score += POINTS_PER_LEVEL * g.level; // con el nivel anterior a contar esta fruta
  g.fruits++;
  g.level = Math.floor(g.fruits / FRUITS_PER_LEVEL) + 1;
  g.fruit = placeFruit(g.snake);
  if (!g.fruit) g.state = 'win';
}

// Avanza una celda. Si choca, la serpiente se queda en su última posición válida.
function step(g: GameState) {
  if (g.state !== 'playing') return;

  g.direction = g.turns.shift() ?? g.direction;
  const delta = DELTAS[g.direction];
  const head = { col: g.snake[0].col + delta.col, row: g.snake[0].row + delta.row };

  if (isCrash(g.snake, head)) {
    g.state = 'gameover';
    return;
  }

  g.snake.unshift(head);
  if (g.fruit && sameCell(head, g.fruit)) eatFruit(g);
  else g.snake.pop();
}

// ── Dibujo ────────────────────────────────────────────────────────────────────

// Esquina superior izquierda de los dos ojos dentro de la celda, según la marcha.
const EYES: Record<Direction, [number, number][]> = {
  up: [
    [EYE_NEAR, EYE_NEAR],
    [EYE_FAR, EYE_NEAR],
  ],
  down: [
    [EYE_NEAR, EYE_FAR],
    [EYE_FAR, EYE_FAR],
  ],
  left: [
    [EYE_NEAR, EYE_NEAR],
    [EYE_NEAR, EYE_FAR],
  ],
  right: [
    [EYE_FAR, EYE_NEAR],
    [EYE_FAR, EYE_FAR],
  ],
};

function cellOrigin({ col, row }: Cell): { x: number; y: number } {
  return { x: col * CELL, y: BOARD_Y + row * CELL };
}

function drawBoard(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = COLOR_BG;
  ctx.fillRect(0, 0, SNAKE_WIDTH, SNAKE_HEIGHT);

  ctx.fillStyle = COLOR_GRID;
  for (let col = 1; col < COLS; col++) {
    ctx.fillRect(col * CELL - LINE_W / 2, BOARD_Y, LINE_W, ROWS * CELL);
  }
  for (let row = 1; row < ROWS; row++) {
    ctx.fillRect(0, BOARD_Y + row * CELL - LINE_W / 2, SNAKE_WIDTH, LINE_W);
  }

  ctx.fillStyle = COLOR_DIVIDER;
  ctx.fillRect(0, BOARD_Y - LINE_W, SNAKE_WIDTH, LINE_W);
}

function drawFruit(ctx: CanvasRenderingContext2D, sheet: CanvasImageSource, fruit: Fruit) {
  const { x, y, w, h } = fruit.sprite;
  const origin = cellOrigin(fruit);
  const dw = w * FRUIT_SCALE;
  const dh = h * FRUIT_SCALE;
  ctx.drawImage(sheet, x, y, w, h, origin.x + (CELL - dw) / 2, origin.y + (CELL - dh) / 2, dw, dh);
}

function drawSnake(ctx: CanvasRenderingContext2D, snake: Cell[], direction: Direction) {
  const [head, ...body] = snake;

  for (const segment of body) {
    const { x, y } = cellOrigin(segment);
    ctx.fillStyle = COLOR_BODY;
    ctx.fillRect(x + SEGMENT_GAP, y + SEGMENT_GAP, SEGMENT_SIZE, SEGMENT_SIZE);
    ctx.fillStyle = COLOR_BODY_EDGE;
    ctx.fillRect(x + SEGMENT_GAP, y + CELL - SEGMENT_GAP - BODY_EDGE_H, SEGMENT_SIZE, BODY_EDGE_H);
  }

  const { x, y } = cellOrigin(head);
  ctx.fillStyle = COLOR_HEAD;
  ctx.fillRect(x + SEGMENT_GAP, y + SEGMENT_GAP, SEGMENT_SIZE, SEGMENT_SIZE);
  ctx.fillStyle = COLOR_EYE;
  for (const [dx, dy] of EYES[direction]) ctx.fillRect(x + dx, y + dy, EYE_SIZE, EYE_SIZE);
}

function drawHUD(ctx: CanvasRenderingContext2D, g: GameState) {
  ctx.fillStyle = COLOR_TEXT;
  ctx.font = HUD_FONT;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`PUNTOS: ${g.score.toLocaleString('es-ES')}`, HUD_MARGIN, HUD_TEXT_Y);
  ctx.textAlign = 'center';
  ctx.fillText(`NIVEL: ${g.level}`, SNAKE_WIDTH / 2, HUD_TEXT_Y);
  ctx.textAlign = 'right';
  ctx.fillText(`FRUTAS: ${g.fruits}`, SNAKE_WIDTH - HUD_MARGIN, HUD_TEXT_Y);
}

function draw(ctx: CanvasRenderingContext2D, sheet: CanvasImageSource, g: GameState) {
  ctx.imageSmoothingEnabled = false;
  drawBoard(ctx);
  if (g.fruit) drawFruit(ctx, sheet, g.fruit);
  drawSnake(ctx, g.snake, g.direction);
  drawHUD(ctx, g);
  // Sin overlays: la pausa y el fin de partida los muestra la plataforma.
}

// ── Motor ─────────────────────────────────────────────────────────────────────

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

// Por event.code: WASD conserva su posición física en cualquier distribución de teclado.
const KEY_DIRECTIONS: Partial<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
};

export function createSnakeEngine(opts: SnakeEngineOptions): SnakeEngine {
  const { canvas, onChange, onGameOver } = opts;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Snake: el canvas no soporta contexto 2D');

  const sheet = new Image();
  let g = initGame('loading');
  let paused = false;
  let destroyed = false;
  let rafId: number | null = null;
  let lastTime: number | null = null;
  let elapsed = 0; // ms acumulados desde el último paso
  let gameOverNotified = false;
  let swipeOrigin: { x: number; y: number } | null = null; // null sin gesto en curso
  let lastSnapshot: SnakeSnapshot | null = null;

  const isActive = () => !destroyed && !paused && g.state === 'playing';

  const emit = () => {
    const snapshot: SnakeSnapshot = {
      score: g.score,
      level: g.level,
      fruits: g.fruits,
      state: g.state,
      paused,
    };
    const prev = lastSnapshot;
    if (
      prev &&
      prev.score === snapshot.score &&
      prev.level === snapshot.level &&
      prev.fruits === snapshot.fruits &&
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
    draw(ctx, sheet, g);
    emit();
    if (g.state !== 'gameover' && g.state !== 'win') return;
    stopLoop();
    if (gameOverNotified) return;
    gameOverNotified = true;
    onGameOver(g.score);
  };

  // Entre paso y paso no cambia nada en pantalla, así que solo se repinta al avanzar.
  const loop = (ts: number) => {
    const dt = lastTime === null ? 0 : Math.min(ts - lastTime, MAX_DT);
    lastTime = ts;
    rafId = requestAnimationFrame(loop);
    elapsed += dt;
    const interval = stepInterval(g.level);
    if (elapsed < interval) return;
    elapsed -= interval;
    step(g);
    sync();
  };

  const startLoop = () => {
    if (rafId !== null) return;
    // lastTime a null: el primer frame tras arrancar/reanudar usa dt = 0 (sin saltos).
    lastTime = null;
    rafId = requestAnimationFrame(loop);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return; // atajos como Ctrl+W
    const direction = KEY_DIRECTIONS[e.code];
    if (!direction || !isActive() || isEditableTarget(e.target)) return;
    if (e.code.startsWith('Arrow')) e.preventDefault(); // harían scroll de la página
    queueTurn(g, direction);
  };

  // Con la captura, el gesto sigue aunque el dedo se salga del canvas.
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || !e.isPrimary || !isActive()) return;
    canvas.setPointerCapture(e.pointerId);
    swipeOrigin = { x: e.clientX, y: e.clientY };
  };

  // Gira en cuanto se recorre la distancia, sin esperar a levantar el dedo. El origen
  // pasa a la posición actual para poder encadenar giros en el mismo gesto.
  const onPointerMove = (e: PointerEvent) => {
    if (!swipeOrigin || !e.isPrimary) return;
    if (!isActive()) {
      swipeOrigin = null;
      return;
    }
    const dx = e.clientX - swipeOrigin.x;
    const dy = e.clientY - swipeOrigin.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
    if (Math.abs(dx) > Math.abs(dy)) queueTurn(g, dx > 0 ? 'right' : 'left');
    else queueTurn(g, dy > 0 ? 'down' : 'up');
    swipeOrigin = { x: e.clientX, y: e.clientY };
  };

  const onPointerEnd = (e: PointerEvent) => {
    if (e.isPrimary) swipeOrigin = null;
  };

  window.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerEnd);
  canvas.addEventListener('pointercancel', onPointerEnd);

  const pause = () => {
    if (!isActive()) return;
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

  const engine: SnakeEngine = {
    pause,
    resume,
    togglePause() {
      if (paused) resume();
      else pause();
    },
    restart() {
      if (destroyed || g.state === 'loading' || g.state === 'error') return;
      stopLoop();
      g = initGame('playing'); // también vacía la cola de giros
      paused = false;
      elapsed = 0;
      gameOverNotified = false;
      sync();
      startLoop();
    },
    end() {
      if (destroyed || g.state !== 'playing') return;
      g.state = 'gameover';
      paused = false;
      sync();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      sheet.onload = null;
      sheet.onerror = null;
      window.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerEnd);
      canvas.removeEventListener('pointercancel', onPointerEnd);
    },
  };

  // Arranque: la partida empieza cuando carga la hoja de frutas.
  sheet.onload = () => {
    if (destroyed) return;
    g.state = 'playing';
    sync();
    startLoop();
  };
  sheet.onerror = () => {
    if (destroyed) return;
    g.state = 'error';
    emit();
  };
  emit();
  sheet.src = FRUITS_SRC;

  return engine;
}
