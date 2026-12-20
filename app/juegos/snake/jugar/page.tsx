import { notFound, unstable_rethrow } from 'next/navigation';
import { Suspense } from 'react';
import SnakePlayer from '@/app/components/games/snake/SnakePlayer';
import LoadError from '@/app/components/LoadError';
import PlayerSkeleton from '@/app/components/PlayerSkeleton';
import type { Game } from '@/app/data/games';
import { getGame } from '@/app/lib/games';
// Play-page propia del juego real. El título se lee de Supabase en cada
// petición, así que el reproductor vive dentro de <Suspense>.
export default function SnakeJugarPage() {
  return (
    <Suspense fallback={<PlayerSkeleton />}>
      <SnakePlayerContent />
    </Suspense>
  );
}
async function SnakePlayerContent() {
  let game: Game | null;
  try {
    game = await getGame('snake');
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return (
      <div className="load-error-wrap">
        <LoadError
          detail="No se pudo preparar la partida. Recarga para intentarlo de nuevo."
          retryHref="/juegos/snake/jugar"
        />
      </div>
    );
  }
  if (!game) notFound();
  return <SnakePlayer title={game.title} />;
}
