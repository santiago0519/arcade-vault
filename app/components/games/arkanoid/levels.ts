// Niveles de Arkanoid portados desde references/started-games/04-arkanoid/levels.js.
// Mismos patrones, colores y velocidades que el original.

export type BlockColor = 'red' | 'yellow' | 'cyan' | 'magenta' | 'hotpink' | 'green' | 'gray';

export interface ArkanoidLevel {
  speed: number; // multiplicador de la velocidad base de la pelota
  blocks: { col: number; row: number; color: BlockColor }[];
}

export const BLOCK_COLS = 10;
export const BLOCK_ROWS = 6;

// Recorre la rejilla por filas y conserva las celdas con color.
function buildBlocks(
  colorAt: (col: number, row: number) => BlockColor | null,
): ArkanoidLevel['blocks'] {
  const blocks: ArkanoidLevel['blocks'] = [];
  for (let row = 0; row < BLOCK_ROWS; row++) {
    for (let col = 0; col < BLOCK_COLS; col++) {
      const color = colorAt(col, row);
      if (color) blocks.push({ col, row, color });
    }
  }
  return blocks;
}

const FULL_COLORS: BlockColor[] = ['red', 'yellow', 'cyan', 'magenta', 'hotpink', 'green'];

const PYRAMID_COLORS: BlockColor[] = ['gray', 'cyan', 'hotpink', 'yellow', 'magenta', 'green'];
const PYRAMID_START = [4, 3, 2, 1, 0, 0]; // primera columna de cada fila
const PYRAMID_END = [5, 6, 7, 8, 9, 9]; // última columna de cada fila

const GAP_COLORS: BlockColor[] = ['cyan', 'magenta', 'green', 'yellow', 'hotpink', 'red'];
const GAPS = [
  [2, 5, 8],
  [0, 4, 7, 9],
  [1, 3, 6],
  [2, 5, 8, 9],
  [0, 4, 7],
  [1, 3, 6, 9],
]; // columnas vacías de cada fila

export const LEVELS: ArkanoidLevel[] = [
  // 1 · Parrilla completa
  { speed: 1.0, blocks: buildBlocks((_col, row) => FULL_COLORS[row]) },
  // 2 · Pirámide
  {
    speed: 1.1,
    blocks: buildBlocks((col, row) =>
      col >= PYRAMID_START[row] && col <= PYRAMID_END[row] ? PYRAMID_COLORS[row] : null,
    ),
  },
  // 3 · Tablero de ajedrez
  {
    speed: 1.21,
    blocks: buildBlocks((col, row) => {
      if ((col + row) % 2 !== 0) return null;
      return row < 3 ? 'yellow' : 'magenta';
    }),
  },
  // 4 · Filas con huecos
  {
    speed: 1.33,
    blocks: buildBlocks((col, row) => (GAPS[row].includes(col) ? null : GAP_COLORS[row])),
  },
  // 5 · Marco y cruz
  {
    speed: 1.46,
    blocks: buildBlocks((col, row) => {
      if (col === 0 || col === 9 || row === 0 || row === 5) return 'cyan';
      return col === 4 || row === 2 ? 'hotpink' : null;
    }),
  },
];
