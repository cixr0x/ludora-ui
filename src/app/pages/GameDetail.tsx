import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { useLocation, useParams, useNavigate, useOutletContext } from "react-router";
import { ArrowLeft, Users, Clock, ChevronLeft, ChevronRight, Youtube, ShoppingCart, ExternalLink, CircleAlert, X } from "lucide-react";
import { ExpansionBadge } from "../components/ExpansionBadge";
import { trackGoogleAnalyticsEvent } from "../components/GoogleAnalytics";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import { SiteHeader } from "../components/SiteHeader";
import type { StoreEntry, Game, GameDetail as GameDetailData, GameTaxonomyEntry } from "../data/games";
import { loadGameDetail, loadGameExpansions, loadRelatedGames } from "../data/catalog";
import { EXPANSION_BADGE_CORNER_CLASS } from "../utils/expansionDisplay.js";
import { hasStoreOfferLinks } from "../utils/storeLinks.js";
import { reportStoreItemClick } from "../utils/storeClickTracking.js";
import { storeAvailabilityLabel } from "../utils/storeAvailability.js";
import { Link } from "react-router";
import { t } from "../data/translations";
import { BGG_FOOTER_LOGO_URL } from "../utils/siteFooter.js";
import { buildExploreTaxonomyPath } from "../utils/catalogSearch.js";
import { usePrerenderedProduct } from "../PrerenderData";
import { ProductMetadata, applyPageMetadata } from "../components/ProductMetadata";
import { ProductShare } from "../components/ProductShare";
import { productPath } from "../utils/productRoutes.js";
import { discoveryPath } from "../utils/discoveryRoutes";
import { visibleStoreOffers } from "../utils/offerSeo.js";
import { formatStorePrice } from "../utils/priceFormat.js";
import { categoryPath } from "../utils/catalogSeo.js";
import type { FeedbackOutletContext } from "../Root";

const BGG_PRIMARY_LOGO_URL = "/bgg-primary-logo-reverse.svg";
const OFFER_REFRESH_WINDOW_MS = 48 * 60 * 60 * 1000;
const STALE_OFFER_WARNING = "Este dato tiene más de 48 horas sin actualizarse";

function ComplexityBar({ value }: { value: number }) {
  if (value <= 0) {
    return <span className="text-neutral-500 text-xs">Sin registrar</span>;
  }

  return (
    <div className="flex gap-1.5 items-center">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className={`h-1.5 w-5 rounded-full ${i < value ? "bg-fuchsia-400" : "bg-neutral-700"}`} />
      ))}
      <span className="text-neutral-400 text-xs ml-1">{value}/5</span>
    </div>
  );
}

function ExpandablePublisherList({ publisher }: { publisher: string }) {
  const publisherRef = useRef<HTMLSpanElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [publisher]);

  useEffect(() => {
    const publisherElement = publisherRef.current;
    if (!publisherElement || expanded) return undefined;

    const updateOverflow = () => {
      setHasOverflow(publisherElement.scrollWidth > publisherElement.clientWidth + 1);
    };

    updateOverflow();
    if (typeof ResizeObserver === "undefined") return undefined;

    const resizeObserver = new ResizeObserver(updateOverflow);
    resizeObserver.observe(publisherElement);
    return () => resizeObserver.disconnect();
  }, [expanded, publisher]);

  return (
    <div className={expanded ? "text-sm" : "flex min-w-0 items-baseline gap-1 text-sm"}>
      <span
        ref={publisherRef}
        className={expanded ? "text-white" : "min-w-0 flex-1 overflow-hidden whitespace-nowrap text-white"}
      >
        {publisher}
      </span>
      {hasOverflow && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
          className={`${expanded ? "ml-1" : "flex-none"} text-white font-normal underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500/60`}
        >
          {expanded ? "Ver menos" : "… Ver más"}
        </button>
      )}
    </div>
  );
}

type TaxonomyType = "category" | "mechanic";

