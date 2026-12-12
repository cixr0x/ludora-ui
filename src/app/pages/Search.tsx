import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CoverViewContext } from "../Root";
import { Link, useLocation, useNavigate, useSearchParams, type NavigateOptions } from "react-router";
import { Search as SearchIcon, X, Dices, ChevronDown, ChevronRight, SlidersHorizontal, LayoutGrid, List } from "lucide-react";
import type { LudoscopioFilters } from "../api/catalog";
import {
  loadCatalogFilterOptions,
  loadCatalogSearchResults,
  loadLudoscopioCatalogGames,
  mapCachedSearchResult,
  type CatalogFilterOptions,
  type CatalogSearchResult,
} from "../data/catalog";
import { COVER_GRID_CLASS, DISCOVERY_RESULT_LIST_CLASS, SEARCH_RESULT_GRID_CLASS, SearchResultCard } from "../components/SearchResultCard";
import { SiteHeader } from "../components/SiteHeader";
import { t } from "../data/translations";
import { LudoscopioCallout } from "../components/LudoscopioCallout";
import { SearchContextBar } from "../components/SearchContextBar";
import type { CatalogPageData } from "../PrerenderData";
import { CatalogPagination } from "../components/CatalogPagination";
import { catalogSeoMetadata } from "../utils/catalogSeo.js";
import {
  appendUniqueCatalogResults,
  hasMoreCatalogResults,
  parsePositiveIntegerSetParam,
  parseExploreControlParams,
  setPositiveIntegerSetParam,
  shouldShowFilterRemoveIcon,
  sortTaxonomyOptionsByActive,
} from "../utils/catalogSearch.js";
import {
  hasLudoscopioControlParams,
  readLudoscopioControlParams,
  sameLudoscopioFilters,
  writeLudoscopioControlParams,
} from "../utils/ludoscopioFilters.js";
import {
  clearLudoscopioSessionCache,
  readLudoscopioSessionCache,
  writeLudoscopioSessionCache,
} from "../utils/ludoscopioSessionCache.js";

type PlaytimeKey = "short" | "medium" | "long";

const PLAYTIME_OPTIONS: { key: PlaytimeKey; label: string; range: [number, number] }[] = [
  { key: "short",  label: "Corta · <45m",   range: [0, 44] },
  { key: "medium", label: "Media · 45–90m",  range: [45, 90] },
  { key: "long",   label: "Larga · >90m",   range: [91, 999] },
];

const PLAYER_OPTIONS = [1, 2, 3, 4, 5, 6];
const SEARCH_PAGE_SIZE = 60;

type LudoscopioSearchState = Pick<LudoscopioFilters, "theme" | "exactTitle"> & { prompt: string };
type LudoscopioSession = { prompt: string; filters?: LudoscopioFilters; results: CatalogSearchResult[] };

interface CatalogSearchRequest {
  categoryIds: number[];
  complexity: [number, number];
  mechanicIds: number[];
  players: number | null;
  playtimeRanges: Array<[number, number]>;
  query: string;
}

interface QueryInputHandoff {
  value: string;
  start: number;
  end: number;
  direction: "forward" | "backward" | "none";
}

function useCatalogSearchGames(
  request: CatalogSearchRequest,
  isLudoscopio: boolean,
): {
  filterOptions: CatalogFilterOptions;
  games: CatalogSearchResult[];
  hasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  loadMore: () => void;
} {
  const [games, setGames] = useState<CatalogSearchResult[]>([]);
  const [filterOptions, setFilterOptions] = useState<CatalogFilterOptions>({ categories: [], mechanics: [] });
  const hasFilterOptionsRef = useRef(false);
  const isLoadingFilterOptionsRef = useRef(false);
  const loadSequenceRef = useRef(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);

  useEffect(() => {
    if (hasFilterOptionsRef.current || isLoadingFilterOptionsRef.current) {
      return;
    }

    let isActive = true;
    isLoadingFilterOptionsRef.current = true;

    loadCatalogFilterOptions()
      .then((options) => {
        if (!isActive || hasFilterOptionsRef.current) return;
        setFilterOptions(options);
        hasFilterOptionsRef.current = true;
      })
      .finally(() => {
        isLoadingFilterOptionsRef.current = false;
      });

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (isLudoscopio) {
      loadSequenceRef.current += 1;
      setIsLoading(false);
      setIsLoadingMore(false);
      setHasMore(false);
      return;
    }

    let isActive = true;
    const sequence = loadSequenceRef.current + 1;
    const delay = request.query.trim() ? 250 : 0;
    loadSequenceRef.current = sequence;
    setGames([]);
    setNextOffset(0);
    setHasMore(true);
    setIsLoadingMore(false);
    setIsLoading(true);

    const timeout = window.setTimeout(() => {
      loadCatalogSearchResults({
        categoryIds: request.categoryIds,
        complexity: request.complexity,
        limit: SEARCH_PAGE_SIZE,
        mechanicIds: request.mechanicIds,
        offset: 0,
        players: request.players,
        playtimeRanges: request.playtimeRanges,
        query: request.query,
      })
        .then((results) => {
          if (!isActive || loadSequenceRef.current !== sequence) return;
          setGames(results);
          setNextOffset(results.length);
          setHasMore(hasMoreCatalogResults(results.length, SEARCH_PAGE_SIZE));
        })
        .finally(() => {
          if (isActive && loadSequenceRef.current === sequence) setIsLoading(false);
        });
    }, delay);

    return () => {
      isActive = false;
      window.clearTimeout(timeout);
    };
  }, [request, isLudoscopio]);

  const loadMore = useCallback(() => {
    if (isLudoscopio || isLoading || isLoadingMore || !hasMore) return;

    const sequence = loadSequenceRef.current;
    setIsLoadingMore(true);

    loadCatalogSearchResults({
      categoryIds: request.categoryIds,
      complexity: request.complexity,
      limit: SEARCH_PAGE_SIZE,
      mechanicIds: request.mechanicIds,
      offset: nextOffset,
      players: request.players,
      playtimeRanges: request.playtimeRanges,
      query: request.query,
    })
      .then((results) => {
        if (loadSequenceRef.current !== sequence) return;
        setGames((currentGames) => appendUniqueCatalogResults(currentGames, results));
        setNextOffset((currentOffset) => currentOffset + results.length);
        setHasMore(hasMoreCatalogResults(results.length, SEARCH_PAGE_SIZE));
      })
      .finally(() => {
        if (loadSequenceRef.current === sequence) setIsLoadingMore(false);
      });
  }, [hasMore, isLoading, isLoadingMore, nextOffset, request, isLudoscopio]);

  return { filterOptions, games, hasMore, isLoading, isLoadingMore, loadMore };
}

