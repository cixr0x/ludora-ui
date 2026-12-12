import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { Link } from "react-router";
import { productPath } from "../utils/productRoutes.js";
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import type { Game } from "../data/games";
import {
  getBufferedRowImageIds,
  getPendingVisibleImageIds,
  getRowScrollState,
  getUnloadedBufferedImageIds,
  getVisibleRowImageIds,
} from "../utils/imageBatch.js";
import { containedImageSize } from "../utils/imageSizing.js";
import { useIsMobile } from "./ui/use-mobile";

export type { Game };

interface GameRowProps {
  title: string;
  games: Game[];
}

const DESKTOP_CARD_SIZE = 168;
const DESKTOP_CARD_GAP = 16;
const MOBILE_CARD_SIZE = 132;
const MOBILE_CARD_GAP = 10;
// Reserve two title lines and an optional alternate title before covers load.
const ROW_BODY_EXTRA_HEIGHT = 68;
const HORIZONTAL_PRELOAD_PX = 720;
const ROW_VERTICAL_PRELOAD_PX = 520;
const ROW_PRELOAD_ROOT_MARGIN = `0px 0px ${ROW_VERTICAL_PRELOAD_PX}px 0px`;

interface RowItem {
  game: Game;
  id: string;
  left: number;
  right: number;
  src: string;
}

interface RowCoverImageProps {
  cardSize: number;
  game: Game;
  imageId: string;
  onSettled: (id: string) => void;
}

interface ContainedImageSize {
  width: number;
  height: number;
}