function taxonomyEntriesForDisplay(entries: GameTaxonomyEntry[] | undefined, fallbackNames: string[]): GameTaxonomyEntry[] {
  if (entries?.length) return entries;
  return fallbackNames.map((name, index) => ({ id: -(index + 1), name }));
}

function TagPills({
  color,
  entries,
  fallbackNames,
  taxonomyType,
}: {
  color: "fuchsia" | "neutral";
  entries?: GameTaxonomyEntry[];
  fallbackNames: string[];
  taxonomyType: TaxonomyType;
}) {
  const items = taxonomyEntriesForDisplay(entries, fallbackNames);
  const pillClassName = `text-xs px-2.5 py-1 rounded-full border transition-colors ${
    color === "fuchsia"
      ? "border-fuchsia-500/40 text-fuchsia-300 bg-fuchsia-500/10 hover:border-fuchsia-300/70 hover:bg-fuchsia-500/20"
      : "border-neutral-700 text-neutral-400 bg-neutral-800/60 hover:border-neutral-500 hover:text-neutral-200"
  }`;

  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) =>
        item.id > 0 ? (
          <Link
            key={`${taxonomyType}-${item.id}`}
            to={taxonomyType === "category" ? categoryPath(item) : buildExploreTaxonomyPath(taxonomyType, item.id)}
            className={`${pillClassName} focus:outline-none focus:ring-2 focus:ring-fuchsia-400/70`}
          >
            {t(item.name)}
          </Link>
        ) : (
          <span key={`${taxonomyType}-${item.name}`} className={pillClassName}>
            {t(item.name)}
          </span>
        ),
      )}
    </div>
  );
}

function TikTokEmbed({ tiktokId, tiktokUser, gameName }: { tiktokId: string; tiktokUser?: string; gameName: string }) {
  const tiktokPlayerUrl = `https://www.tiktok.com/player/v1/${tiktokId}?description=0&music_info=0&controls=1&progress_bar=1&play_button=1&volume_control=1&fullscreen_button=1`;
  const tiktokProfileUrl = tiktokUser ? `https://www.tiktok.com/@${tiktokUser}` : "";

  return (
    <div className="flex flex-none w-full md:w-[325px] max-w-[325px] flex-col gap-2 self-center md:self-auto">
      <div
        className="relative overflow-hidden rounded-xl bg-black"
        style={{ aspectRatio: "9 / 16" }}
      >
        <iframe
          src={tiktokPlayerUrl}
          className="h-full w-full"
          allow="encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          title={`${gameName} tutorial en TikTok`}
          style={{ border: "none" }}
        />
      </div>
      {tiktokProfileUrl && (
        <p className="text-sm leading-snug text-neutral-500">
          Gracias a{" "}
          <a href={tiktokProfileUrl} target="_blank" rel="noreferrer" className="text-fuchsia-300 hover:text-fuchsia-200">
            @{tiktokUser}
          </a>
          . No olviden{" "}
          <a href={tiktokProfileUrl} target="_blank" rel="noreferrer" className="text-fuchsia-300 hover:text-fuchsia-200">
            seguirlos
          </a>{" "}
          para más contenido!
        </p>
      )}
    </div>
  );
}

