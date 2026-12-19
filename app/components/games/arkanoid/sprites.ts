// Recortes del spritesheet portados desde
// references/started-games/04-arkanoid/assets/spritesheet.js.
// Los nombres de color son los del original; algunos no coinciden con el color
// que se ve en la imagen (p. ej. 'yellow' y 'hotpink').

import type { BlockColor } from './levels';

export interface SpriteFrame {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export const PADDLE_SPRITE: SpriteFrame = { sx: 32, sy: 112, sw: 162, sh: 14 };
export const BALL_SPRITE: SpriteFrame = { sx: 32, sy: 32, sw: 16, sh: 16 };

const BLOCK_SW = 32;
const BLOCK_SH = 16;

function blockFrame(sx: number, sy: number): SpriteFrame {
  return { sx, sy, sw: BLOCK_SW, sh: BLOCK_SH };
}

export const BLOCK_SPRITES: Record<BlockColor, SpriteFrame> = {
  gray: blockFrame(32, 288),
  red: blockFrame(32, 176),
  yellow: blockFrame(32, 240),
  cyan: blockFrame(32, 192),
  magenta: blockFrame(32, 224),
  hotpink: blockFrame(32, 256),
  green: blockFrame(32, 208),
};

// Cuatro frames consecutivos en la misma fila de la imagen.
function explosionFrames(sy: number): SpriteFrame[] {
  return [256, 288, 320, 352].map((sx) => blockFrame(sx, sy));
}

export const EXPLOSION_FRAMES: Record<BlockColor, SpriteFrame[]> = {
  red: explosionFrames(176),
  cyan: explosionFrames(192),
  green: explosionFrames(208),
  magenta: explosionFrames(224),
  yellow: explosionFrames(240),
  hotpink: explosionFrames(256),
  gray: explosionFrames(176), // el gris no tiene explosión propia: usa la de 'red'
};

export const EXPLOSION_DURATION = 150; // ms