function areIdListsEqual(left: string[], right: string[]) {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

function RowCoverImage({ cardSize, game, imageId, onSettled }: RowCoverImageProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const [didError, setDidError] = useState(false);
  const [imageSize, setImageSize] = useState<ContainedImageSize | undefined>();

  const markSettled = useCallback(() => {
    onSettled(imageId);
  }, [imageId, onSettled]);

  const settleAfterDecode = useCallback(() => {
    const image = imageRef.current;

    if (!image || typeof image.decode !== "function") {
      markSettled();
      return;
    }

    image.decode().then(markSettled, markSettled);
  }, [markSettled]);

  const updateImageSize = useCallback(() => {
    const image = imageRef.current;
    if (!image) return;

    const nextSize = containedImageSize(image.naturalWidth, image.naturalHeight, cardSize);
    setImageSize((previous) =>
      previous?.width === nextSize?.width && previous?.height === nextSize?.height ? previous : nextSize,
    );
  }, [cardSize]);

  const handleLoad = useCallback(() => {
    updateImageSize();
    settleAfterDecode();
  }, [settleAfterDecode, updateImageSize]);

  const handleError = useCallback(() => {
    setDidError(true);
    markSettled();
  }, [markSettled]);

  useEffect(() => {
    setDidError(false);
    setImageSize(undefined);
  }, [game.image]);

  useEffect(() => {
    const image = imageRef.current;
    if (!image || !image.complete || didError) return;

    if (image.naturalWidth === 0) {
      setDidError(true);
      markSettled();
      return;
    }

    settleAfterDecode();
    updateImageSize();
  }, [didError, game.image, markSettled, settleAfterDecode, updateImageSize]);

  if (didError) {
    return (
      <div
        className="grid size-full place-items-center text-neutral-500"
        role="img"
        aria-label="No se pudo cargar la imagen"
        data-original-url={game.image}
        data-row-cover-settled="error"
      >
        <ImageOff aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      ref={imageRef}
      src={game.image}
      alt={game.name}
      className="block h-full w-auto max-w-full max-h-full rounded-[4px] object-contain"
      style={imageSize}
      decoding="async"
      loading="eager"
      onLoad={handleLoad}
      onError={handleError}
      data-row-cover-settled="pending"
    />
  );
}

function RowCoverPlaceholder({
  cardSize,
  game,
  overlay = false,
}: {
  cardSize: number;
  game: Game;
  overlay?: boolean;
}) {
  return (
    <div
      className={`game-cover-placeholder rounded-2xl motion-safe:animate-pulse ${overlay ? "absolute inset-0" : "mb-2.5"}`}
      style={overlay ? undefined : { width: cardSize, height: cardSize }}
      data-original-url={game.image}
      data-row-image-placeholder="true"
    />
  );
}

function RowCaption({ game }: { game: Game }) {
  return (
    <div className="px-1 text-center">
      <p className="line-clamp-2 text-sm leading-snug font-semibold wrap-anywhere text-neutral-100 transition-colors group-hover/card:text-fuchsia-300">
        {game.name}
      </p>
      {game.altTitle && <p className="mt-0.5 truncate text-xs text-neutral-400">{game.altTitle}</p>}
    </div>
  );
}

function RowPendingImageCard({ cardSize, game }: { cardSize: number; game: Game }) {
  return (
    <div
      className="flex-none"
      style={{ width: cardSize }}
      aria-label={game.name}
      data-row-image-placeholder-card="true"
    >
      <RowCoverPlaceholder cardSize={cardSize} game={game} />
      <RowCaption game={game} />
    </div>
  );
}

function RowCardSpacer({ cardSize, game }: { cardSize: number; game: Game }) {
  return (
    <div
      className="flex-none"
      style={{ width: cardSize }}
      aria-label={game.name}
      data-row-image-spacer="true"
    />
  );
}

function RowLoadedImageCard({
  cardSize,
  game,
  imageId,
  onSettled,
  showPlaceholder,
}: {
  cardSize: number;
  game: Game;
  imageId: string;
  onSettled: (id: string) => void;
  showPlaceholder: boolean;
}) {
  return (
    <Link
      to={productPath(game.id, game.name)}
      aria-label={game.name}
      title={game.name}
      className="group/card flex-none rounded-2xl focus-visible:-outline-offset-2"
      style={{ width: cardSize }}
    >
      <div
        className="cover-well mb-2.5"
        style={{ width: cardSize, height: cardSize }}
      >
        <RowCoverImage cardSize={cardSize - 24} game={game} imageId={imageId} onSettled={onSettled} />
        {showPlaceholder && <RowCoverPlaceholder cardSize={cardSize} game={game} overlay />}
      </div>
      <RowCaption game={game} />
    </Link>
  );
}

function addIds(previous: Set<string>, ids: string[]) {
  let hasChanges = false;
  const next = new Set(previous);

  for (const id of ids) {
    if (next.has(id)) continue;
    next.add(id);
    hasChanges = true;
  }

  return hasChanges ? next : previous;
}

function setBooleanState(setState: Dispatch<SetStateAction<boolean>>, value: boolean) {
  setState((previous) => (previous === value ? previous : value));
}

export function GameRow({ title, games }: GameRowProps) {
  const isMobile = useIsMobile();
  const cardSize = isMobile ? MOBILE_CARD_SIZE : DESKTOP_CARD_SIZE;
  const cardGap = isMobile ? MOBILE_CARD_GAP : DESKTOP_CARD_GAP;
  const rowBodyMinHeight = cardSize + ROW_BODY_EXTRA_HEIGHT;
  const rowContainerRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const mountedImageIdsRef = useRef<Set<string>>(new Set());
  const settledImageIdsRef = useRef<Set<string>>(new Set());
  const bufferedImageIdsRef = useRef<string[]>([]);
  const visibleImageIdsRef = useRef<string[]>([]);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [shouldLoadRow, setShouldLoadRow] = useState(false);
  const [isRowReady, setIsRowReady] = useState(false);
  const [isRowVisible, setIsRowVisible] = useState(false);
  const [mountedImageIds, setMountedImageIds] = useState<Set<string>>(() => new Set());
  const [settledImageIds, setSettledImageIds] = useState<Set<string>>(() => new Set());
  const [bufferedImageIds, setBufferedImageIds] = useState<string[]>([]);
  const [visibleImageIds, setVisibleImageIds] = useState<string[]>([]);
  const rowItems = useMemo(
    () =>
      games.map((game, index) => {
        const left = index * (cardSize + cardGap);
        return {
          game,
          id: String(game.id),
          left,
          right: left + cardSize,
          src: game.image,
        };
      }),
    [cardGap, cardSize, games],
  );
  const rowImageSignature = rowItems.map((item) => `${item.id}:${item.src}`).join("\n");
  const pendingVisibleImageIds = useMemo(
    () => getPendingVisibleImageIds(visibleImageIds, settledImageIds),
    [settledImageIds, visibleImageIds],
  );
  const pendingVisibleImageIdSet = useMemo(
    () => new Set(pendingVisibleImageIds),
    [pendingVisibleImageIds],
  );

  useEffect(() => {
    mountedImageIdsRef.current = mountedImageIds;
  }, [mountedImageIds]);

  useEffect(() => {
    settledImageIdsRef.current = settledImageIds;
  }, [settledImageIds]);

  useEffect(() => {
    mountedImageIdsRef.current = new Set();
    settledImageIdsRef.current = new Set();
    bufferedImageIdsRef.current = [];
    visibleImageIdsRef.current = [];
    setMountedImageIds(new Set());
    setSettledImageIds(new Set());
    setBufferedImageIds([]);
    setVisibleImageIds([]);
    setShouldLoadRow(false);
    setIsRowReady(false);
    setIsRowVisible(false);
  }, [rowImageSignature]);

  const updateBufferedImageIds = useCallback((ids: string[]) => {
    if (areIdListsEqual(bufferedImageIdsRef.current, ids)) return;

    bufferedImageIdsRef.current = ids;
    setBufferedImageIds(ids);
  }, []);

  const updateVisibleImageIds = useCallback((ids: string[]) => {
    if (areIdListsEqual(visibleImageIdsRef.current, ids)) return;

    visibleImageIdsRef.current = ids;
    setVisibleImageIds(ids);
  }, []);

  const markImageSettled = useCallback((id: string) => {
    if (settledImageIdsRef.current.has(id)) return;

    setSettledImageIds((previous) => {
      if (previous.has(id)) return previous;

      const next = addIds(previous, [id]);
      settledImageIdsRef.current = next;
      return next;
    });
  }, []);

  const loadCurrentWindow = useCallback(() => {
    if (!shouldLoadRow) {
      updateBufferedImageIds([]);
      updateVisibleImageIds([]);
      return;
    }

    const el = rowRef.current;
    if (!el || rowItems.length === 0) {
      updateBufferedImageIds([]);
      updateVisibleImageIds([]);
      setIsRowReady(true);
      return;
    }

    const visibleIds = getVisibleRowImageIds(rowItems, el.scrollLeft, el.clientWidth);
    const bufferedIds = getBufferedRowImageIds(
      rowItems,
      el.scrollLeft,
      el.clientWidth,
      HORIZONTAL_PRELOAD_PX,
    );
    updateVisibleImageIds(visibleIds);
    updateBufferedImageIds(bufferedIds);

    const unloadedIds = getUnloadedBufferedImageIds(bufferedIds, mountedImageIdsRef.current);

    if (unloadedIds.length === 0) {
      setBooleanState(setIsRowReady, true);
      return;
    }

    setMountedImageIds((previous) => {
      const next = addIds(previous, unloadedIds);
      mountedImageIdsRef.current = next;
      return next;
    });
    setBooleanState(setIsRowReady, true);
  }, [rowItems, shouldLoadRow, updateBufferedImageIds, updateVisibleImageIds]);

  const updateScrollState = useCallback(() => {
    const el = rowRef.current;
    if (!el) return;
    const scrollState = getRowScrollState({
      clientWidth: el.clientWidth,
      scrollLeft: el.scrollLeft,
      scrollWidth: el.scrollWidth,
    });
    setBooleanState(setCanScrollLeft, scrollState.canScrollLeft);
    setBooleanState(setCanScrollRight, scrollState.canScrollRight);
    loadCurrentWindow();
  }, [loadCurrentWindow]);

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    el.addEventListener("scroll", updateScrollState, { passive: true });
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateScrollState) : null;
    observer?.observe(el);
    updateScrollState();
    return () => {
      observer?.disconnect();
      el.removeEventListener("scroll", updateScrollState);
    };
  }, [updateScrollState]);

  useEffect(() => {
    if (shouldLoadRow) return;

    const node = rowContainerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setShouldLoadRow(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoadRow(true);
          observer.disconnect();
        }
      },
      {
        root: null,
        rootMargin: ROW_PRELOAD_ROOT_MARGIN,
        threshold: 0.01,
      },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [rowImageSignature, shouldLoadRow]);

  useEffect(() => {
    loadCurrentWindow();
  }, [loadCurrentWindow]);

  useEffect(() => {
    if (!isRowReady) return undefined;

    const frame = requestAnimationFrame(updateScrollState);
    return () => cancelAnimationFrame(frame);
  }, [isRowReady, updateScrollState]);

  useEffect(() => {
    if (!isRowReady || isRowVisible) return;

    const frame = requestAnimationFrame(() => setIsRowVisible(true));
    return () => cancelAnimationFrame(frame);
  }, [isRowReady, isRowVisible]);

  const scroll = (dir: "left" | "right") => {
    const row = rowRef.current;
    if (!row) return;
    const step = cardSize + cardGap;
    const pageSize = Math.max(1, Math.floor(row.clientWidth / step) - 1);
    row.scrollBy({ left: (dir === "left" ? -1 : 1) * pageSize * step });
  };

  return (
    <div ref={rowContainerRef} className="mb-2 md:mb-4">
      <div className="mb-3 flex items-center justify-between gap-3 px-3 md:mb-4 md:min-h-9 md:px-14">
        <h2 className="text-xl font-bold md:text-2xl">{title}</h2>
        {isRowReady && (canScrollLeft || canScrollRight) && (
          <div role="group" aria-label={title} className="hidden gap-2 md:flex">
            <button
              onClick={() => scroll("left")}
              disabled={!canScrollLeft}
              aria-label="Desplazar a la izquierda"
              className="shelf-arrow"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              onClick={() => scroll("right")}
              disabled={!canScrollRight}
              aria-label="Desplazar a la derecha"
              className="shelf-arrow"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
        )}
      </div>
      {/* Scrollable row */}
      <div
        ref={rowRef}
        className="overflow-x-auto px-3 pb-1 md:px-14 motion-safe:scroll-smooth"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        <div
          className="relative"
          style={{
            width: isRowReady ? "max-content" : "100%",
            minWidth: "100%",
            minHeight: rowBodyMinHeight,
          }}
        >
          {isRowReady && (
            <div
              className={`game-row-content flex ${isRowVisible ? "game-row-content--visible" : ""}`}
              style={{ gap: cardGap }}
              data-row-image-status={isRowVisible ? "visible" : "hidden"}
              data-row-mounted-count={mountedImageIds.size}
              data-row-buffered-count={bufferedImageIds.length}
              data-row-visible-count={visibleImageIds.length}
              data-row-pending-visible-count={pendingVisibleImageIds.length}
              data-row-dom-settled-count={settledImageIds.size}
            >
              {rowItems.map(({ game, id }) => {
                const shouldMountImage = mountedImageIds.has(id);
                const shouldRenderPlaceholder = pendingVisibleImageIdSet.has(id);

                return shouldMountImage ? (
                  <RowLoadedImageCard
                    key={game.id}
                    cardSize={cardSize}
                    game={game}
                    imageId={id}
                    onSettled={markImageSettled}
                    showPlaceholder={shouldRenderPlaceholder}
                  />
                ) : shouldRenderPlaceholder ? (
                  <RowPendingImageCard
                    key={game.id}
                    cardSize={cardSize}
                    game={game}
                  />
                ) : (
                  <RowCardSpacer key={game.id} cardSize={cardSize} game={game} />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
