import type { ReactNode } from "react";
import { Link } from "react-router";
import type { CatalogSearchResult } from "../data/catalog";
import { EXPANSION_BADGE_CORNER_CLASS } from "../utils/expansionDisplay.js";
import { productPath } from "../utils/productRoutes.js";
import { ExpansionBadge } from "./ExpansionBadge";
import { ImageWithFallback } from "./figma/ImageWithFallback";

export const SEARCH_RESULT_GRID_CLASS = "grid gap-x-6 gap-y-4 grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))]";
export const COVER_GRID_CLASS = "grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] sm:gap-x-5";
export const DISCOVERY_RESULT_LIST_CLASS = "grid grid-cols-1 gap-4";

export function SearchResultCard({ game, description, children, variant = "search" }: {
  game: CatalogSearchResult & { canonicalPath?: string };
  description?: string;
  children?: ReactNode;
  variant?: "search" | "discovery" | "cover";
}) {
  const titleId = `search-result-title-${game.id}`;
  const isDiscovery = variant === "discovery";
  const isCover = variant === "cover";
  const layoutClass = isDiscovery
    ? "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4"
    : isCover ? "flex flex-col gap-2" : "flex items-start gap-4";
  const coverClass = isDiscovery
    ? "relative h-24 w-20 shrink-0 overflow-hidden rounded-md sm:h-40 sm:w-36"
    : isCover ? "catalog-cover relative aspect-square w-full shrink-0" : "relative h-28 w-24 shrink-0 sm:h-32 sm:w-28";
  const frameClass = isCover ? "rounded-md text-center" : "border-b border-white/10 pb-4";
  const secondaryTextSize = isDiscovery ? "text-xs sm:text-sm" : "text-xs";
  return (
    <Link
      to={game.canonicalPath ?? productPath(game.id, game.name)}
      aria-labelledby={titleId}
      className={`group min-w-0 ${layoutClass} ${frameClass} transition-colors hover:border-fuchsia-400/70`}
    >
      <div className={coverClass}>
        {game.image ? (
          <ImageWithFallback src={game.image} alt={game.name} className="absolute inset-0 block h-full w-full rounded-md object-contain" />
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
        <dl className={`mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 ${secondaryTextSize} text-neutral-400 tabular-nums ${isCover ? "sr-only" : ""}`}>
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
