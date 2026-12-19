'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { normalizePlayerName } from '@/app/lib/player-name';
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

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

// Quita el foco del botón tras el clic para que Espacio no lo vuelva a pulsar durante la partida.
function blurTarget(e: MouseEvent<HTMLElement>) {
  e.currentTarget.blur();
}

export default function ArkanoidPlayer({ title }: { title: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<ArkanoidEngine | null>(null);
  const [snap, setSnap] = useState<ArkanoidSnapshot>(INITIAL_SNAPSHOT);
  const [name] = useState('');
  const [muted, setMuted] = useState(false);
  // Fin de partida: lo abre el motor (sin vidas, nivel 5 completado o end()) con la puntuación real.
  const [over, setOver] = useState(false);
  const [finalScore, setFinalScore] = useState(0);

  // El motor se crea al montar y se destruye al desmontar (navegación, Strict Mode),
  // así no quedan listeners de window ni loops de requestAnimationFrame duplicados.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = createArkanoidEngine({
      canvas,
      // El motor solo emite cuando cambia algún campo: no hay un render por frame.
      onChange: setSnap,
      onGameOver: (score) => {
        setFinalScore(score);
        setOver(true);
      },
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const playing = snap.state === 'playing';
  const paused = snap.paused;

  // P y Escape alternan la pausa (no con el foco en un campo ni fuera de la partida).
  useEffect(() => {
    if (!playing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || isEditableTarget(e.target)) return;
      if (e.code !== 'KeyP' && e.key !== 'Escape') return;
      e.preventDefault();
      engineRef.current?.togglePause();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playing]);

  const togglePause = (e: MouseEvent<HTMLButtonElement>) => {
    blurTarget(e);
    engineRef.current?.togglePause();
  };

  const toggleSound = (e: MouseEvent<HTMLButtonElement>) => {
    blurTarget(e);
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  };

  const endGame = (e: MouseEvent<HTMLButtonElement>) => {
    blurTarget(e);
    engineRef.current?.end();
  };

  const playAgain = (e: MouseEvent<HTMLButtonElement>) => {
    blurTarget(e);
    setOver(false);
    engineRef.current?.restart();
  };

  return (
    <div className="av-player av-arkanoid fade-in">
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
          <div className="hud-stat lives">
            <div className="l">Vidas</div>
            <div className="v">{'♥ '.repeat(Math.max(0, snap.lives)).trim() || '—'}</div>
          </div>
          <div className="hud-stat level">
            <div className="l">Nivel</div>
            <div className="v">{String(snap.level).padStart(2, '0')}</div>
          </div>
        </div>
        <div className="hud-actions">
          <button type="button" className="btn yellow" onClick={togglePause} disabled={!playing}>
            {paused ? 'REANUDAR' : 'PAUSA'}
          </button>
          <button type="button" className="btn" onClick={toggleSound}>
            {muted ? 'SONIDO: NO' : 'SONIDO: SÍ'}
          </button>
          <button type="button" className="btn magenta" onClick={endGame} disabled={!playing}>
            FIN
          </button>
          <Link href="/juegos/arkanoid" className="btn ghost">
            SALIR
          </Link>
        </div>
      </div>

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
          {paused && (
            <div className="crt-content" style={{ background: 'rgba(0,0,0,0.6)', zIndex: 5 }}>
              <div>
                <div className="pixel neon-yellow" style={{ fontSize: 22 }}>
                  EN PAUSA
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: 11,
                    color: 'var(--ink-dim)',
                    marginTop: 10,
                    letterSpacing: '0.16em',
                  }}
                >
                  PULSA REANUDAR, P O ESC PARA CONTINUAR
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="crt-bottom">
          <span className="led">SEÑAL OK</span>
          <span>{title} · CRT-83 · 60 HZ</span>
        </div>
      </div>

      {over && (
        <div className="modal-bd">
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="arkanoid-fin">
            <h2 id="arkanoid-fin">FIN DEL JUEGO</h2>
            {snap.state === 'win' && <div className="av-arkanoid-win">¡COMPLETASTE EL JUEGO!</div>}
            <div className="final-label">PUNTUACIÓN FINAL</div>
            <div className="final">{finalScore.toLocaleString('es-ES')}</div>
            <div className="actions">
              <button type="button" className="btn" onClick={playAgain}>
                JUGAR DE NUEVO
              </button>
              <Link href="/juegos" className="btn magenta">
                VOLVER AL VAULT
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