function Toggle({
  active,
  label,
  onClick,
  removable = false,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  removable?: boolean;
}) {
  const showRemoveIcon = shouldShowFilterRemoveIcon({ active, removable });

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={showRemoveIcon ? `${label}, desactivar filtro` : label}
      onClick={onClick}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
        active
          ? "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40"
          : "bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white hover:border-neutral-700"
      }`}
    >
      <span>{label}</span>
      {showRemoveIcon && <X aria-hidden="true" className="h-3 w-3 text-fuchsia-200" />}
    </button>
  );
}

function ThemeFilter({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const [draft, setDraft] = useState(value ?? "");
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onChange(draft.trim() || null);
      }}
    >
      <label className="min-w-0 flex-1 text-xs text-neutral-400">
        Tema
        <input
          className="mt-1 block w-full rounded-md border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-sm text-white"
          value={draft}
          maxLength={250}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>
      <button type="submit" disabled={draft.trim() === (value ?? "")} className="px-2 py-1.5 text-sm text-fuchsia-300 disabled:opacity-50">
        Aplicar
      </button>
      {value && (
        <button type="button" aria-label="Quitar tema" onClick={() => onChange(null)} className="rounded-md border border-neutral-800 p-1.5 text-neutral-400 hover:text-white">
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      )}
    </form>
  );
}

export function Search({ categoryPage, showExploreTabs = false }: { categoryPage?: CatalogPageData; showExploreTabs?: boolean } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [routeParams, setRouteParams] = useSearchParams();
  const [completedLudoscopioSession, setCompletedLudoscopioSession] = useState<LudoscopioSession | null>(() => {
    const cached = readLudoscopioSessionCache();
    return cached && { ...cached, results: cached.results.map(mapCachedSearchResult) };
  });
  const ludoscopioParam = routeParams.get("ludoscopio")?.trim();
  const requestedLudoscopioPrompt = ludoscopioParam && ludoscopioParam !== "open"
    ? ludoscopioParam : routeParams.get("ludoscopioPrompt")?.trim();
  const mode = location.state?.exploreResultMode;
  const routedLudoscopio = location.state?.ludoscopioSearch as LudoscopioSearchState | undefined;
  const restored = !requestedLudoscopioPrompt && !categoryPage && mode !== "ordinary" && !routedLudoscopio
    && (mode === "semantic" || !hasLudoscopioControlParams(routeParams)) ? completedLudoscopioSession : null;
  const ludoscopioPrompt = !categoryPage && mode !== "ordinary" ? routedLudoscopio?.prompt ?? restored?.prompt ?? "" : "";
  const restoredFilters = restored?.filters;
  const theme = routedLudoscopio ? routedLudoscopio.theme
    : restoredFilters ? restoredFilters.theme : restored?.prompt.slice(0, 250).trim() || null;
  const exactTitle = routedLudoscopio ? routedLudoscopio.exactTitle : restoredFilters?.exactTitle ?? null;
  const searchParams = useMemo(() => {
    if (categoryPage?.category) return new URLSearchParams({ category_ids: String(categoryPage.category.id) });
    if (restoredFilters && !hasLudoscopioControlParams(routeParams)) return writeLudoscopioControlParams(routeParams, restoredFilters);
    return routeParams;
  }, [categoryPage, routeParams, restoredFilters]);
  useEffect(() => {
    if (!categoryPage || !routeParams.size) return;
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of routeParams) next.set(key, value);
    navigate(`/search?${next}`, { replace: true, state: { exploreResultMode: "ordinary" } });
  }, [categoryPage, routeParams, searchParams, navigate]);
  const controls = useMemo(() => parseExploreControlParams(searchParams), [searchParams]);
  const ludoscopioFilters = useMemo<LudoscopioFilters | null>(
    () => ludoscopioPrompt ? readLudoscopioControlParams(searchParams, theme, exactTitle) : null,
    [exactTitle, ludoscopioPrompt, searchParams, theme],
  );
  const requestedTextQuery = searchParams.get("q")?.trim() ?? "";
  const [queryHandoff] = useState<QueryInputHandoff | null>(() => {
    const handoff = location.state?.exploreQueryInput;
    return !categoryPage && typeof handoff?.value === "string" && handoff.value.trim() === requestedTextQuery ? handoff : null;
  });
  const [query, setQuery] = useState(queryHandoff?.value ?? requestedTextQuery);
  const queryInputRef = useRef<HTMLInputElement | null>(null);
  const queryComposingRef = useRef(false);
  useLayoutEffect(() => {
    if (!queryHandoff || !queryInputRef.current) return;
    queryInputRef.current.focus({ preventScroll: true });
    queryInputRef.current.setSelectionRange(queryHandoff.start, queryHandoff.end, queryHandoff.direction);
  }, [queryHandoff]);
  const activeCategories = useMemo(() => parsePositiveIntegerSetParam(searchParams.get("category_ids")), [searchParams]);
  const activeMechanics = useMemo(() => parsePositiveIntegerSetParam(searchParams.get("mechanic_ids")), [searchParams]);
  const [categoriesCollapsed, setCategoriesCollapsed] = useState(true);
  const [mechanicsCollapsed, setMechanicsCollapsed] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [showCovers, setShowCovers] = useContext(CoverViewContext);
  const players = ludoscopioFilters ? ludoscopioFilters.players : controls.players;
  const playerOptions = players !== null && players > 6 ? [...PLAYER_OPTIONS, players] : PLAYER_OPTIONS;
  const playtimes = useMemo(() => new Set<PlaytimeKey>(ludoscopioFilters?.playtimes ?? controls.playtimes as PlaytimeKey[]),
    [controls, ludoscopioFilters],
  );
  const complexity = useMemo<[number, number]>(
    () => ludoscopioFilters ? [ludoscopioFilters.complexityMin ?? 1, ludoscopioFilters.complexityMax ?? 5] : controls.complexity as [number, number],
    [controls, ludoscopioFilters],
  );
  const setSearchParams = useCallback((update: URLSearchParams | ((params: URLSearchParams) => URLSearchParams), options?: NavigateOptions) => {
    const next = new URLSearchParams(typeof update === "function" ? update(new URLSearchParams(searchParams)) : update);
    // These URL parameters launch a search once. Control edits must not copy them forward.
    next.delete("ludoscopio");
    next.delete("ludoscopioPrompt");
    const state = ludoscopioPrompt ? {
      exploreResultMode: "semantic",
      ludoscopioSearch: { prompt: ludoscopioPrompt, theme, exactTitle },
      ...options?.state,
    } : { exploreResultMode: "ordinary", ...options?.state };
    if (categoryPage) navigate(`/search${next.size ? `?${next}` : ""}`, { state, flushSync: options?.flushSync });
    else setRouteParams(next, { ...options, state });
  }, [categoryPage, exactTitle, ludoscopioPrompt, navigate, searchParams, setRouteParams, theme]);
  const promptRequest = useRef<AbortController | null>(null);
  const refinementRequest = useRef<AbortController | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [promptError, setPromptError] = useState<{ prompt: string; locationKey: string } | null>(null);
  const failedPrompt = pendingPrompt ? null : promptError?.locationKey === location.key
    ? promptError.prompt : location.state?.ludoscopioFailedPrompt ?? null;
  const isLudoscopio = Boolean(ludoscopioPrompt || pendingPrompt || failedPrompt);
  const selectedPlaytimeRanges = useMemo(
    () =>
      Array.from(playtimes)
        .map((playtime) => PLAYTIME_OPTIONS.find((option) => option.key === playtime)?.range)
        .filter((range): range is [number, number] => Boolean(range)),
    [playtimes],
  );
  const searchRequest = useMemo<CatalogSearchRequest>(
    () => ({
      categoryIds: Array.from(activeCategories).sort((left, right) => left - right),
      complexity,
      mechanicIds: Array.from(activeMechanics).sort((left, right) => left - right),
      players,
      playtimeRanges: selectedPlaytimeRanges,
      query,
    }),
    [activeCategories, activeMechanics, complexity, players, query, selectedPlaytimeRanges],
  );
  const { filterOptions, games, hasMore, isLoading, isLoadingMore, loadMore } = useCatalogSearchGames(
    searchRequest,
    isLudoscopio,
  );
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const categoryOptions = useMemo(() => filterOptions.categories, [filterOptions.categories]);
  const mechanicOptions = useMemo(() => filterOptions.mechanics, [filterOptions.mechanics]);
  const allCategories = useMemo(
    () => sortTaxonomyOptionsByActive(categoryOptions, activeCategories),
    [activeCategories, categoryOptions],
  );
  const allMechanics = useMemo(
    () => sortTaxonomyOptionsByActive(mechanicOptions, activeMechanics),
    [activeMechanics, mechanicOptions],
  );
  const activeCategoryOptions = useMemo(
    () => allCategories.filter((category) => activeCategories.has(category.id)),
    [activeCategories, allCategories],
  );
  const activeMechanicOptions = useMemo(
    () => allMechanics.filter((mechanic) => activeMechanics.has(mechanic.id)),
    [activeMechanics, allMechanics],
  );
  const suggestedCategories = categoryOptions.filter((category) => ludoscopioFilters?.suggestedCategoryIds.includes(category.id));
  const suggestedMechanics = mechanicOptions.filter((mechanic) => ludoscopioFilters?.suggestedMechanicIds.includes(mechanic.id));
  const updateControl = (values: Record<string, string | null>) => {
    setSearchParams(current => {
      for (const [key, value] of Object.entries(values)) {
        if (value === null) current.delete(key); else current.set(key, value);
      }
      return current;
    }, { replace: true });
  };
  const changePlayers = (value: number) => {
    const next = players === value ? null : value;
    updateControl({ players: next === null ? null : String(next) });
  };
  const changePlaytime = (value: PlaytimeKey) => {
    const next = new Set(playtimes);
    if (next.has(value)) next.delete(value); else next.add(value);
    updateControl({
      playtimes: next.size ? PLAYTIME_OPTIONS.filter(option => next.has(option.key)).map(option => option.key).join(",") : null,
      duration_min: null,
      duration_max: null,
    });
  };
  const changeComplexity = (value: number) => {
    const next: [number, number] = complexity[0] === value && complexity[1] === value ? [1, 5]
      : value < complexity[0] ? [value, complexity[1]] : value > complexity[1] ? [complexity[0], value] : [value, value];
    updateControl({ complexity_min: next[0] === 1 && next[1] === 5 ? null : String(next[0]),
      complexity_max: next[0] === 1 && next[1] === 5 ? null : String(next[1]) });
  };

  const toggleTaxonomy = (
    activeIds: Set<number>,
    value: number,
    paramName: "category_ids" | "mechanic_ids",
  ) => {
    const nextIds = new Set(activeIds);
    if (nextIds.has(value)) nextIds.delete(value); else nextIds.add(value);
    setSearchParams(
      (currentParams) => setPositiveIntegerSetParam(currentParams, paramName, nextIds),
      { replace: true },
    );
  };

  const hasCurrentResults = completedLudoscopioSession?.prompt === ludoscopioPrompt &&
    ((restored && !completedLudoscopioSession.filters && !hasLudoscopioControlParams(routeParams)) ||
      sameLudoscopioFilters(completedLudoscopioSession.filters, ludoscopioFilters));
  const needsRefinement = Boolean(ludoscopioFilters && !hasCurrentResults && !pendingPrompt && !failedPrompt);
  const refinementKey = needsRefinement ? JSON.stringify([ludoscopioPrompt, ludoscopioFilters]) : null;
  const [failedRefinement, setFailedRefinement] = useState<string | null>(null);
  const [refinementAttempt, retryRefinement] = useState(0);
  const showRefinementError = refinementKey !== null && failedRefinement === refinementKey;
  const saveLudoscopioSession = useCallback((prompt: string, session: { filters: LudoscopioFilters; results: CatalogSearchResult[] }) => {
    writeLudoscopioSessionCache(prompt, session.filters, session.results);
    setCompletedLudoscopioSession({ prompt, ...session });
  }, []);

  useEffect(() => {
    if (!refinementKey || !ludoscopioFilters) return;

    setFailedRefinement(null);
    const controller = new AbortController();
    refinementRequest.current = controller;
    const timeout = window.setTimeout(() => {
      loadLudoscopioCatalogGames({ filters: ludoscopioFilters }, controller.signal)
        .then(session => {
          if (controller.signal.aborted) return;
          saveLudoscopioSession(ludoscopioPrompt, session);
          if (!sameLudoscopioFilters(ludoscopioFilters, session.filters)) {
            setSearchParams(current => writeLudoscopioControlParams(current, session.filters), { replace: true });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailedRefinement(refinementKey);
        });
    }, 250);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
      if (refinementRequest.current === controller) refinementRequest.current = null;
    };
  }, [ludoscopioFilters, ludoscopioPrompt, refinementAttempt, refinementKey, saveLudoscopioSession, setSearchParams]);

  const results: Array<CatalogSearchResult & { canonicalPath?: string }> = isLudoscopio
    ? (hasCurrentResults ? completedLudoscopioSession?.results ?? [] : []) : games;
  const hasComplexityFilter = ludoscopioFilters
    ? ludoscopioFilters.complexityMin !== null || ludoscopioFilters.complexityMax !== null
    : complexity[0] !== 1 || complexity[1] !== 5;

  const panelFilterCount =
    (ludoscopioFilters?.durationMin != null ? 1 : 0) +
    (ludoscopioFilters?.durationMax != null ? 1 : 0) +
    activeCategories.size +
    activeMechanics.size +
    (players !== null ? 1 : 0) +
    playtimes.size +
    (hasComplexityFilter ? 1 : 0);
  const activeFilterCount = panelFilterCount +
    (query.trim() ? 1 : 0) +
    (ludoscopioPrompt || pendingPrompt || failedPrompt ? 1 : 0);
  const isLudoscopioLoading = Boolean(pendingPrompt || (needsRefinement && !showRefinementError));
  const isResultsLoading = isLudoscopio ? isLudoscopioLoading : isLoading;
  const resultCountText = `${results.length}${!isLudoscopio && hasMore ? "+" : ""} resultado${results.length !== 1 ? "s" : ""}`;

  const clearAll = () => {
    setQuery("");
    promptRequest.current?.abort();
    promptRequest.current = null;
    refinementRequest.current?.abort();
    setPendingPrompt(null);
    setPromptError(null);
    setCompletedLudoscopioSession(null);
    clearLudoscopioSessionCache();
    const nextParams = writeLudoscopioControlParams(searchParams, readLudoscopioControlParams(new URLSearchParams(), null, null));
    setSearchParams(nextParams, { replace: true, state: { exploreResultMode: "ordinary", ludoscopioSearch: null } });
  };

  const handleTextQueryChange = (value: string) => {
    setQuery(value);
    if (categoryPage && queryComposingRef.current) return;
    const input = queryInputRef.current;
    const handoff: QueryInputHandoff | undefined = categoryPage && input === document.activeElement ? {
      value, start: input.selectionStart ?? value.length, end: input.selectionEnd ?? value.length,
      direction: input.selectionDirection ?? "none",
    } : undefined;
    setSearchParams((currentParams) => {
      const nextParams = new URLSearchParams(currentParams);
      const nextQuery = value.trim();
      if (nextQuery) nextParams.set("q", nextQuery);
      else nextParams.delete("q");
      return nextParams;
    }, handoff ? { state: { exploreQueryInput: handoff }, flushSync: true } : { replace: true });
  };

  const handleLudoscopioSearch = useCallback(async (value: string, fromUrl = false) => {
    const prompt = value.trim();
    if (!prompt) return;
    if (categoryPage) {
      clearLudoscopioSessionCache();
      navigate(`/search?${new URLSearchParams({ ludoscopio: prompt })}`);
      return;
    }

    promptRequest.current?.abort();
    refinementRequest.current?.abort();
    const controller = new AbortController();
    promptRequest.current = controller;
    setPendingPrompt(prompt);
    setPromptError(null);
    try {
      const session = await loadLudoscopioCatalogGames({ prompt }, controller.signal);
      if (controller.signal.aborted) return;
      saveLudoscopioSession(prompt, session);
      setQuery(session.filters.query ?? "");
      setSearchParams(
        (currentParams) => writeLudoscopioControlParams(currentParams, session.filters),
        { replace: true, state: {
          exploreResultMode: "semantic",
          ludoscopioSearch: { prompt, theme: session.filters.theme, exactTitle: session.filters.exactTitle },
        } },
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      if (fromUrl) {
        setSearchParams(searchParams, { replace: true, state: { ludoscopioFailedPrompt: prompt } });
      } else {
        setPromptError({ prompt, locationKey: location.key });
      }
      throw error;
    } finally {
      if (promptRequest.current === controller) {
        promptRequest.current = null;
        setPendingPrompt(null);
      }
    }
  }, [categoryPage, location.key, navigate, saveLudoscopioSession, searchParams, setSearchParams]);

  const updateLudoscopioSearch = (values: Partial<Pick<LudoscopioSearchState, "theme" | "exactTitle">>) => {
    setSearchParams(new URLSearchParams(searchParams), { replace: true, state: {
      ludoscopioSearch: { prompt: ludoscopioPrompt, theme, exactTitle, ...values },
    } });
  };

  useEffect(() => {
    setQuery(current => current.trim() === requestedTextQuery ? current : requestedTextQuery);
  }, [requestedTextQuery]);

  useEffect(() => () => {
    if (!promptRequest.current) return;
    promptRequest.current.abort();
    promptRequest.current = null;
    setPendingPrompt(null);
  }, [location.key]);

  useEffect(() => {
    if (requestedLudoscopioPrompt) void handleLudoscopioSearch(requestedLudoscopioPrompt, true).catch(() => {});
  }, [handleLudoscopioSearch, requestedLudoscopioPrompt]);

  useEffect(() => {
    if (isLudoscopio || !hasMore || isResultsLoading) return;

    const target = loadMoreRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: "480px 0px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, isLudoscopio, isResultsLoading, loadMore]);

  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <SiteHeader
        contextBar={
          <SearchContextBar radarActive={showExploreTabs ? isLudoscopio : undefined}>
            <span className="text-neutral-400 text-sm">
              {isResultsLoading ? "· Cargando" : `· ${resultCountText}`}
            </span>
            {activeFilterCount > 0 && (
              <button
                onClick={clearAll}
                className="flex min-h-8 items-center gap-1 text-xs text-neutral-400 transition-colors hover:text-fuchsia-300"
              >
                <X className="w-3 h-3" />
                Borrar filtros ({activeFilterCount})
              </button>
            )}
          </SearchContextBar>
        }
      />

      <main className="grid w-full gap-4 px-4 py-4 sm:px-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-8 lg:px-8 lg:py-8 xl:px-14">
        {/* Filters sidebar */}
        <aside className="h-fit min-w-0 space-y-2 lg:space-y-5 lg:border-r lg:border-white/10 lg:pr-7">
          {/* Search box */}
          <div>
            <label htmlFor="catalog-search" className="mb-2 block text-sm font-semibold text-neutral-200 max-lg:sr-only">Buscar</label>
            <div className="flex min-h-11 items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 transition-colors focus-within:border-fuchsia-400 focus-within:ring-2 focus-within:ring-fuchsia-500/20">
              <SearchIcon className="w-4 h-4 text-neutral-500 flex-none" />
              <input
                type="text"
                id="catalog-search"
                ref={queryInputRef}
                value={query}
                maxLength={isLudoscopio ? 500 : undefined}
                onChange={(e) => handleTextQueryChange(e.target.value)}
                onCompositionStart={() => { queryComposingRef.current = true; }}
                onCompositionEnd={(event) => {
                  queryComposingRef.current = false;
                  if (categoryPage) handleTextQueryChange(event.currentTarget.value);
                }}
                placeholder="Nombre, temática, mecánica…"
                className="w-full min-w-0 bg-transparent text-base text-white placeholder:text-neutral-400 outline-none sm:text-sm"
              />
              {query && (
                <button aria-label="Limpiar filtro de búsqueda" onClick={() => handleTextQueryChange("")} className="text-neutral-400 hover:text-white transition-colors">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1 lg:gap-y-3">
            <LudoscopioCallout />
            {!isLudoscopio && (
              <div role="group" aria-label="Vista de resultados" className="flex items-center gap-0.5 lg:w-full lg:gap-1">
                {[
                  { label: "Vista detallada", icon: List, covers: false },
                  { label: "Vista de portadas", icon: LayoutGrid, covers: true },
                ].map(({ label, icon: Icon, covers }) => (
                  <button
                    key={label}
                    type="button"
                    title={label}
                    aria-label={label}
                    aria-pressed={showCovers === covers}
                    onClick={() => setShowCovers(covers)}
                    className="inline-flex size-10 items-center justify-center gap-2 rounded-full text-sm font-semibold text-neutral-400 hover:text-white aria-pressed:bg-fuchsia-500/20 aria-pressed:text-fuchsia-300 lg:flex-1"
                  >
                    <Icon aria-hidden="true" className="size-5" />
                    <span className="hidden lg:inline">{covers ? "Portadas" : "Detalles"}</span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              aria-label="Filtros"
              aria-describedby={panelFilterCount > 0 ? "filter-count" : undefined}
              aria-controls="catalog-filters"
              aria-expanded={mobileFiltersOpen}
              onClick={() => setMobileFiltersOpen((open) => !open)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-neutral-800 bg-neutral-900 px-3 text-sm font-semibold text-neutral-100 aria-expanded:border-fuchsia-400 aria-expanded:text-fuchsia-200 lg:hidden"
            >
              <SlidersHorizontal aria-hidden="true" className="size-4" />
              Filtros
              {panelFilterCount > 0 && (
                <span id="filter-count" className="rounded-full bg-fuchsia-300 px-1.5 text-xs font-bold text-neutral-950">
                  {panelFilterCount}<span className="sr-only">{panelFilterCount === 1 ? " filtro activo" : " filtros activos"}</span>
                </span>
              )}
              <ChevronDown aria-hidden="true" className={`size-4 max-[390px]:hidden ${mobileFiltersOpen ? "rotate-180" : ""}`} />
            </button>
          </div>

          <div id="catalog-filters" className={`space-y-5 ${mobileFiltersOpen ? "block" : "hidden lg:block"}`}>
            {/* Player count */}
            <div>
              <p className="mb-2 text-sm font-semibold text-neutral-200">Jugadores</p>
              <div className="flex gap-1.5 flex-wrap">
                {playerOptions.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={players === n}
                    onClick={() => changePlayers(n)}
                    className={`size-10 rounded-xl border text-sm transition-colors ${
                      players === n
                        ? "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40"
                        : "bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white hover:border-neutral-700"
                    }`}
                  >
                    {n === 6 && !isLudoscopio ? "6+" : n}
                  </button>
                ))}
              </div>
            </div>

            {/* Playtime */}
            <div>
              <p className="mb-2 text-sm font-semibold text-neutral-200">Duración</p>
              <div className="flex flex-wrap gap-1.5">
                {PLAYTIME_OPTIONS.map((opt) => (
                  <Toggle
                    key={opt.key}
                    label={opt.label}
                    active={playtimes.has(opt.key)}
                    onClick={() => changePlaytime(opt.key)}
                  />
                ))}
                {ludoscopioFilters?.durationMin != null && (
                  <Toggle label={`Mínimo ${ludoscopioFilters.durationMin} min`} active removable onClick={() => updateControl({ duration_min: null })} />
                )}
                {ludoscopioFilters?.durationMax != null && (
                  <Toggle label={`Máximo ${ludoscopioFilters.durationMax} min`} active removable onClick={() => updateControl({ duration_max: null })} />
                )}
              </div>
            </div>

            {/* Complexity */}
            <div>
              <p className="mb-2 text-sm font-semibold text-neutral-200">
                Complejidad
                <span className="ml-2 text-fuchsia-400 normal-case tracking-normal">
                  {complexity[0]} – {complexity[1]}
                </span>
              </p>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => {
                  const inRange = n >= complexity[0] && n <= complexity[1];
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={inRange}
                      onClick={() => changeComplexity(n)}
                      className={`flex-1 py-1.5 rounded-md text-sm border transition-colors ${
                        inRange
                          ? "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40"
                          : "bg-neutral-900 text-neutral-500 border-neutral-800 hover:text-white"
                      }`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-neutral-400 mt-1.5">Toca un valor para fijar, o dos para definir un rango.</p>
              {ludoscopioFilters && hasComplexityFilter && (
                <button
                  type="button"
                  onClick={() => updateControl({ complexity_min: null, complexity_max: null })}
                  className="mt-1 text-xs text-fuchsia-300 hover:text-fuchsia-200"
                >
                  Quitar filtro de complejidad
                </button>
              )}
            </div>

            {/* Categories */}
            <div>
              <button
                type="button"
                aria-expanded={!categoriesCollapsed}
                aria-label={categoriesCollapsed ? "Expandir categorías" : "Colapsar categorías"}
                aria-controls="category-filter-options"
                onClick={() => setCategoriesCollapsed((collapsed) => !collapsed)}
                className="mb-2 flex w-full items-center justify-between rounded-lg border border-neutral-800 bg-neutral-900/60 px-3 py-2 text-left text-xs uppercase tracking-wider text-neutral-400 transition-colors hover:border-neutral-700 hover:bg-neutral-900 hover:text-neutral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500/50"
              >
                <span className="min-w-0">
                  Categorías
                  {activeCategories.size > 0 && (
                    <span className="ml-2 text-fuchsia-400 normal-case tracking-normal">{activeCategories.size} activas</span>
                  )}
                </span>
                <span className="ml-3 inline-flex flex-none items-center gap-1.5 rounded-md border border-neutral-700 bg-neutral-950 px-2 py-1 text-[11px] font-medium normal-case tracking-normal text-neutral-300">
                  {categoriesCollapsed ? "Expandir" : "Colapsar"}
                  {categoriesCollapsed ? (
                    <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                </span>
              </button>
              {!categoriesCollapsed && (
                <div id="category-filter-options" className="flex flex-wrap gap-1.5">
                  {allCategories.map((category) => (
                    <Toggle
                      key={category.id}
                      label={t(category.name)}
                      active={activeCategories.has(category.id)}
                      onClick={() =>
                        toggleTaxonomy(activeCategories, category.id, "category_ids")
                      }
                      removable
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Mechanics */}
            <div>
              <button
                type="button"
                aria-expanded={!mechanicsCollapsed}
                aria-label={mechanicsCollapsed ? "Expandir mecánicas" : "Colapsar mecánicas"}
                aria-controls="mechanic-filter-options"
                onClick={() => setMechanicsCollapsed((collapsed) => !collapsed)}
                className="mb-2 flex w-full items-center justify-between rounded-lg border border-neutral-800 bg-neutral-900/60 px-3 py-2 text-left text-xs uppercase tracking-wider text-neutral-400 transition-colors hover:border-neutral-700 hover:bg-neutral-900 hover:text-neutral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500/50"
              >
                <span className="min-w-0">
                  Mecánicas
                  {activeMechanics.size > 0 && (
                    <span className="ml-2 text-fuchsia-400 normal-case tracking-normal">{activeMechanics.size} activas</span>
                  )}
                </span>
                <span className="ml-3 inline-flex flex-none items-center gap-1.5 rounded-md border border-neutral-700 bg-neutral-950 px-2 py-1 text-[11px] font-medium normal-case tracking-normal text-neutral-300">
                  {mechanicsCollapsed ? "Expandir" : "Colapsar"}
                  {mechanicsCollapsed ? (
                    <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                </span>
              </button>
              {!mechanicsCollapsed && (
                <div id="mechanic-filter-options" className="flex flex-wrap gap-1.5">
                  {allMechanics.map((mechanic) => (
                    <Toggle
                      key={mechanic.id}
                      label={t(mechanic.name)}
                      active={activeMechanics.has(mechanic.id)}
                      onClick={() =>
                        toggleTaxonomy(activeMechanics, mechanic.id, "mechanic_ids")
                      }
                      removable
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Results */}
        <section className="min-w-0">
          {categoryPage && <div hidden className="hidden">
            <h1 className="text-2xl font-bold md:text-3xl">{catalogSeoMetadata(categoryPage).heading}</h1>
            <p className="mt-3 max-w-3xl text-neutral-300">{catalogSeoMetadata(categoryPage).description}</p>
            <ul>
              {categoryPage.items?.map(game => <li key={game.id}>
                <Link to={game.canonicalPath}>{game.name}</Link>
              </li>)}
            </ul>
            <CatalogPagination model={categoryPage} />
          </div>}
          {(activeCategoryOptions.length > 0 || activeMechanicOptions.length > 0) && (
            <div
              aria-label="Filtros de categoría y mecánica activos"
              className="mb-5 rounded-lg border border-neutral-800 bg-neutral-950 px-4 py-3"
            >
              <p className="mb-2 text-xs uppercase tracking-wider text-neutral-500">Filtros activos</p>
              <div className="flex flex-wrap gap-1.5">
                {activeCategoryOptions.map((category) => (
                  <Toggle
                    key={`active-category-${category.id}`}
                    label={t(category.name)}
                    active
                    onClick={() =>
                      toggleTaxonomy(activeCategories, category.id, "category_ids")
                    }
                    removable
                  />
                ))}
                {activeMechanicOptions.map((mechanic) => (
                  <Toggle
                    key={`active-mechanic-${mechanic.id}`}
                    label={t(mechanic.name)}
                    active
                    onClick={() =>
                      toggleTaxonomy(activeMechanics, mechanic.id, "mechanic_ids")
                    }
                    removable
                  />
                ))}
              </div>
            </div>
          )}
          {ludoscopioPrompt && (
            <div className="mb-5 rounded-lg border border-fuchsia-500/20 bg-neutral-950 px-4 py-3">
              <div className="flex items-start gap-3">
                <SearchIcon className="mt-0.5 h-4 w-4 flex-none text-fuchsia-300" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs uppercase tracking-wider text-neutral-500">Ludo Radar</p>
                  <p className="mt-1 break-words text-sm text-neutral-200">Resultados para “{ludoscopioPrompt}”</p>
                  <ThemeFilter key={theme ?? ""} value={theme} onChange={(value) => updateLudoscopioSearch({ theme: value })} />
                  {exactTitle && (
                    <div className="mt-2">
                      <Toggle label={`Título exacto · ${exactTitle}`} active removable onClick={() => updateLudoscopioSearch({ exactTitle: null })} />
                    </div>
                  )}
                  {!pendingPrompt && !failedPrompt && (suggestedCategories.length > 0 || suggestedMechanics.length > 0) && (
                    <div role="group" aria-labelledby="ludoscopio-suggested-label" className="mt-3">
                      <p id="ludoscopio-suggested-label" className="mb-2 text-xs uppercase tracking-wider text-neutral-500">
                        Filtros sugeridos
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {suggestedCategories.map((category) => (
                          <Toggle
                            key={`suggested-category-${category.id}`}
                            label={t(category.name)}
                            active={activeCategories.has(category.id)}
                            onClick={() => toggleTaxonomy(activeCategories, category.id, "category_ids")}
                          />
                        ))}
                        {suggestedMechanics.map((mechanic) => (
                          <Toggle
                            key={`suggested-mechanic-${mechanic.id}`}
                            label={t(mechanic.name)}
                            active={activeMechanics.has(mechanic.id)}
                            onClick={() => toggleTaxonomy(activeMechanics, mechanic.id, "mechanic_ids")}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          {failedPrompt || showRefinementError ? (
            <div role="alert" className="rounded-lg border border-neutral-800 bg-neutral-950 px-4 py-3">
              <p className="text-sm text-red-300">No se pudo consultar Ludo Radar.</p>
              <button
                type="button"
                className="mt-2 text-sm text-fuchsia-300 hover:text-fuchsia-200"
                onClick={() => failedPrompt
                  ? void handleLudoscopioSearch(failedPrompt).catch(() => {})
                  : retryRefinement(attempt => attempt + 1)}
              >
                Reintentar
              </button>
            </div>
          ) : isResultsLoading ? (
            <div className="flex flex-col items-center justify-center py-24 gap-3 border border-dashed border-neutral-800 rounded-xl">
              <Dices className="w-10 h-10 text-neutral-700" />
              <p className="text-neutral-500 text-sm">{isLudoscopioLoading ? "Consultando Ludo Radar..." : "Cargando catálogo..."}</p>
            </div>
          ) : results.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 gap-3 border border-dashed border-neutral-800 rounded-xl">
              <Dices className="w-10 h-10 text-neutral-700" />
              <p className="text-neutral-500 text-sm">Ningún juego coincide con estos filtros.</p>
              <button onClick={clearAll} className="text-fuchsia-400 hover:text-fuchsia-300 text-sm transition-colors">
                Borrar todos los filtros
              </button>
            </div>
          ) : (
            <>
              <div aria-label="Resultados de juegos" className={isLudoscopio ? DISCOVERY_RESULT_LIST_CLASS : showCovers ? COVER_GRID_CLASS : SEARCH_RESULT_GRID_CLASS}>
                {results.map((game) => (
                  <SearchResultCard
                    key={game.id}
                    game={game}
                    description={isLudoscopio ? game.shortDescription : undefined}
                    variant={isLudoscopio ? "discovery" : showCovers ? "cover" : "search"}
                  />
                ))}
              </div>
              {!isLudoscopio && (
                <div
                  ref={loadMoreRef}
                  aria-live="polite"
                  className="flex min-h-16 items-center justify-center py-8 text-sm text-neutral-500"
                >
                  {isLoadingMore ? (
                    <span>Cargando más juegos...</span>
                  ) : hasMore ? (
                    <span className="sr-only">Cargar más resultados</span>
                  ) : (
                    <span>No hay más resultados.</span>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
