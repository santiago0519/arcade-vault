'use client';

import { useEffect, useRef, useState } from 'react';
import { normalizePlayerName } from '@/app/lib/player-name';
import {
  createTetrisEngine,
  TETRIS_HEIGHT,
  TETRIS_WIDTH,
  type TetrisEngine,
  type TetrisSnapshot,
} from './engine';

const INITIAL_SNAPSHOT: TetrisSnapshot = {
  score: 0,
  lines: 0,
  level: 1,
  state: 'playing',
  paused: false,
};

export default function TetrisPlayer({ title }: { title: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<TetrisEngine | null>(null);
  const [snap, setSnap] = useState<TetrisSnapshot>(INITIAL_SNAPSHOT);
  const [name] = useState('');

  // El motor se crea al montar y se destruye al desmontar (navegación, Strict Mode),
  // así no quedan listeners de window ni loops de requestAnimationFrame duplicados.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = createTetrisEngine({
      canvas,
      // El motor solo emite cuando cambia algún campo: no hay un render por frame.
      onChange: setSnap,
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
      <div className="player-hud">
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          <div className="hud-stat">
            <div className="l">Jugador</div>
            <div className="v" style={{ color: 'var(--ink)' }}>
              {normalizePlayerName(name)}
            </div>
          </div>
          <div className="hud-stat">
            <div className="l">Puntuación</div>
            <div className="v">{snap.score.toLocaleString('es-ES')}</div>
          </div>
          <div className="hud-stat lines">
            <div className="l">Líneas</div>
            <div className="v">{snap.lines}</div>
          </div>
          <div className="hud-stat level">
            <div className="l">Nivel</div>
            <div className="v">{String(snap.level).padStart(2, '0')}</div>
          </div>
        </div>
      </div>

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
