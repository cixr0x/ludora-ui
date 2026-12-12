import type { ReactNode } from "react";
import { Link } from "react-router";
import type { CatalogSearchResult } from "../data/catalog";
import { EXPANSION_BADGE_CORNER_CLASS } from "../utils/expansionDisplay.js";
import { productPath } from "../utils/productRoutes.js";
import { ExpansionBadge } from "./ExpansionBadge";
import { ImageWithFallback } from "./figma/ImageWithFallback";

export const SEARCH_RESULT_GRID_CLASS = "grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))]";
export const DISCOVERY_RESULT_LIST_CLASS = "grid grid-cols-1 gap-4";

export function SearchResultCard({ game, description, children, variant = "search" }: {
  game: CatalogSearchResult & { canonicalPath?: string };
  description?: string;
  children?: ReactNode;
  variant?: "search" | "discovery";
}) {
  const titleId = `search-result-title-${game.id}`;
  const isDiscovery = variant === "discovery";
  const layoutClass = isDiscovery
    ? "grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3"
    : "flex min-w-0 items-start gap-3";
  const coverClass = isDiscovery
    ? "relative h-24 w-20 shrink-0 overflow-hidden rounded-md sm:h-40 sm:w-36"
    : "relative h-24 w-20 shrink-0 overflow-hidden rounded-md sm:h-28 sm:w-24";
  const secondaryTextSize = isDiscovery ? "text-xs sm:text-sm" : "text-xs";
  return (
    <Link
      to={game.canonicalPath ?? productPath(game.id, game.name)}
      aria-labelledby={titleId}
      className={`group ${layoutClass} rounded-2xl border border-neutral-800 bg-neutral-900 p-3 transition-colors hover:border-fuchsia-400/70 hover:bg-neutral-800/70 sm:p-4`}
    >
      <div className={coverClass}>
        {game.image ? (
          <ImageWithFallback src={game.image} alt={game.name} className="block h-full w-full object-contain drop-shadow-md" />
        ) : (
          <div aria-hidden="true" className={`flex h-full items-center justify-center px-1 text-center ${secondaryTextSize} text-neutral-500`}>
            Imagen no disponible
          </div>
        )}
        {game.isExpansion && <ExpansionBadge className={EXPANSION_BADGE_CORNER_CLASS} />}
      </div>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p id={titleId} className="text-[0.9375rem] leading-snug font-bold text-neutral-100 transition-colors group-hover:text-fuchsia-300">
          {game.name}
        </p>
        {game.altTitle && <p className={`mt-0.5 ${secondaryTextSize} text-neutral-400`}>{game.altTitle}</p>}
        <dl className={`mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 ${secondaryTextSize} text-neutral-400 tabular-nums`}>
          <dt>Jugadores</dt>
          <dd className="text-neutral-200">{game.players}</dd>
          <dt>Duración</dt>
          <dd className="text-neutral-200">{game.playTime}</dd>
          <dt>Complejidad</dt>
          <dd className="text-neutral-200">{game.complexity ? `${game.complexity}/5` : "Sin registrar"}</dd>
          {description && <>
            <dt className="max-sm:col-span-full">Sinopsis</dt>
            <dd className="text-neutral-200 max-sm:col-span-full">{description}</dd>
          </>}
        </dl>
        {!isDiscovery && children}
      </div>
      {isDiscovery && children && <div className="col-span-full [overflow-wrap:anywhere]">{children}</div>}
    </Link>
  );
}
