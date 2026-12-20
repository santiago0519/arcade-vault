// Motor de Snake. No hay un game.js que portar: las reglas se definen en
// specs/10-juego-snake.md. Sin React y sin acceso a window/document a nivel de módulo.

import { FRUIT_SPRITES, type FruitSprite } from './sprites';

export const SNAKE_WIDTH = 800;
export const SNAKE_HEIGHT = 600;

export type SnakeState = 'loading' | 'playing' | 'gameover' | 'win' | 'error';

// ── Constantes ────────────────────────────────────────────────────────────────

const COLS = 20;
const ROWS = 14;

const START_ROW = 7;
const START_HEAD_COL = 5;
const START_LENGTH = 3;

const BASE_STEP_MS = 160; // intervalo por paso en el nivel 1
const STEP_MS_PER_LEVEL = 10;
const MIN_STEP_MS = 70; // se alcanza en el nivel 10

const MAX_QUEUED_TURNS = 2;
const FRUITS_PER_LEVEL = 5;
const POINTS_PER_LEVEL = 10; // cada fruta vale 10 × nivel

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
