// Motor de Arkanoid portado desde references/started-games/04-arkanoid/game.js.
// Sin React y sin acceso a window/document a nivel de módulo.

import { BLOCK_COLS, LEVELS, type BlockColor } from './levels';
import { EXPLOSION_DURATION } from './sprites';

export const ARKANOID_WIDTH = 800;
export const ARKANOID_HEIGHT = 600;

export type ArkanoidState = 'loading' | 'playing' | 'gameover' | 'win' | 'error';

// ── Constantes ────────────────────────────────────────────────────────────────

const PADDLE_W = 81;
const PADDLE_H = 14;
const PADDLE_Y = 560;
const PADDLE_SPEED = 400; // px/s con teclado
const PADDLE_CATCH = 8; // px por debajo de la pala en los que aún rebota

const BALL_SIZE = 16;
const BASE_BALL_VX = 200; // px/s, multiplicados por la velocidad del nivel
const BASE_BALL_VY = -300;

const BLOCK_W = 64;
const BLOCK_H = 24;
const BLOCKS_ORIGIN_X = (ARKANOID_WIDTH - BLOCK_COLS * BLOCK_W) / 2;
const BLOCKS_ORIGIN_Y = 80;

const INITIAL_LIVES = 3;
const BLOCK_POINTS = 10;

// ── Estado ────────────────────────────────────────────────────────────────────

interface Block {
  x: number;
  y: number;
  color: BlockColor;
}

interface Explosion extends Block {
  elapsed: number; // ms
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Keys {
  left: boolean;
  right: boolean;
}

interface GameState {
  paddleX: number;
  ball: Ball;
  blocks: Block[]; // solo los que quedan por romper
  explosions: Explosion[];
  score: number;
  lives: number;
  level: number; // 1..LEVELS.length
  state: ArkanoidState;
}

// Pelota sobre el centro de la pala, con la velocidad del nivel.
function serveBall(paddleX: number, level: number): Ball {
  const { speed } = LEVELS[level - 1];
  return {
    x: paddleX + (PADDLE_W - BALL_SIZE) / 2,
    y: PADDLE_Y - BALL_SIZE,
    vx: BASE_BALL_VX * speed,
    vy: BASE_BALL_VY * speed,
  };
}

function levelBlocks(level: number): Block[] {
  return LEVELS[level - 1].blocks.map(({ col, row, color }) => ({
    x: BLOCKS_ORIGIN_X + col * BLOCK_W,
    y: BLOCKS_ORIGIN_Y + row * BLOCK_H,
    color,
  }));
}

function initGame(state: ArkanoidState): GameState {
  const paddleX = (ARKANOID_WIDTH - PADDLE_W) / 2;
  return {
    paddleX,
    ball: serveBall(paddleX, 1),
    blocks: levelBlocks(1),
    explosions: [],
    score: 0,
    lives: INITIAL_LIVES,
    level: 1,
    state,
  };
}

// ── Reglas ────────────────────────────────────────────────────────────────────

// La pala se queda donde está; puntos y vidas se conservan.
function loadLevel(g: GameState, level: number) {
  g.level = level;
  g.blocks = levelBlocks(level);
  g.explosions = [];
  g.ball = serveBall(g.paddleX, level);
}

function movePaddle(g: GameState, x: number) {
  g.paddleX = Math.max(0, Math.min(ARKANOID_WIDTH - PADDLE_W, x));
}

function bounceOnWalls(ball: Ball) {
  if (ball.x <= 0) {
    ball.x = 0;
    ball.vx = Math.abs(ball.vx);
  }
  if (ball.x + BALL_SIZE >= ARKANOID_WIDTH) {
    ball.x = ARKANOID_WIDTH - BALL_SIZE;
    ball.vx = -Math.abs(ball.vx);
  }
  if (ball.y <= 0) {
    ball.y = 0;
    ball.vy = Math.abs(ball.vy);
  }
}

// Solo invierte vy: el ángulo no depende del punto de impacto.
function bounceOnPaddle(ball: Ball, paddleX: number) {
  const bottom = ball.y + BALL_SIZE;
  if (
    ball.vy > 0 &&
    ball.x + BALL_SIZE > paddleX &&
    ball.x < paddleX + PADDLE_W &&
    bottom >= PADDLE_Y &&
    bottom <= PADDLE_Y + PADDLE_H + PADDLE_CATCH
  ) {
    ball.y = PADDLE_Y - BALL_SIZE;
    ball.vy = -Math.abs(ball.vy);
  }
}

function hitsBlock(ball: Ball, block: Block): boolean {
  return (
    ball.x < block.x + BLOCK_W &&
    ball.x + BALL_SIZE > block.x &&
    ball.y < block.y + BLOCK_H &&
    ball.y + BALL_SIZE > block.y
  );
}

// Rompe como máximo un bloque por frame.
function breakBlock(g: GameState) {
  const index = g.blocks.findIndex((block) => hitsBlock(g.ball, block));
  if (index === -1) return;
  const [block] = g.blocks.splice(index, 1);
  g.explosions.push({ ...block, elapsed: 0 });
  g.score += BLOCK_POINTS;
  g.ball.vy = -g.ball.vy;
  if (g.blocks.length > 0) return;
  if (g.level < LEVELS.length) loadLevel(g, g.level + 1);
  else g.state = 'win';
}

function loseBall(g: GameState) {
  g.lives--;
  if (g.lives <= 0) g.state = 'gameover';
  else g.ball = serveBall(g.paddleX, g.level);
}

// dt en segundos.
function update(g: GameState, dt: number, keys: Keys) {
  if (g.state !== 'playing') return;

  if (keys.left) movePaddle(g, g.paddleX - PADDLE_SPEED * dt);
  if (keys.right) movePaddle(g, g.paddleX + PADDLE_SPEED * dt);

  g.ball.x += g.ball.vx * dt;
  g.ball.y += g.ball.vy * dt;

  bounceOnWalls(g.ball);
  bounceOnPaddle(g.ball, g.paddleX);
  breakBlock(g);

  for (const explosion of g.explosions) explosion.elapsed += dt * 1000;
  g.explosions = g.explosions.filter((explosion) => explosion.elapsed < EXPLOSION_DURATION);

  if (g.ball.y > ARKANOID_HEIGHT) loseBall(g);
}
