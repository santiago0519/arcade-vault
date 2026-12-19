import { notFound, unstable_rethrow } from 'next/navigation';
import { Suspense } from 'react';
import ArkanoidPlayer from '@/app/components/games/arkanoid/ArkanoidPlayer';
import LoadError from '@/app/components/LoadError';
import PlayerSkeleton from '@/app/components/PlayerSkeleton';
import type { Game } from '@/app/data/games';
import { getGame } from '@/app/lib/games';
// Play-page propia del juego real. El título se lee de Supabase en cada
// petición, así que el reproductor vive dentro de <Suspense>.
export default function ArkanoidJugarPage() {
  return (
    <Suspense fallback={<PlayerSkeleton />}>
      <ArkanoidPlayerContent />
    </Suspense>
  );
}
async function ArkanoidPlayerContent() {
  let game: Game | null;
  try {
    game = await getGame('arkanoid');
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return (
      <div className="load-error-wrap">
        <LoadError
          detail="No se pudo preparar la partida. Recarga para intentarlo de nuevo."
          retryHref="/juegos/arkanoid/jugar"
        />
      </div>
    );
  }
  if (!game) notFound();
  return <ArkanoidPlayer title={game.title} />;
}
