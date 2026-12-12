import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useLocation, useParams, useNavigate, useOutletContext } from "react-router";
import { ArrowLeft, Users, Clock, Youtube, ShoppingCart, ExternalLink, CircleAlert, X } from "lucide-react";
import { ExpansionBadge } from "../components/ExpansionBadge";
import { trackGoogleAnalyticsEvent } from "../components/GoogleAnalytics";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import { RelatedRow } from "../components/RelatedRow";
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
        <p className="truncate text-sm font-semibold text-white">{store.name}</p>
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
          {availabilityStatus !== "unavailable" && <p className="text-sm font-bold text-fuchsia-300 tabular-nums">{price}</p>}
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
  const cardClassName = "group flex items-center gap-2 rounded-2xl border border-neutral-800 bg-neutral-900 p-3 transition-colors sm:gap-4 sm:px-4";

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
  const [failedCover, setFailedCover] = useState<string>();
  const [expansionGames, setExpansionGames] = useState<Game[]>(() => prerenderedDetail?.expansionGames ?? []);
  const [relatedGames, setRelatedGames] = useState<Game[]>(() => prerenderedDetail?.relatedGames ?? []);
  const [isLoading, setIsLoading] = useState(
    () => Number.isInteger(itemId) && itemId > 0 && !prerenderedDetail,
  );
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
      return;
    }

    let isActive = true;
    if (!prerenderedDetail) {
      setDetail(undefined);
      setIsLoading(true);
    } else setDetail(prerenderedDetail);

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
  const hasCover = Boolean(detail.image && detail.image !== failedCover);
  const hasLinkedStoreOffers = hasStoreOfferLinks(visibleOffers);
  const singleStoreOffers = visibleOffers.filter((store) => !store.isBundle);
  const bundleStoreOffers = visibleOffers.filter((store) => store.isBundle);
  const publishedAt = prerenderedDetail?.comparisonPublishedAt;
  const publicationDate = publishedAt && Number.isFinite(Date.parse(publishedAt)) ? new Date(publishedAt) : undefined;
  const scrollToStores = () => {
    storesSectionRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "start",
    });
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <ProductMetadata detail={detail} canonicalPath={publishedCanonical} />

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

      <div className="relative w-full overflow-hidden">
        {hasCover && <div className="absolute inset-0">
          <img
            src={detail.image}
            alt=""
            aria-hidden
            className="h-full w-full scale-110 object-cover object-[center_35%] opacity-65"
            style={{ filter: "blur(24px) saturate(1.5)" }}
          />
          <div className="absolute inset-0 bg-linear-to-b from-neutral-950/20 via-neutral-950/70 to-neutral-950" />
          <div className="absolute inset-0 bg-linear-to-r from-transparent to-neutral-950/70 md:via-neutral-950/60" />
        </div>}

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 md:px-8 pt-6 md:pt-10 pb-8 md:pb-10">
          <div className="flex flex-col md:flex-row gap-6 md:gap-8 items-stretch md:items-start lg:gap-12">
          {/* Cover image + Buy now */}
          <div className="flex w-full max-w-xs flex-none flex-col items-stretch gap-3 self-center md:self-start md:w-52 lg:w-72">
            {!hasCover ? (
              <div className="relative grid h-48 place-items-center rounded-lg bg-neutral-900 text-sm text-neutral-400 md:h-52 lg:h-72">
                Imagen no disponible
                {detail.isExpansion && <ExpansionBadge className={EXPANSION_BADGE_CORNER_CLASS} />}
              </div>
            ) : (
              <Dialog.Root key={detail.id}>
                <Dialog.Trigger asChild>
                  <button
                    type="button"
                    aria-label={`Ver imagen ampliada de ${detail.name}`}
                    className="group flex h-48 w-full cursor-pointer items-center justify-center rounded-md focus:outline-none focus:ring-2 focus:ring-fuchsia-400 focus:ring-offset-2 focus:ring-offset-neutral-950 md:h-52 lg:h-72"
                  >
                    <div className="relative inline-flex max-h-full max-w-full motion-safe:transition-transform motion-safe:group-hover:scale-[1.02]">
                      <img
                        src={detail.image}
                        alt={detail.name}
                        onError={() => setFailedCover(detail.image)}
                        className="block max-h-48 max-w-full rounded-md object-contain shadow-2xl md:max-h-52 lg:max-h-72"
                      />
                      {detail.isExpansion && <ExpansionBadge className={EXPANSION_BADGE_CORNER_CLASS} />}
                    </div>
                  </button>
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="fixed inset-0 z-60 bg-black/80 backdrop-blur-sm" />
                  <Dialog.Content
                    aria-describedby={undefined}
                    className="fixed top-1/2 left-1/2 z-60 w-max -translate-x-1/2 -translate-y-1/2"
                  >
                    <Dialog.Title className="sr-only">Imagen ampliada de {detail.name}</Dialog.Title>
                    <Dialog.Close
                      aria-label="Cerrar imagen ampliada"
                      className="absolute -top-12 right-0 z-10 grid size-11 place-items-center rounded-full bg-neutral-900 text-white hover:bg-neutral-800"
                    >
                      <X aria-hidden="true" className="size-5" />
                    </Dialog.Close>
                    <ImageWithFallback
                      src={detail.image}
                      alt={detail.name}
                      className="max-h-[min(70dvh,calc(100dvh-7rem))] max-w-[calc(100vw-3rem)] rounded-lg object-contain shadow-2xl md:max-h-[50dvh] md:max-w-[50vw]"
                    />
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
            )}
            {hasLinkedStoreOffers ? (
              <button
                type="button"
                onClick={scrollToStores}
                className="radar-action w-full"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                Comprar ahora
              </button>
            ) : (
              <button
                type="button"
                disabled
                  className="flex min-h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-full border border-neutral-800 bg-neutral-900 text-sm text-neutral-500"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                Comprar ahora
              </button>
            )}
            <ProductShare detail={detail} canonicalPath={publishedCanonical} />
          </div>

          {/* Info */}
          <div className="flex-1 flex flex-col gap-5 min-w-0">
            {/* Title + rating */}
            <div>
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-2 md:gap-4 mb-1">
                <h1 className="text-[1.75rem] leading-tight font-extrabold text-balance text-white sm:text-3xl lg:text-[2.5rem]">{detail.name}</h1>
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
                      <span className="text-neutral-400 text-base"> / 10</span>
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

            <dl className="flex flex-wrap gap-x-4 gap-y-4 border-y border-white/15 py-4 sm:gap-x-8">
              <div>
                <dt className="mb-1 text-sm text-neutral-300">Jugadores</dt>
                <dd className="flex items-center gap-2 text-lg font-bold text-white">
                  <Users aria-hidden="true" className="size-5 text-fuchsia-400" />
                  {detail.players}
                </dd>
              </div>
              <div>
                <dt className="mb-1 text-sm text-neutral-300">Duración</dt>
                <dd className="flex items-center gap-2 text-lg font-bold text-white">
                  <Clock aria-hidden="true" className="size-5 text-fuchsia-400" />
                  {detail.playTime}
                </dd>
              </div>
              <div>
                <dt className="mb-1 text-sm text-neutral-300">Complejidad</dt>
                <dd className="flex min-h-7 items-center"><ComplexityBar value={detail.complexity} /></dd>
              </div>
            </dl>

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

            <div className="space-y-4">
              <div>
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Diseñador</p>
                <p className="text-white text-sm">{detail.designer}</p>
              </div>
              <div>
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Editorial</p>
                <ExpandablePublisherList publisher={detail.publisher} />
              </div>
            </div>
          </div>
        </div>{/* end flex gap-8 */}
        </div>{/* end relative z-10 */}
      </div>{/* end backdrop */}

      <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 pb-10 flex flex-col gap-8 md:gap-10">

        {/* ── Description + Tutorial side by side ──────────────────────── */}
        <div className="flex flex-col md:flex-row gap-8 md:gap-10 items-stretch md:items-start">
          <div className="flex-1 min-w-0">
            <h2 className="text-white mb-4 text-2xl font-bold">Acerca de</h2>
            <div className="max-w-prose space-y-5">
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
        <div ref={storesSectionRef} id="store-offers" className="scroll-mt-56 md:scroll-mt-32">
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
        {relatedGames.length > 0 && (
          <div>
            <h2 className="text-white mb-4">También te puede gustar</h2>
            <RelatedRow games={relatedGames} />
          </div>
        )}

      </div>
    </div>
  );
}