function StoreCard({ store, itemId, freshnessCheckedAt }: { store: StoreEntry; itemId: number; freshnessCheckedAt: number | undefined }) {
  const staleWarningId = useId();
  const availabilityStatus = store.availabilityStatus ?? "unknown";
  const isStale = availabilityStatus !== "unavailable" && freshnessCheckedAt !== undefined &&
    typeof store.refreshedDate === "string" && freshnessCheckedAt - Date.parse(store.refreshedDate) > OFFER_REFRESH_WINDOW_MS;
  const availabilityLabel = availabilityStatus === "available" ? "Disponible" : storeAvailabilityLabel(availabilityStatus);
  const price = Number.isFinite(store.priceValue) && store.priceValue > 0 && store.currency
    ? `${formatStorePrice(store.priceValue, store.currency)} ${store.currency}` : "Consultar";
  const languageBadge = store.language === "es" ? "ES" : store.language === "en" ? "EN" : undefined;
  const content = (
    <>
      <div className="flex-none w-12 h-12 rounded-md overflow-hidden">
        <ImageWithFallback
          src={store.image}
          alt={store.gameTitle}
          className="w-full h-full object-contain"
        />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-white text-sm truncate">{store.name}</p>
        <p className="text-neutral-500 text-xs truncate">{store.gameTitle}</p>
        {languageBadge && (
          <span className="mt-1 inline-flex rounded border border-neutral-700 bg-neutral-800 px-1.5 py-0.5 text-[10px] font-medium leading-none text-neutral-300">
            {languageBadge}
          </span>
        )}
      </div>
      <div className="flex-none flex flex-col items-end gap-1">
        {availabilityLabel && (
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] ${
              availabilityStatus === "unavailable"
                ? "border-red-500/40 bg-red-500/10 text-red-300"
                : availabilityStatus === "available"
                  ? "border-green-500/40 bg-green-500/10 text-green-300"
                  : "border-yellow-500/40 bg-yellow-500/10 text-yellow-300"
            }`}
          >
            {availabilityLabel}
          </span>
        )}
        <div className="flex items-center gap-2">
          {availabilityStatus !== "unavailable" && <p className="text-fuchsia-400 text-sm">{price}</p>}
          {isStale && (
            <>
              <span className="inline-flex cursor-help text-amber-300" title={STALE_OFFER_WARNING} aria-hidden="true">
                <CircleAlert className="size-3.5" />
              </span>
              <span id={staleWarningId} className="sr-only">{STALE_OFFER_WARNING}</span>
            </>
          )}
          {store.url && <ExternalLink className="w-3.5 h-3.5 text-neutral-500 group-hover:text-fuchsia-300 transition-colors" />}
        </div>
      </div>
    </>
  );
  const cardClassName = "flex items-center gap-4 px-4 py-3 rounded-lg bg-neutral-900 border border-neutral-800 transition-colors group";

  if (!store.url) {
    return <div className={`${cardClassName} opacity-80`}>{content}</div>;
  }

  const trackOfferClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.currentTarget.origin === window.location.origin) return;
    trackGoogleAnalyticsEvent("store_offer_click", {
      product_id: String(itemId),
      offer_id: String(store.id),
      store_name: store.name,
      ...(store.storeId ? { store_id: String(store.storeId) } : {}),
    });
  };

  return (
    <a
      href={store.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Ver oferta de ${store.gameTitle} en ${store.name}`}
      aria-describedby={isStale ? staleWarningId : undefined}
      onClick={(event) => {
        reportStoreItemClick(store.id);
        trackOfferClick(event);
      }}
      onAuxClick={(event) => {
        if (event.button === 1) trackOfferClick(event);
      }}
      className={`${cardClassName} hover:border-fuchsia-500/40 hover:bg-neutral-800/60`}
    >
      {content}
    </a>
  );
}

