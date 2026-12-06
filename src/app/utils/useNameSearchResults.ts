import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { fetchSearchResults } from "../api/catalog";
import { mapApiItemToGame } from "../data/catalog";
import type { Game } from "../data/games";
import { appendUniqueCatalogResults, hasMoreCatalogResults } from "./catalogSearch.js";
import { HOME_SEARCH_DEBOUNCE_MS, HOME_SEARCH_LIMIT } from "./homeSearch.js";

const VISIBLE_NAME_SEARCH_ROWS = 10;

// Mount this hook in a list component keyed by its trimmed query.
export function useNameSearchResults(query: string) {
  const [games, setGames] = useState<Game[]>();
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const nextOffset = useRef<number | null>(0);
  const request = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const needsRowLimit = (games?.length ?? 0) > VISIBLE_NAME_SEARCH_ROWS;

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

  useLayoutEffect(() => {
    const list = listRef.current;
    const firstRow = list?.children[0];
    const lastRow = list?.children[VISIBLE_NAME_SEARCH_ROWS - 1];
    if (!needsRowLimit || !list || !firstRow || !lastRow) return;
    const measureRows = () => {
      const height = lastRow.getBoundingClientRect().bottom - firstRow.getBoundingClientRect().top;
      list.style.setProperty("--name-search-list-height", `${height}px`);
    };
    list.style.scrollbarGutter = "stable";
    measureRows();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measureRows);
    for (let index = 0; index < VISIBLE_NAME_SEARCH_ROWS; index++) observer.observe(list.children[index]);
    return () => observer.disconnect();
  }, [needsRowLimit]);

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

  return { games, status, listRef, endRef, retry: loadPage };
}
