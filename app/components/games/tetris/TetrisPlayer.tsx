'use client';

import { useEffect, useRef } from 'react';
import { createTetrisEngine, TETRIS_HEIGHT, TETRIS_WIDTH, type TetrisEngine } from './engine';

export default function TetrisPlayer({ title }: { title: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<TetrisEngine | null>(null);

  // El motor se crea al montar y se destruye al desmontar (navegación, Strict Mode),
  // así no quedan listeners de window ni loops de requestAnimationFrame duplicados.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = createTetrisEngine({
      canvas,
      onChange: () => {},
      onGameOver: () => {},
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  return (
    <div className="av-player av-tetris fade-in">
      <div className="crt">
        <div className="crt-screen">
          <canvas
            ref={canvasRef}
            width={TETRIS_WIDTH}
            height={TETRIS_HEIGHT}
            aria-label="Tetris: flechas izquierda y derecha para mover, arriba o X para rotar, abajo para bajar y Espacio para dejar caer"
            className="av-tetris-canvas"
          />
        </div>
        <div className="crt-bottom">
          <span className="led">SEÑAL OK</span>
          <span>{title} · CRT-83 · 60 HZ</span>
          <span>BLOQUES · 800×600</span>
        </div>
      </div>
    </div>
  );
}
