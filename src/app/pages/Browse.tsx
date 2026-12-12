import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router";
import { ArrowLeft, Dices } from "lucide-react";
import type { Game } from "../data/games";
import { loadGames } from "../data/catalog";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import { SiteHeader } from "../components/SiteHeader";
import { t } from "../data/translations";
import { productPath } from "../utils/productRoutes.js";

export function Browse() {
  const { genre } = useParams<{ genre: string }>();
  const navigate = useNavigate();
  const decoded = decodeURIComponent(genre ?? "");
  const [allGames, setAllGames] = useState<Game[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isActive = true;
    setIsLoading(true);

    loadGames()
      .then((nextGames) => {
        if (isActive) setAllGames(nextGames);
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, []);

  const games = allGames.filter((g) => g.genres.includes(decoded));

  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <SiteHeader
        contextBar={
          <div className="flex h-12 items-center gap-4 border-t border-white/5 px-4 sm:px-8">
            <button
              onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/"))}
              className="flex items-center gap-2 text-neutral-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="text-sm">Volver</span>
            </button>
            <span className="text-neutral-700">|</span>
            <span className="text-white text-sm">{t(decoded)}</span>
            <span className="text-neutral-400 text-sm">
              {isLoading ? "· Cargando" : `· ${games.length} juego${games.length !== 1 ? "s" : ""}`}
            </span>
          </div>
        }
      />

      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-8">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <Dices className="w-10 h-10 text-neutral-700" />
            <p className="text-neutral-500">Cargando catálogo...</p>
          </div>
        ) : games.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <Dices className="w-10 h-10 text-neutral-700" />
            <p className="text-neutral-500">Aún no hay juegos con la etiqueta <span className="text-fuchsia-400">{t(decoded)}</span>.</p>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,8rem),1fr))] gap-4">
            {games.map((game) => (
              <Link
                key={game.id}
                to={productPath(game.id, game.name)}
                className="group flex min-w-0 flex-col rounded-2xl"
              >
                <div className="catalog-cover mb-2.5 aspect-square">
                  <ImageWithFallback
                    src={game.image}
                    alt={game.name}
                    className="max-h-full max-w-full rounded-md object-contain"
                  />
                </div>
                <p className="line-clamp-2 px-1 text-center text-sm leading-snug font-semibold text-neutral-100 transition-colors group-hover:text-fuchsia-300">
                  {game.name}
                </p>
                {game.altTitle && (
                  <p className="text-neutral-400 text-xs text-center mt-0.5 truncate px-1">{game.altTitle}</p>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
