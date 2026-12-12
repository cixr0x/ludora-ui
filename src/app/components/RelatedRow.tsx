import { useEffect, useRef, type MutableRefObject, type RefObject } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router";
import type { Game } from "../data/games";
import { productPath } from "../utils/productRoutes.js";
import { ImageWithFallback } from "./figma/ImageWithFallback";

export interface RelatedRowPosition {
  left: number;
  focusIndex: number | null;
}

interface RelatedRowProps {
  games: Game[];
  selection?: {
    chosenIds: number[];
    onChoose: (game: Game) => void;
    position: MutableRefObject<RelatedRowPosition>;
    fallbackFocus: RefObject<HTMLElement>;
  };
}

export function RelatedRow({ games, selection }: RelatedRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const position = selection?.position;
  const fallbackFocus = selection?.fallbackFocus;
  useEffect(() => {
    const row = rowRef.current;
    if (!position || !row) return;
    const { left, focusIndex } = position.current;
    row.scrollLeft = left;
    if (focusIndex === null) return;
    position.current.focusIndex = null;
    const cards = Array.from(row.querySelectorAll<HTMLButtonElement>("button"));
    const next = cards.slice(focusIndex + 1).find(card => !card.disabled)
      ?? cards.slice(0, focusIndex).reverse().find(card => !card.disabled);
    (next ?? fallbackFocus?.current)?.focus();
  }, [position, fallbackFocus]);

  const scroll = (dir: "left" | "right") => {
    const row = rowRef.current;
    if (!row) return;
    const distance = Math.min(row.clientWidth, 600);
    row.scrollBy({
      left: dir === "left" ? -distance : distance,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };
  const arrowClass = "shelf-arrow pointer-events-none absolute top-[42px] z-10 opacity-0 transition-opacity group-hover/row:pointer-events-auto group-hover/row:opacity-100 focus-visible:opacity-100";

  return (
    <div className="relative group/row">
      <button
        type={selection ? "button" : undefined}
        onClick={() => scroll("left")}
        aria-label="Desplazar a la izquierda"
        className={`${arrowClass} left-1`}
      >
        <ChevronLeft className="size-5" />
      </button>
      <div
        ref={rowRef}
        className="flex gap-3 overflow-x-auto"
        style={{ scrollbarWidth: "none" }}
        onScroll={position ? event => { position.current.left = event.currentTarget.scrollLeft; } : undefined}
      >
        {games.map((game, index) => {
          const content = (
            <>
              <div className="catalog-cover mb-2 size-[120px]">
                <ImageWithFallback
                  src={game.image}
                  alt={selection ? "" : game.name}
                  className="max-h-full max-w-full rounded-md object-contain"
                />
              </div>
              <p className="truncate px-1 text-center text-xs leading-snug font-semibold text-neutral-200 transition-colors group-hover/card:text-fuchsia-300">
                {game.name}
              </p>
            </>
          );

          if (selection) {
            const chosen = selection.chosenIds.includes(game.id);
            return (
              <button
                key={game.id}
                type="button"
                disabled={chosen}
                aria-label={`${chosen ? "Ya elegiste" : "Elegir"} ${game.name}`}
                onClick={event => {
                  if (rowRef.current) selection.position.current.left = rowRef.current.scrollLeft;
                  selection.position.current.focusIndex = event.currentTarget.matches(":focus-visible") ? index : null;
                  selection.onChoose(game);
                }}
                className="flex-none group/card disabled:opacity-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-fuchsia-300"
                style={{ width: 120 }}
              >
                {content}
              </button>
            );
          }

          return (
            <Link key={game.id} to={productPath(game.id, game.name)} className="group/card flex-none rounded-2xl focus-visible:-outline-offset-2" style={{ width: 120 }}>
              {content}
            </Link>
          );
        })}
      </div>
      <button
        type={selection ? "button" : undefined}
        onClick={() => scroll("right")}
        aria-label="Desplazar a la derecha"
        className={`${arrowClass} right-1`}
      >
        <ChevronRight className="size-5" />
      </button>
    </div>
  );
}