function RelatedRow({ games }: { games: Game[] }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const scroll = (dir: "left" | "right") => {
    rowRef.current?.scrollBy({ left: dir === "left" ? -600 : 600, behavior: "smooth" });
  };

  return (
    <div className="relative group/row">
      <button
        onClick={() => scroll("left")}
        aria-label="Desplazar a la izquierda"
        className="absolute left-0 top-0 bottom-0 z-10 w-10 flex items-center justify-center bg-gradient-to-r from-neutral-950 to-transparent opacity-0 group-hover/row:opacity-100 transition-opacity"
      >
        <ChevronLeft className="w-6 h-6 text-white drop-shadow-lg" />
      </button>
      <div
        ref={rowRef}
        className="flex gap-3 overflow-x-auto"
        style={{ scrollbarWidth: "none" }}
      >
        {games.map((game) => (
          <Link
            key={game.id}
            to={productPath(game.id, game.name)}
            className="flex-none group/card"
            style={{ width: 120 }}
          >
            <div className="relative rounded-md overflow-hidden mb-1.5" style={{ width: 120, height: 120 }}>
              <ImageWithFallback
                src={game.image}
                alt={game.name}
                className="w-full h-full object-contain"
              />
              <div className="absolute inset-0 bg-black/0 group-hover/card:bg-black/20 transition-colors duration-300" />
            </div>
            <p className="text-neutral-400 text-xs text-center group-hover/card:text-white transition-colors truncate px-1 leading-snug">
              {game.name}
            </p>
          </Link>
        ))}
      </div>
      <button
        onClick={() => scroll("right")}
        aria-label="Desplazar a la derecha"
        className="absolute right-0 top-0 bottom-0 z-10 w-10 flex items-center justify-center bg-gradient-to-l from-neutral-950 to-transparent opacity-0 group-hover/row:opacity-100 transition-opacity"
      >
        <ChevronRight className="w-6 h-6 text-white drop-shadow-lg" />
      </button>
    </div>
  );
}

