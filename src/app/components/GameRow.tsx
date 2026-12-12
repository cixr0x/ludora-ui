import { memo, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import { Link } from "react-router";
import type { Game } from "../data/games";
import { getRowScrollState } from "../utils/imageBatch.js";
import { productPath } from "../utils/productRoutes.js";
import { coverWidth, emptyShelfWindow, updateShelfWindow } from "../utils/shelfWindow.js";
import { useIsMobile } from "./ui/use-mobile";

export type { Game };

interface GameRowProps {
  title: string;
  games: Game[];
}

const DESKTOP_COVER_HEIGHT = 164;
const MOBILE_COVER_HEIGHT = 126;
const HORIZONTAL_PRELOAD_PX = 720;
const VERTICAL_PRELOAD_PX = 520;

interface CoverCardProps {
  game: Game;
  height: number;
  expanded: boolean;
  mounted: boolean;
  onSettled: (id: string) => void;
}

const CoverCard = memo(function CoverCard({ game, height, expanded, mounted, onSettled }: CoverCardProps) {
  const [size, setSize] = useState<{ width: number; height: number } | null | undefined>(game.image ? undefined : null);
  const id = String(game.id);
  const width = size ? coverWidth(height, size.width, size.height) : height;
  const showTitleOnHover = size && !expanded;

  useEffect(() => {
    if (mounted && !game.image) onSettled(id);
  }, [mounted, game.image, id, onSettled]);

  return (
    <Link
      data-game-id={id}
      to={productPath(game.id, game.name)}
      aria-label={game.name}
      title={game.name}
      className="group/card block min-w-0 shrink-0 rounded-[4px] focus-visible:outline-offset-2 motion-safe:transition-transform motion-safe:hover:-translate-y-1 motion-safe:focus-visible:-translate-y-1"
      style={expanded ? undefined : { width }}
    >
      <div className="relative flex items-center justify-center" style={{ height }}>
        {mounted && size !== null && (
          <img
            src={game.image}
            alt={game.name}
            className="block h-full w-auto max-w-full rounded-[4px] object-contain"
            decoding="async"
            loading={expanded || typeof IntersectionObserver === "undefined" ? "lazy" : "eager"}
            onLoad={({ currentTarget: image }) => {
              const dimensions = { width: image.naturalWidth, height: image.naturalHeight };
              const finish = () => {
                setSize(dimensions);
                onSettled(id);
              };
              if (typeof image.decode === "function") image.decode().then(finish, finish);
              else finish();
            }}
            onError={() => {
              setSize(null);
              onSettled(id);
            }}
          />
        )}
        {mounted && size === undefined && (
          <div
            className="game-cover-placeholder absolute inset-0 rounded-[4px] motion-safe:animate-pulse"
            aria-hidden="true"
            data-row-image-placeholder="true"
          />
        )}
        {size === null && (
          <ImageOff className="size-6 text-neutral-400" role="img" aria-label="No se pudo cargar la imagen" />
        )}
        {showTitleOnHover && (
          <span aria-hidden="true" className="shelf-preview pointer-events-none absolute inset-0 flex items-end overflow-hidden rounded-[4px] bg-linear-to-t from-black via-black/60 to-transparent p-2 text-sm font-bold wrap-anywhere text-white">
            <span className="line-clamp-4">{game.name}</span>
          </span>
        )}
      </div>
      <p className="relative mt-1.5 text-[0.8125rem] leading-tight font-semibold text-white md:text-sm">
        <span className={`block ${expanded ? "text-center wrap-anywhere group-hover/card:text-fuchsia-300" : "truncate"} ${showTitleOnHover ? "shelf-caption" : ""}`}>
          {game.name}
        </span>
        {showTitleOnHover && (
          <span aria-hidden="true" className="shelf-preview absolute inset-0 flex items-center gap-1 overflow-hidden whitespace-nowrap text-fuchsia-300">
            Ver juego <ChevronRight className="size-3.5" />
          </span>
        )}
      </p>
      {game.altTitle && <p className={`mt-0.5 text-xs text-neutral-400 ${expanded ? "text-center wrap-anywhere" : "truncate"}`}>{game.altTitle}</p>}
    </Link>
  );
});

export function GameRow({ title, games }: GameRowProps) {
  // Reset observations and measurements only when the actual artwork changes.
  const signature = games.map(game => `${game.id}:${game.image}`).join("\n");
  return <Shelf key={signature} title={title} games={games} />;
}

function Shelf({ title, games }: GameRowProps) {
  const id = useId();
  const height = useIsMobile() ? MOBILE_COVER_HEIGHT : DESKTOP_COVER_HEIGHT;
  const railRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const savedScroll = useRef(0);
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState(false);
  const [windowState, setWindowState] = useState(emptyShelfWindow);
  const [settled, setSettled] = useState<Set<string>>(() => new Set());
  const [{ canScrollLeft, canScrollRight }, setScrollState] = useState({ canScrollLeft: false, canScrollRight: false });

  useEffect(() => {
    const rail = railRef.current;
    if (!rail || typeof IntersectionObserver === "undefined") {
      setActive(true);
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setActive(true);
        observer.disconnect();
      }
    }, { rootMargin: `${VERTICAL_PRELOAD_PX}px 0px` });
    observer.observe(rail);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!active || !list) return;
    if (typeof IntersectionObserver === "undefined") {
      const ids = new Set(games.map(game => String(game.id)));
      setWindowState({ visible: ids, buffered: ids, mounted: ids });
      return;
    }

    // The browser measures the actual link bounds as images decode. In the
    // wrapped layout, preload down the page instead of along the scroll rail.
    const observe = (area: "visible" | "buffered", rootMargin: string) => {
      const observer = new IntersectionObserver(entries => {
        setWindowState(previous => updateShelfWindow(previous, area, entries));
      }, { root: expanded ? null : railRef.current, rootMargin });
      for (const child of list.children) observer.observe(child);
      return observer;
    };
    const viewport = observe("visible", "0px");
    const preload = observe("buffered", expanded ? `${VERTICAL_PRELOAD_PX}px 0px` : `0px ${HORIZONTAL_PRELOAD_PX}px`);
    return () => {
      viewport.disconnect();
      preload.disconnect();
    };
  }, [active, expanded, games]);

  const markSettled = useCallback((imageId: string) => {
    setSettled(previous => previous.has(imageId) ? previous : new Set(previous).add(imageId));
  }, []);

  useLayoutEffect(() => {
    const rail = railRef.current;
    const list = listRef.current;
    if (!active || expanded || !rail || !list) return;
    rail.scrollTo({ left: savedScroll.current, behavior: "instant" });
    const update = () => {
      const next = getRowScrollState(rail);
      setScrollState(previous => previous.canScrollLeft === next.canScrollLeft && previous.canScrollRight === next.canScrollRight
        ? previous : next);
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(rail);
    observer?.observe(list);
    rail.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer?.disconnect();
      rail.removeEventListener("scroll", update);
    };
  }, [active, expanded]);

  const toggleExpanded = () => {
    if (!expanded) savedScroll.current = railRef.current?.scrollLeft ?? 0;
    setExpanded(open => !open);
  };

  const scroll = (direction: number) => {
    const rail = railRef.current;
    if (!rail) return;
    rail.scrollBy({ left: direction * Math.min(HORIZONTAL_PRELOAD_PX, rail.clientWidth * 0.85) });
  };

  const { visible, buffered, mounted } = windowState;
  const ready = active && mounted.size > 0;
  const pendingCount = [...visible].filter(imageId => !settled.has(imageId)).length;

  return (
    <section aria-labelledby={id} className="mb-2 md:mb-4">
      <div className="flex min-h-9 items-center gap-3 px-3 md:gap-4 md:px-14">
        <h2 id={id} className="text-lg leading-tight font-bold text-white md:text-[1.375rem]">{title}</h2>
        {games.length > 1 && (
          <button
            type="button"
            aria-controls={`${id}-games`}
            aria-expanded={expanded}
            onClick={toggleExpanded}
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-sm text-xs font-semibold text-fuchsia-300 hover:text-white sm:text-sm"
          >
            {expanded ? "Ver menos" : "Ver todos"}
            <ChevronDown aria-hidden="true" className={`size-3.5 ${expanded ? "rotate-180" : ""}`} />
          </button>
        )}
        {!expanded && (canScrollLeft || canScrollRight) && (
          <div role="group" aria-label={title} className="ml-auto hidden gap-2 md:flex">
            <button type="button" onClick={() => scroll(-1)} disabled={!canScrollLeft}
              aria-label="Desplazar a la izquierda" className="shelf-arrow">
              <ChevronLeft className="size-5" />
            </button>
            <button type="button" onClick={() => scroll(1)} disabled={!canScrollRight}
              aria-label="Desplazar a la derecha" className="shelf-arrow">
              <ChevronRight className="size-5" />
            </button>
          </div>
        )}
      </div>
      <div
        id={`${id}-games`}
        ref={railRef}
        className={`px-3 pt-2 pb-1 md:px-14 ${expanded ? "" : "overflow-x-auto motion-safe:scroll-smooth"} ${!expanded && canScrollRight ? "shelf-fade" : ""}`}
        style={{ scrollbarWidth: "none" }}
      >
        <div className={expanded ? "" : "w-max min-w-full"} style={{ minHeight: height + 42 }}>
          <div
            ref={listRef}
            className={`game-row-content gap-x-[10px] md:gap-x-[12px] ${expanded
              ? "grid grid-cols-[repeat(auto-fill,minmax(min(100%,126px),1fr))] gap-y-5 md:grid-cols-[repeat(auto-fill,minmax(min(100%,164px),1fr))]"
              : "flex"} ${ready ? "game-row-content--visible" : ""}`}
            data-row-image-status={ready ? "visible" : "hidden"}
            data-row-mounted-count={mounted.size}
            data-row-buffered-count={buffered.size}
            data-row-visible-count={visible.size}
            data-row-pending-visible-count={pendingCount}
            data-row-dom-settled-count={settled.size}
          >
            {active && games.map(game => (
              <CoverCard key={game.id} game={game} height={height} expanded={expanded}
                mounted={mounted.has(String(game.id))} onSettled={markSettled} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
