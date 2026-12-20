'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { loadPlayerName, normalizePlayerName, savePlayerName } from '@/app/lib/player-name';
import { insertScore } from '@/app/lib/scores';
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

// Estados del guardado en Supabase desde el modal de fin de partida.
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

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

export default function SnakePlayer({ title }: { title: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<SnakeEngine | null>(null);
  const [snap, setSnap] = useState<SnakeSnapshot>(INITIAL_SNAPSHOT);
  const [name, setName] = useState('');
  // Fin de partida: lo abre el motor (choque, tablero lleno o end()) con la puntuación real.
  const [over, setOver] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  // Bloqueo síncrono: un doble clic no debe lanzar dos inserts.
  const savingRef = useRef(false);

  // El motor se crea al montar y se destruye al desmontar (navegación, Strict Mode),
  // así no quedan listeners de window ni loops de requestAnimationFrame duplicados.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = createSnakeEngine({
      canvas,
      // El motor solo emite cuando cambia algún campo: no hay un render por frame.
      onChange: setSnap,
      onGameOver: (score) => {
        setFinalScore(score);
        setSaveState('idle');
        // Precarga el último nombre guardado con éxito, si existe.
        setName((prev) => loadPlayerName() ?? prev);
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

  const endGame = (e: MouseEvent<HTMLButtonElement>) => {
    blurTarget(e);
    engineRef.current?.end();
  };

  const save = async () => {
    if (savingRef.current || saveState === 'saved') return;
    savingRef.current = true;
    setSaveState('saving');
    const playerName = normalizePlayerName(name);
    try {
      await insertScore({ gameId: 'snake', playerName, score: finalScore });
      savePlayerName(playerName);
      setName(playerName);
      setSaveState('saved');
    } catch (error) {
      console.error(error);
      setSaveState('error');
    } finally {
      savingRef.current = false;
    }
  };

  const playAgain = (e: MouseEvent<HTMLButtonElement>) => {
    blurTarget(e);
    setOver(false);
    setSaveState('idle');
    engineRef.current?.restart();
  };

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
        <div className="hud-actions">
          <button type="button" className="btn yellow" onClick={togglePause} disabled={!playing}>
            {paused ? 'REANUDAR' : 'PAUSA'}
          </button>
          <button type="button" className="btn magenta" onClick={endGame} disabled={!playing}>
            FIN
          </button>
          <Link href="/juegos/snake" className="btn ghost">
            SALIR
          </Link>
        </div>
      </div>

      <div className="crt">
        <div className="crt-screen">
          <canvas
            ref={canvasRef}
            width={SNAKE_WIDTH}
            height={SNAKE_HEIGHT}
            aria-label="Snake: gira la serpiente con las flechas, con las teclas W, A, S y D o deslizando el dedo"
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
          <span>SPRITES: GOOGLE SNAKE</span>
        </div>
      </div>

      {over && (
        <div className="modal-bd">
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="snake-fin">
            <h2 id="snake-fin">FIN DEL JUEGO</h2>
            {snap.state === 'win' && <div className="av-snake-win">¡LLENASTE EL TABLERO!</div>}
            <div className="final-label">PUNTUACIÓN FINAL</div>
            <div className="final">{finalScore.toLocaleString('es-ES')}</div>
            {saveState !== 'saved' ? (
              <>
                <div className="input-row">
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value.toUpperCase().slice(0, 10))}
                    maxLength={10}
                    placeholder="TU NOMBRE"
                    aria-label="Tu nombre"
                    disabled={saveState === 'saving'}
                    autoFocus
                  />
                  <button
                    type="button"
                    className="btn yellow"
                    onClick={save}
                    disabled={saveState === 'saving'}
                    aria-busy={saveState === 'saving'}
                  >
                    {saveState === 'saving' ? 'GUARDANDO…' : 'GUARDAR PUNTUACIÓN'}
                  </button>
                </div>
                {saveState === 'error' && (
                  <div className="save-error" role="alert">
                    <div className="t pixel">NO SE PUDO GUARDAR</div>
                    <div className="d">Revisa tu conexión y pulsa GUARDAR PUNTUACIÓN otra vez.</div>
                  </div>
                )}
              </>
            ) : (
              <div className="toast-saved" role="status">
                ▸ PUNTUACIÓN GUARDADA_
              </div>
            )}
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
