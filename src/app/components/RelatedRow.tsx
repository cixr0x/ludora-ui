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
    rowRef.current?.scrollBy({ left: dir === "left" ? -600 : 600, behavior: "smooth" });
  };
  const pickerArrowFocus = selection
    ? " focus-visible:opacity-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-fuchsia-300"
    : "";

  return (
    <div className="relative group/row">
      <button
        type={selection ? "button" : undefined}
        onClick={() => scroll("left")}
        aria-label="Desplazar a la izquierda"
        className={`absolute left-0 top-0 bottom-0 z-10 w-10 flex items-center justify-center bg-gradient-to-r from-neutral-950 to-transparent opacity-0 group-hover/row:opacity-100 transition-opacity${pickerArrowFocus}`}
      >
        <ChevronLeft className="w-6 h-6 text-white drop-shadow-lg" />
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
              <div className="relative rounded-md overflow-hidden mb-1.5" style={{ width: 120, height: 120 }}>
                <ImageWithFallback
                  src={game.image}
                  alt={selection ? "" : game.name}
                  className="w-full h-full object-contain"
                />
                <div className="absolute inset-0 bg-black/0 group-hover/card:bg-black/20 transition-colors duration-300" />
              </div>
              <p className="text-neutral-400 text-xs text-center group-hover/card:text-white transition-colors truncate px-1 leading-snug">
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
            <Link key={game.id} to={productPath(game.id, game.name)} className="flex-none group/card" style={{ width: 120 }}>
              {content}
            </Link>
          );
        })}
      </div>
      <button
        type={selection ? "button" : undefined}
        onClick={() => scroll("right")}
        aria-label="Desplazar a la derecha"
        className={`absolute right-0 top-0 bottom-0 z-10 w-10 flex items-center justify-center bg-gradient-to-l from-neutral-950 to-transparent opacity-0 group-hover/row:opacity-100 transition-opacity${pickerArrowFocus}`}
      >
        <ChevronRight className="w-6 h-6 text-white drop-shadow-lg" />
      </button>
    </div>
  );
}
