'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ARKANOID_HEIGHT,
  ARKANOID_WIDTH,
  createArkanoidEngine,
  type ArkanoidEngine,
  type ArkanoidSnapshot,
} from './engine';

const INITIAL_SNAPSHOT: ArkanoidSnapshot = {
  score: 0,
  lives: 3,
  level: 1,
  state: 'loading',
  paused: false,
};

export default function ArkanoidPlayer({ title }: { title: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<ArkanoidEngine | null>(null);
  const [snap, setSnap] = useState<ArkanoidSnapshot>(INITIAL_SNAPSHOT);

  // El motor se crea al montar y se destruye al desmontar (navegación, Strict Mode),
  // así no quedan listeners de window ni loops de requestAnimationFrame duplicados.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = createArkanoidEngine({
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
    <div className="av-player av-arkanoid fade-in">
      <div className="crt">
        <div className="crt-screen">
          <canvas
            ref={canvasRef}
            width={ARKANOID_WIDTH}
            height={ARKANOID_HEIGHT}
            aria-label="Arkanoid: mueve la pala con las flechas izquierda y derecha, con el ratón o arrastrando el dedo"
            className="av-arkanoid-canvas"
          />
          {snap.state === 'loading' && (
            <div className="crt-content" role="status">
              CARGANDO…
            </div>
          )}
          {snap.state === 'error' && (
            <div className="crt-content" role="alert">
              <div className="av-arkanoid-error">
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