export function GameDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const setFeedbackGame = useOutletContext<FeedbackOutletContext>();
  const itemId = Number(id);
  const prerenderedDetail = usePrerenderedProduct(itemId);
  const snapshotPath = prerenderedDetail ? productPath(prerenderedDetail.id, prerenderedDetail.name) : undefined;
  const [publishedRoute, setPublishedRoute] = useState<{ requestedPath: string; canonicalPath?: string; missing?: boolean }>(() => ({
    requestedPath: location.pathname, canonicalPath: snapshotPath === location.pathname ? snapshotPath : undefined,
  }));
  const publishedCanonical = publishedRoute.requestedPath === location.pathname || publishedRoute.canonicalPath === location.pathname
    ? publishedRoute.canonicalPath : undefined;
  const missingPublishedRoute = publishedRoute.requestedPath === location.pathname && publishedRoute.missing;
  const [detail, setDetail] = useState<GameDetailData | undefined>(() => prerenderedDetail);
  const [offerFreshnessCheckedAt, setOfferFreshnessCheckedAt] = useState<number>();
  const [expansionGames, setExpansionGames] = useState<Game[]>(() => prerenderedDetail?.expansionGames ?? []);
  const [relatedGames, setRelatedGames] = useState<Game[]>(() => prerenderedDetail?.relatedGames ?? []);
  const [isLoading, setIsLoading] = useState(
    () => Number.isInteger(itemId) && itemId > 0 && !prerenderedDetail,
  );
  const [isImageOverlayOpen, setIsImageOverlayOpen] = useState(false);
  const storesSectionRef = useRef<HTMLDivElement>(null);
  const lastViewedItemId = useRef<number>();
  const feedbackName = publishedCanonical && !missingPublishedRoute && detail?.id === itemId
    ? detail.name : undefined;

  useEffect(() => {
    if (!feedbackName?.trim()) return;
    const game = { id: itemId, name: feedbackName, pathname: location.pathname };
    setFeedbackGame(game);
    return () => setFeedbackGame((current) => current === game ? undefined : current);
  }, [feedbackName, itemId, location.pathname, setFeedbackGame]);

  useEffect(() => {
    // A new product route ends the visit even while its details are loading.
    if (lastViewedItemId.current === itemId) return;
    lastViewedItemId.current = undefined;
    if (!publishedCanonical || missingPublishedRoute || detail?.id !== itemId || !detail.name.trim()) return;

    lastViewedItemId.current = itemId;
    trackGoogleAnalyticsEvent("view_item", {
      items: [{ item_id: String(itemId), item_name: detail.name }],
    });
  }, [itemId, detail, publishedCanonical, missingPublishedRoute]);

  useEffect(() => {
    setOfferFreshnessCheckedAt(undefined);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      setDetail(undefined);
      setExpansionGames([]);
      setRelatedGames([]);
      setIsLoading(false);
      setIsImageOverlayOpen(false);
      return;
    }

    let isActive = true;
    if (!prerenderedDetail) {
      setDetail(undefined);
      setIsLoading(true);
    } else setDetail(prerenderedDetail);
    setIsImageOverlayOpen(false);

    loadGameDetail(itemId).then((nextDetail) => {
      if (!isActive) return;
      if (nextDetail) setDetail(nextDetail);
      // Prerendered offer timestamps can lag behind the live API.
      setOfferFreshnessCheckedAt(Date.now());
      setIsLoading(false);
    }).finally(() => {
      if (isActive) setIsLoading(false);
    });

    return () => {
      isActive = false;
    };
  }, [itemId, prerenderedDetail]);

  useEffect(() => {
    if (publishedCanonical === location.pathname) return;
    if (snapshotPath === location.pathname) {
      setPublishedRoute({ requestedPath: location.pathname, canonicalPath: snapshotPath }); return;
    }
    const controller = new AbortController();
    // The published route can lag the live API name until the daily refresh.
    // A HEAD lookup follows Nginx's generation-bound redirects without reading
    // or executing the destination HTML, and never creates a DB-name loop.
    fetch(location.pathname, { method: "HEAD", cache: "no-store", signal: controller.signal })
      .then(response => {
        const target = new URL(response.url);
        if (!response.ok || target.origin !== window.location.origin ||
          !new RegExp(`^/game/${itemId}/[a-z0-9-]+$`).test(target.pathname) ||
          !response.headers.get("content-type")?.includes("text/html")) throw new Error("Missing published game");
        if (controller.signal.aborted) return;
        setPublishedRoute({ requestedPath: location.pathname, canonicalPath: target.pathname });
        if (target.pathname !== location.pathname) navigate(`${target.pathname}${location.search}${location.hash}`, { replace: true });
      }).catch(() => {
        if (!controller.signal.aborted) setPublishedRoute({ requestedPath: location.pathname, missing: true });
      });
    return () => controller.abort();
  }, [itemId, snapshotPath, location.hash, location.pathname, location.search, navigate]);

  useEffect(() => {
    if (!publishedCanonical || (!isLoading && !detail)) applyPageMetadata({
      title: missingPublishedRoute ? "Juego no encontrado | Ludo Radar" : "Juego de mesa | Ludo Radar",
      description: "Consulta los juegos de mesa disponibles en el catálogo.", canonicalPath: location.pathname,
    }, false);
  }, [publishedCanonical, missingPublishedRoute, isLoading, detail, location.pathname]);

  useEffect(() => {
    if (!Number.isInteger(itemId) || itemId <= 0) {
      setExpansionGames([]);
      setRelatedGames([]);
      return;
    }

    let isActive = true;
    setExpansionGames(prerenderedDetail?.expansionGames ?? []);
    setRelatedGames(prerenderedDetail?.relatedGames ?? []);

    loadGameExpansions(itemId).then((nextExpansionGames) => {
      if (isActive) setExpansionGames(nextExpansionGames);
    });

    loadRelatedGames(itemId).then((nextRelatedGames) => {
      if (isActive) setRelatedGames(nextRelatedGames);
    });

    return () => {
      isActive = false;
    };
  }, [itemId, prerenderedDetail]);

  useEffect(() => {
    if (!isImageOverlayOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsImageOverlayOpen(false);
      }
    };

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isImageOverlayOpen]);

  if (!missingPublishedRoute && (!publishedCanonical || (isLoading && !detail) || (detail && detail.id !== itemId))) {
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
              <span className="text-sm text-neutral-400">Cargando juego...</span>
            </div>
          }
        />
        <main className="flex min-h-[60vh] items-center justify-center">
          <div className="flex flex-col items-center justify-center gap-3 text-center text-neutral-500 text-sm">
              <span>Cargando juego...</span>
              <img
                src={BGG_FOOTER_LOGO_URL}
                alt="Con tecnología de BGG"
                className="h-[3.25rem] w-auto opacity-80"
                decoding="async"
              />
          </div>
        </main>
      </div>
    );
  }

  if (!detail || missingPublishedRoute) {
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
              <span className="text-sm text-neutral-400">Juego no encontrado</span>
            </div>
          }
        />
        <main className="flex min-h-[60vh] items-center justify-center">
          <div className="text-center">
            <p className="text-neutral-400 mb-4">Juego no encontrado.</p>
            <button onClick={() => navigate("/")} className="text-fuchsia-400 hover:text-fuchsia-300 text-sm">
              Volver al catalogo
            </button>
          </div>
        </main>
      </div>
    );
  }

  const visibleOffers = visibleStoreOffers(detail.stores) as StoreEntry[];
  const hasLinkedStoreOffers = hasStoreOfferLinks(visibleOffers);
  const singleStoreOffers = visibleOffers.filter((store) => !store.isBundle);
  const bundleStoreOffers = visibleOffers.filter((store) => store.isBundle);
  const publishedAt = prerenderedDetail?.comparisonPublishedAt;
  const publicationDate = publishedAt && Number.isFinite(Date.parse(publishedAt)) ? new Date(publishedAt) : undefined;
  const scrollToStores = () => {
    storesSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div
      className="min-h-screen bg-neutral-950 text-white"
      style={{
        background: "radial-gradient(ellipse 120% 35% at 50% 0%, rgba(217, 70, 239, 0.06) 0%, transparent 55%), rgb(10, 10, 10)",
      }}
    >
      <ProductMetadata detail={detail} canonicalPath={publishedCanonical} />
      {isImageOverlayOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Imagen ampliada de ${detail.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-6 py-8"
          onClick={() => setIsImageOverlayOpen(false)}
        >
          <button
            type="button"
            aria-label="Cerrar imagen ampliada"
            className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-neutral-950/80 text-neutral-300 transition-colors hover:bg-neutral-900 hover:text-white focus:outline-none focus:ring-2 focus:ring-fuchsia-400"
            onClick={(event) => {
              event.stopPropagation();
              setIsImageOverlayOpen(false);
            }}
          >
            <X className="h-5 w-5" />
          </button>
          <div
            className="flex h-[70vh] w-[calc(100vw-2rem)] md:h-[50vh] md:w-[50vw] max-h-[calc(100vh-4rem)] max-w-[calc(100vw-3rem)] items-center justify-center"
          >
            <ImageWithFallback
              src={detail.image}
              alt={detail.name}
              className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            />
          </div>
        </div>
      )}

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
            <span className="min-w-0 truncate text-sm text-neutral-400">{detail.name}</span>
          </div>
        }
      />

      {/* ── Blurred backdrop hero ─────────────────────────────────────── */}
      <div className="relative w-full overflow-hidden">
        <div className="absolute inset-0">
          <img
            src={detail.image}
            alt=""
            aria-hidden
            className="w-full h-full object-cover"
            style={{ filter: "blur(24px)", transform: "scale(1.4)", opacity: 0.5 }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-neutral-950/30 via-neutral-950/60 to-neutral-950" />
          <div className="absolute inset-0 bg-gradient-to-r from-neutral-950/50 via-transparent to-neutral-950/50" />
        </div>

        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 pt-6 md:pt-10 pb-8 md:pb-10">
          <div className="flex flex-col md:flex-row gap-6 md:gap-8 items-stretch md:items-start">
          {/* Cover image + Buy now */}
          <div className="flex-none flex flex-col items-stretch gap-3 self-center md:self-start" style={{ width: 176 }}>
            <button
              type="button"
              aria-label={`Ver imagen ampliada de ${detail.name}`}
              onClick={() => setIsImageOverlayOpen(true)}
              className="group flex w-full cursor-pointer items-center justify-center overflow-hidden rounded-md transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-fuchsia-400 focus:ring-offset-2 focus:ring-offset-neutral-950"
              style={{ height: 176 }}
            >
              <div className="relative inline-flex max-h-full max-w-full">
                <ImageWithFallback
                  src={detail.image}
                  alt={detail.name}
                  className="block max-h-full max-w-full object-contain"
                />
                {detail.isExpansion && <ExpansionBadge className={EXPANSION_BADGE_CORNER_CLASS} />}
              </div>
            </button>
            {hasLinkedStoreOffers ? (
              <button
                type="button"
                onClick={scrollToStores}
                className="w-full flex items-center justify-center gap-2 bg-fuchsia-500 hover:bg-fuchsia-400 border border-fuchsia-400/70 hover:border-fuchsia-300 text-white text-sm py-2 rounded-lg shadow-[0_0_18px_rgba(217,70,239,0.25)] transition-colors"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                Comprar ahora
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="w-full flex items-center justify-center gap-2 bg-neutral-900 border border-neutral-800 text-neutral-600 text-sm py-2 rounded-lg cursor-not-allowed"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                Comprar ahora
              </button>
            )}
            <ProductShare detail={detail} canonicalPath={publishedCanonical} />
          </div>

          {/* Info */}
          <div className="flex-1 flex flex-col gap-4 min-w-0">
            {/* Title + rating */}
            <div>
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-2 md:gap-4 mb-1">
                <h1 className="text-white leading-tight">{detail.name}</h1>
                <span className="mt-1 inline-flex flex-none items-center gap-2" style={{ fontSize: "1.35rem" }}>
                  {detail.bggId && (
                    <a
                      href={detail.bggUrl || `https://boardgamegeek.com/boardgame/${detail.bggId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Ver ${detail.name} en BoardGameGeek`}
                      className="inline-flex flex-none items-center transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500/60"
                    >
                      <img
                        src={BGG_PRIMARY_LOGO_URL}
                        alt="BoardGameGeek"
                        className="h-7 w-auto flex-none"
                        decoding="async"
                      />
                    </a>
                  )}
                  {detail.rating > 0 ? (
                    <>
                      <span className="text-fuchsia-400 font-bold">{detail.rating.toFixed(1)}</span>
                      <span className="text-neutral-600 text-base"> / 10</span>
                    </>
                  ) : (
                    <span className="text-neutral-500 text-sm">Sin calificar</span>
                  )}
                </span>
              </div>
              {detail.altTitle && (
                <p className="text-neutral-400">{detail.altTitle}</p>
              )}
            </div>

            {detail.isExpansion && detail.parentGames && detail.parentGames.length > 0 && (
              <div>
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Expansión para</p>
                <p className="text-sm">
                  {detail.parentGames.map((parentGame, index) => (
                    <span key={parentGame.id}>
                      {index > 0 && ", "}
                      <Link
                        to={productPath(parentGame.id, parentGame.name)}
                        className="text-fuchsia-300 transition-colors hover:text-fuchsia-200 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500/60"
                      >
                        {parentGame.name}
                      </Link>
                    </span>
                  ))}
                </p>
              </div>
            )}

            {/* Categories */}
            <div>
              <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1.5">Categorías</p>
              <TagPills
                entries={detail.categoryEntries}
                fallbackNames={detail.categories}
                color="fuchsia"
                taxonomyType="category"
              />
            </div>

            {/* Mechanics */}
            <div>
              <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1.5">Mecánicas</p>
              <TagPills
                entries={detail.mechanicEntries}
                fallbackNames={detail.mechanics}
                color="neutral"
                taxonomyType="mechanic"
              />
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-3 pt-1">
              <div>
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Jugadores</p>
                <p className="text-white text-sm flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-fuchsia-400 flex-none" />
                  {detail.players}
                </p>
              </div>
              <div>
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Duración</p>
                <p className="text-white text-sm flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-fuchsia-400 flex-none" />
                  {detail.playTime}
                </p>
              </div>
              <div>
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Complejidad</p>
                <ComplexityBar value={detail.complexity} />
              </div>
              <div>
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Diseñador</p>
                <p className="text-white text-sm">{detail.designer}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Editorial</p>
                <ExpandablePublisherList publisher={detail.publisher} />
              </div>
            </div>
          </div>
        </div>{/* end flex gap-8 */}
        </div>{/* end relative z-10 */}
      </div>{/* end backdrop */}

      <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-8 pb-10 flex flex-col gap-8 md:gap-10">

        {/* ── Description + Tutorial side by side ──────────────────────── */}
        <div className="flex flex-col md:flex-row gap-8 md:gap-10 items-stretch md:items-start">
          <div className="flex-1 min-w-0">
            <h2 className="text-white mb-4">Acerca de</h2>
            <div className="space-y-5">
              {detail.description.map((para, i) => (
                <p key={i} className="text-neutral-300 leading-loose">{para}</p>
              ))}
            </div>
            <a
              href={
                detail.youtubeId
                  ? `https://www.youtube.com/watch?v=${detail.youtubeId}`
                  : `https://www.youtube.com/results?search_query=${encodeURIComponent(detail.name + " tutorial juego de mesa")}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 mt-5 px-4 py-2.5 rounded-lg bg-neutral-900 border border-neutral-800 hover:border-red-500/50 hover:bg-neutral-800 transition-colors group"
            >
              <Youtube className="w-4 h-4 text-red-500 flex-none" />
              <span className="text-neutral-300 text-sm group-hover:text-white transition-colors">Ver tutorial completo en YouTube</span>
            </a>
          </div>

          {detail.tiktokId && (
            <div className="flex-none">
              <TikTokEmbed tiktokId={detail.tiktokId} tiktokUser={detail.tiktokUser} gameName={detail.name} />
            </div>
          )}
        </div>

        {/* ── Expansions ──────────────────────────────────────────────── */}
        {expansionGames.length > 0 && (
          <div>
            <h2 className="text-white mb-4">Expansiones</h2>
            <RelatedRow games={expansionGames} />
          </div>
        )}

        {/* ── Stores ───────────────────────────────────────────────────── */}
        <div ref={storesSectionRef} id="store-offers" style={{ scrollMarginTop: 80 }}>
          <h2 className="text-white mb-1">Precios de “{detail.name}” en tiendas de México</h2>
          {!visibleOffers.length && (
            <p className="mb-2 text-sm text-neutral-300">No hay ofertas registradas para este juego.</p>
          )}
          <p className="mb-4 text-xs text-neutral-400">
            La versión, edición o idioma disponible puede variar según la tienda.{" "}
            {publicationDate && <>Comparación publicada: <time dateTime={publicationDate.toISOString()}>
              {publicationDate.toISOString().slice(0, 16).replace("T", " ")} UTC
            </time>. </>}
            Los precios y la disponibilidad pueden cambiar. Confírmalos en la tienda.
          </p>
          <div className="flex flex-col gap-2 max-w-2xl">
            {singleStoreOffers.map((store) => (
              <StoreCard key={store.id} store={store} itemId={itemId} freshnessCheckedAt={offerFreshnessCheckedAt} />
            ))}
            {bundleStoreOffers.length > 0 && (
              <>
                <div className="flex items-center gap-3 pb-1 pt-4">
                  <div className="h-px flex-1 bg-neutral-800" />
                  <h3 className="text-sm font-semibold text-neutral-300">Paquetes</h3>
                  <div className="h-px flex-1 bg-neutral-800" />
                </div>
                {bundleStoreOffers.map((store) => (
                  <StoreCard key={store.id} store={store} itemId={itemId} freshnessCheckedAt={offerFreshnessCheckedAt} />
                ))}
              </>
            )}
          </div>
        </div>

        {/* ── You might also like ──────────────────────────────────────── */}
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-white">También te puede gustar</h2>
            <Link to={discoveryPath("similar", [detail.id], true)} className="text-sm font-medium text-fuchsia-300 hover:underline">
              Ver más como {detail.name}
            </Link>
          </div>
          {relatedGames.length > 0 && <RelatedRow games={relatedGames} />}
        </section>

      </div>
    </div>
  );
}
