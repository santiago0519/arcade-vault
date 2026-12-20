// Recortes de la fila pixelada de fruits.png (3790x442 px, fondo transparente).
// Las coordenadas son las del atlas de referencia; los nombres se han corregido según la imagen.

export interface FruitSprite {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const FRUIT_SPRITES: FruitSprite[] = [
  { name: 'apple', x: 34, y: 136, w: 110, h: 160 },
  { name: 'banana', x: 186, y: 136, w: 150, h: 160 },
  { name: 'pineapple', x: 378, y: 136, w: 110, h: 160 },
  { name: 'grape', x: 540, y: 136, w: 130, h: 160 },
  { name: 'pumpkin', x: 712, y: 136, w: 130, h: 160 },
  { name: 'turnip', x: 894, y: 136, w: 110, h: 160 },
  { name: 'eggplant', x: 1066, y: 136, w: 110, h: 160 },
  { name: 'strawberry', x: 1228, y: 136, w: 130, h: 160 },
  { name: 'cherry', x: 1400, y: 136, w: 130, h: 160 },
  { name: 'carrot', x: 1582, y: 136, w: 110, h: 160 },
  { name: 'mushroom', x: 1734, y: 136, w: 150, h: 160 },
  { name: 'broccoli', x: 1906, y: 136, w: 150, h: 160 },
  { name: 'watermelon', x: 2068, y: 136, w: 170, h: 160 },
  { name: 'pepper', x: 2250, y: 136, w: 140, h: 160 },
  { name: 'kiwi', x: 2432, y: 136, w: 130, h: 160 },
  { name: 'lemon', x: 2604, y: 136, w: 130, h: 160 },
  { name: 'orange', x: 2786, y: 136, w: 110, h: 160 },
  { name: 'peach', x: 2948, y: 136, w: 130, h: 160 },
  { name: 'peanut', x: 3110, y: 136, w: 150, h: 160 },
  { name: 'raspberry', x: 3302, y: 136, w: 110, h: 160 },
  { name: 'tomato', x: 3454, y: 136, w: 150, h: 160 },
  { name: 'bowl', x: 3637, y: 136, w: 130, h: 160 },
];
