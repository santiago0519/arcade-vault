'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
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

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

// Quita el foco del botón tras el clic para que Espacio suelte la pieza y no lo vuelva a pulsar.
function blurTarget(e: MouseEvent<HTMLElement>) {
  e.currentTarget.blur();
}

export default function TetrisPlayer({ title }: { title: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<TetrisEngine | null>(null);
  const [snap, setSnap] = useState<TetrisSnapshot>(INITIAL_SNAPSHOT);
  const [name] = useState('');
  // Fin de partida: lo abre el motor (la pieza nueva no cabe o end()) con la puntuación real.
  const [over, setOver] = useState(false);
  const [finalScore, setFinalScore] = useState(0);

  // El motor se crea al montar y se destruye al desmontar (navegación, Strict Mode),
  // así no quedan listeners de window ni loops de requestAnimationFrame duplicados.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = createTetrisEngine({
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

  // P y Escape alternan la pausa (no con el foco en un campo ni con la partida terminada).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || isEditableTarget(e.target)) return;
      if (e.code !== 'KeyP' && e.key !== 'Escape') return;
      const engine = engineRef.current;
      if (!engine || snap.state === 'gameover') return;
      e.preventDefault();
      engine.togglePause();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snap.state]);

  const paused = snap.paused;

  const togglePause = (e: MouseEvent<HTMLButtonElement>) => {
    blurTarget(e);
    engineRef.current?.togglePause();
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
        <div className="hud-actions">
          <button
            type="button"
            className="btn yellow"
            onClick={togglePause}
            disabled={snap.state === 'gameover'}
          >
            {paused ? 'REANUDAR' : 'PAUSA'}
          </button>
          <button
            type="button"
            className="btn magenta"
            onClick={endGame}
            disabled={snap.state === 'gameover'}
          >
            FIN
          </button>
          <Link href="/juegos/tetris" className="btn ghost">
            SALIR
          </Link>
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
          <span>BLOQUES · 800×600</span>
        </div>
      </div>

      {over && (
        <div className="modal-bd">
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="tetris-fin">
            <h2 id="tetris-fin">FIN DEL JUEGO</h2>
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
