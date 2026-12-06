import { useCallback, useEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";
import { ArrowLeft, Plus, Search, Shuffle, X } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { fetchDiscovery, fetchItem, fetchPopularDiscoveryGames, fetchSearchResults, type DiscoveryMode, type DiscoverySource } from "../api/catalog";
import { mapApiItemToGame, mapApiItemToSearchResult, type CatalogSearchResult } from "../data/catalog";
import type { Game } from "../data/games";
import { appendUniqueCatalogResults, hasMoreCatalogResults } from "../utils/catalogSearch.js";
import { discoveryPath, RADAR_PATH, readDiscoveryIds } from "../utils/discoveryRoutes";
import { HOME_SEARCH_DEBOUNCE_MS, HOME_SEARCH_LIMIT, homeSearchQuery } from "../utils/homeSearch.js";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { RelatedRow, type RelatedRowPosition } from "./RelatedRow";
import { DISCOVERY_RESULT_LIST_CLASS, SearchResultCard } from "./SearchResultCard";

const textLink = "inline-flex min-h-10 items-center gap-2 text-sm text-fuchsia-300 hover:underline";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-fuchsia-500 px-4 py-2 font-medium text-white hover:bg-fuchsia-400 disabled:opacity-50";
type Result = CatalogSearchResult & { sources: DiscoverySource[] };

function Cover({ game }: { game: Game }) {
  return game.image ? <ImageWithFallback src={game.image} alt="" className="size-10 shrink-0 rounded object-contain" /> : null;
}

function GameNameMatches({ query, chosen, onChoose }: {
  query: string;
  chosen: Game[];
  onChoose: (game: Game) => void;
}) {
  const [games, setGames] = useState<Game[]>();
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const nextOffset = useRef<number | null>(0);
  const request = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const loadPage = useCallback(async () => {
    const offset = nextOffset.current;
    if (offset === null || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus("loading");
    try {
      const items = await fetchSearchResults({ query, limit: HOME_SEARCH_LIMIT, offset }, controller.signal);
      if (controller.signal.aborted) return;
      const page = items.map(item => mapApiItemToGame(item));
      nextOffset.current = hasMoreCatalogResults(items.length, HOME_SEARCH_LIMIT) ? offset + items.length : null;
      setGames(current => appendUniqueCatalogResults(current, page));
      setStatus("ready");
    } catch {
      if (!controller.signal.aborted) setStatus("error");
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [query]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadPage(), HOME_SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      request.current?.abort();
      request.current = null;
    };
  }, [loadPage]);

  useEffect(() => {
    const root = listRef.current;
    const end = endRef.current;
    if (status !== "ready" || nextOffset.current === null || !root || !end || typeof IntersectionObserver === "undefined") return;
    let active = true;
    const observer = new IntersectionObserver(entries => {
      if (!active || !entries.some(entry => entry.isIntersecting)) return;
      active = false;
      observer.disconnect();
      void loadPage();
    }, { root, rootMargin: "0px 0px 48px" });
    observer.observe(end);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [games, loadPage, status]);

  return <div className="mt-2" aria-live="polite">
    {games && (games.length ? <div ref={listRef} role="region" aria-label="Coincidencias por nombre" tabIndex={0}
      className="max-h-64 overflow-y-auto focus-visible:outline-2 focus-visible:outline-fuchsia-400">
      {games.map(game => {
        const included = chosen.some(seed => seed.id === game.id);
        return <button type="button" key={game.id} disabled={included} aria-label={`${included ? "Ya elegiste" : "Elegir"} ${game.name}`}
          onClick={() => onChoose(game)}
          className="flex min-h-11 w-full items-center gap-3 border-b border-neutral-800 py-2 text-left hover:bg-neutral-900 disabled:opacity-50">
          <Cover game={game} /><span className="min-w-0 flex-1">{game.name}{game.isExpansion && <small className="ml-2 text-neutral-400">Expansión</small>}</span>
          {included ? <small>Elegido</small> : <Plus aria-hidden="true" className="size-4 text-fuchsia-300" />}
        </button>;
      })}
      <div ref={endRef} aria-hidden="true" className="h-px" />
    </div> : <p className="text-sm text-neutral-400">No encontramos juegos con ese nombre.</p>)}
    {status === "loading" && <p className="text-sm text-neutral-400">{games ? "Buscando más juegos…" : "Buscando juegos…"}</p>}
    {status === "error" && <div role="alert" className="text-sm text-neutral-300">
      {games ? "No se pudieron cargar más juegos." : "No se pudo buscar el juego."}{" "}
      <button type="button" onClick={() => void loadPage()} className={textLink}>Reintentar</button>
    </div>}
  </div>;
}

function GamePicker({ chosen, onChoose, inputRef, input, query, onInputChange }: {
  chosen: Game[];
  onChoose: (game: Game) => void;
  inputRef: RefObject<HTMLInputElement>;
  input: string;
  query: string;
  onInputChange: (value: string) => void;
}) {
  return (
    <div>
      <label htmlFor="discovery-game" className="text-sm text-neutral-300">Buscar un juego por nombre</label>
      <div className="mt-2 flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-3 focus-within:border-fuchsia-400">
        <Search aria-hidden="true" className="size-4 shrink-0 text-neutral-400" />
        <input ref={inputRef} id="discovery-game" type="search" autoComplete="off" placeholder="Escribe al menos dos letras" value={input}
          onChange={e => onInputChange(e.target.value)} className="min-h-11 w-full min-w-0 bg-transparent text-white outline-none" />
      </div>
      {query && <GameNameMatches key={query} query={query} chosen={chosen} onChoose={onChoose} />}
    </div>
  );
}

function SeedChips({ seeds, onRemove }: { seeds: Game[]; onRemove?: (id: number) => void }) {
  return <ul className="flex flex-wrap gap-2">{seeds.map(seed => (
    <li key={seed.id} className="inline-flex max-w-full items-center gap-2 rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm">
      <Cover game={seed} /><span className="break-words">{seed.name}</span>
      {onRemove && <button type="button" aria-label={`Quitar ${seed.name}`} onClick={() => onRemove(seed.id)} className="grid min-h-10 min-w-10 place-items-center text-neutral-300"><X className="size-4" /></button>}
    </li>
  ))}</ul>;
}

function DiscoveryContent({ mode, ids, results, popularGames, popularPosition }: {
  mode: DiscoveryMode;
  ids: number[];
  results: boolean;
  popularGames?: Game[];
  popularPosition: MutableRefObject<RelatedRowPosition>;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const carried = location.state?.radarSeeds as Game[] | undefined;
  const [seeds, setSeeds] = useState<Game[]>(() => !results && Array.isArray(carried) && ids.length === carried.length &&
    ids.every((id, i) => carried[i]?.id === id && typeof carried[i]?.name === "string") ? carried : []);
  const [matches, setMatches] = useState<Result[]>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loadedEditor] = useState(!results && seeds.length === ids.length);
  const idsKey = ids.join(",");
  useEffect(() => {
    if (loadedEditor) return;
    const requested = idsKey.split(",").map(Number);
    const controller = new AbortController();
    setError(false);
    async function load() {
      if (results) {
        const data = await fetchDiscovery(mode, requested, controller.signal);
        if (controller.signal.aborted) return;
        setSeeds(data.seeds.map(item => mapApiItemToGame(item)));
        setMatches(data.results.map(item => ({ ...mapApiItemToSearchResult(item), sources: item.sources })));
      } else {
        const data = await Promise.all(requested.map(id => fetchItem(id, controller.signal)));
        if (controller.signal.aborted) return;
        if (data.some(item => !item.has_approved_listing)) throw new Error("Unavailable game");
        setSeeds(data.map(item => mapApiItemToGame(item)));
      }
    }
    load().catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [mode, idsKey, results, attempt, loadedEditor]);
  const mix = mode === "mix";
  const pickerInput = useRef<HTMLInputElement>(null);
  const [nameInput, setNameInput] = useState("");
  const nameQuery = homeSearchQuery(nameInput);
  const select = (next: Game[]) => {
    navigate(discoveryPath(mode, next.map(seed => seed.id), !mix), { replace: mix, state: { radarSeeds: next } });
  };
  const canChoose = seeds.length < (mix ? 3 : 1);
  const restorePopularFocus = (element: HTMLElement | null) => {
    if (!element || popularPosition.current.focusIndex === null) return;
    popularPosition.current.focusIndex = null;
    element.focus();
  };
  const choose = (game: Game) => {
    if (!canChoose || ids.includes(game.id)) return;
    setNameInput("");
    select([...seeds, game]);
  };
  if (error) return <div role="alert" className="space-y-2"><p>No pudimos consultar los juegos seleccionados.</p>
    <button type="button" className={textLink} onClick={() => setAttempt(i => i + 1)}>Reintentar</button>
    <Link className={textLink + " ml-4"} to={discoveryPath(mode)}>Elegir otros juegos</Link></div>;
  if ((!results && seeds.length !== ids.length) || (results && !matches)) return <p role="status" className="text-neutral-300">Consultando juegos…</p>;
  if (!results) return <>
    <h1 className="mt-3 text-3xl font-bold">{mix ? "La Mezcladora" : "Si te gustó…"}</h1>
    <p className="mt-2 text-neutral-300">{mix ? "Elige dos o tres juegos para descubrir cuáles combinan sus mecánicas." : "Elige un juego que te guste para encontrar otros con rasgos en común."}</p>
    <div className="mt-6 max-w-2xl space-y-4">
      {canChoose && <GamePicker chosen={seeds} onChoose={choose} inputRef={pickerInput}
        input={nameInput} query={nameQuery} onInputChange={setNameInput} />}
      {seeds.length > 0 && <SeedChips seeds={seeds} onRemove={id => select(seeds.filter(seed => seed.id !== id))} />}
      {mix && <button ref={canChoose ? undefined : restorePopularFocus} type="button" disabled={seeds.length < 2} className={primary}
        onClick={() => navigate(discoveryPath(mode, ids, true), { state: { radarSeeds: seeds } })}>
        <Shuffle className="size-4" aria-hidden="true" /> Encontrar la mezcla
      </button>}
    </div>
    {canChoose && !nameQuery && !!popularGames?.length && <section className="mt-6">
      <h2 className="mb-3 text-xl font-semibold">Juegos populares</h2>
      <RelatedRow games={popularGames} selection={{ chosenIds: ids, onChoose: choose, position: popularPosition, fallbackFocus: pickerInput }} />
    </section>}
  </>;
  return <>
    <h1 ref={mix ? undefined : restorePopularFocus} tabIndex={mix ? undefined : -1} className="mt-3 text-3xl font-bold">
      {mix ? "Resultados de tu mezcla" : `Si te gustó ${seeds[0]?.name}…`}
    </h1>
    <div className="my-5 flex flex-wrap items-center justify-between gap-3">
      <SeedChips seeds={seeds} />
      <div className="flex flex-wrap gap-4">
        <Link className={textLink} state={{ radarSeeds: mix ? seeds : [] }} to={discoveryPath(mode, mix ? ids : [])}>{mix ? "Editar mezcla" : "Cambiar juego"}</Link>
        {!mix && <Link className={textLink} state={{ radarSeeds: seeds }} to={discoveryPath("mix", ids)}><Shuffle className="size-4" />Mezclar con otro juego</Link>}
      </div>
    </div>
    {matches?.length ? <div className={DISCOVERY_RESULT_LIST_CLASS} aria-label="Recomendaciones">
      {matches.map(game => <SearchResultCard key={game.id} game={game} description={game.shortDescription} variant="discovery">
        {mix && <p className="mt-2 text-sm font-medium text-fuchsia-300">Combina {game.sources.length} de {seeds.length} juegos</p>}
        <ul className="mt-2 space-y-1 text-sm text-neutral-300">
          {game.sources.map(source => <li key={source.seed_id}><strong>De {seeds.find(seed => seed.id === Number(source.seed_id))?.name}</strong>
            {" · "}{source.traits.map(trait => trait.name).join(", ")}</li>)}
        </ul>
      </SearchResultCard>)}
    </div> : <p className="text-neutral-300">{mix ? "No encontramos una combinación de mecánicas para esta mezcla. Prueba con otro juego." : "No encontramos otros juegos con rasgos en común."}</p>}
  </>;
}

export function GameDiscovery({ mode }: { mode: DiscoveryMode }) {
  const [params] = useSearchParams();
  const ids = readDiscoveryIds(params.get("ids"), mode);
  const results = params.get("ver") === "resultados" || (mode === "similar" && ids?.length === 1);
  const valid = ids !== null && (!results || ids.length >= (mode === "mix" ? 2 : 1));
  const canShowPopular = ids !== null && !results && ids.length < (mode === "mix" ? 3 : 1);
  const [popularGames, setPopularGames] = useState<Game[]>();
  const popularPosition = useRef<RelatedRowPosition>({ left: 0, focusIndex: null });
  useEffect(() => {
    if (!canShowPopular || popularGames !== undefined) return;
    const controller = new AbortController();
    fetchPopularDiscoveryGames(controller.signal)
      .then(items => {
        if (!controller.signal.aborted) setPopularGames(items.map(item => mapApiItemToGame(item)));
      })
      .catch(() => {
        if (!controller.signal.aborted) setPopularGames([]);
      });
    return () => controller.abort();
  }, [canShowPopular, popularGames]);

  return <>
    <Link to={RADAR_PATH} className={textLink}><ArrowLeft aria-hidden="true" className="size-4" /> Volver a Ludo Radar</Link>
    {valid && ids ? <DiscoveryContent key={`${mode}/${ids.join(",")}/${results}`} mode={mode} ids={ids} results={results}
      popularGames={popularGames} popularPosition={popularPosition} /> :
      <div role="alert"><p>La selección del enlace no es válida.</p><Link className={textLink} to={discoveryPath(mode)}>Elegir juegos</Link></div>}
  </>;
}
