'use client';

import { useEffect, useRef, useState } from 'react';
import { normalizePlayerName } from '@/app/lib/player-name';
import {
  SNAKE_HEIGHT,
  SNAKE_WIDTH,
  createSnakeEngine,
  type SnakeEngine,
  type SnakeSnapshot,
} from './engine';

const INITIAL_SNAPSHOT: SnakeSnapshot = {
  score: 0,
  level: 1,
  fruits: 0,
  state: 'loading',
  paused: false,
};

export default function SnakePlayer({ title }: { title: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<SnakeEngine | null>(null);
  const [snap, setSnap] = useState<SnakeSnapshot>(INITIAL_SNAPSHOT);
  const [name] = useState('');

  // El motor se crea al montar y se destruye al desmontar (navegación, Strict Mode),
  // así no quedan listeners de window ni loops de requestAnimationFrame duplicados.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = createSnakeEngine({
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
    <div className="av-player av-snake fade-in">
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
          <div className="hud-stat level">
            <div className="l">Nivel</div>
            <div className="v">{String(snap.level).padStart(2, '0')}</div>
          </div>
          <div className="hud-stat fruits">
            <div className="l">Frutas</div>
            <div className="v">{snap.fruits}</div>
          </div>
        </div>
      </div>

      <div className="crt">
        <div className="crt-screen">
          <canvas
            ref={canvasRef}
            width={SNAKE_WIDTH}
            height={SNAKE_HEIGHT}
            aria-label="Snake: gira la serpiente con las flechas o con las teclas W, A, S y D"
            className="av-snake-canvas"
          />
          {snap.state === 'loading' && (
            <div className="crt-content" role="status">
              CARGANDO…
            </div>
          )}
          {snap.state === 'error' && (
            <div className="crt-content" role="alert">
              <div className="av-snake-error">
                <div className="t">NO SE PUDO CARGAR EL JUEGO</div>
                <div className="d">Revisa tu conexión y recarga la página.</div>
              </div>
            </div>
          )}
        </div>
        <div className="crt-bottom">
          <span className="led">SEÑAL OK</span>
          <span>{title} · CRT-83 · 60 HZ</span>
        </div>
      </div>
    </div>
  );
}
