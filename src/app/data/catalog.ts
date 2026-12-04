import {
  fetchCatalogFilterOptions,
  fetchFrontPage,
  fetchItem,
  fetchItemExpansions,
  fetchItems,
  fetchItemSummaries,
  fetchLudoscopioItems,
  fetchRelatedItems,
  fetchSearchResults,
  fetchSemanticItems,
  type ApiFrontPageRow,
  type ApiItem,
  type ApiItemReference,
  type ApiItemSummary,
  type ApiOffer,
  type ApiSearchResultItem,
  type ApiTaxonomyEntry,
  type LudoscopioInput,
} from "../api/catalog";
import { isExpansionItem, positiveInteger } from "../utils/expansionDisplay.js";
import { parseHomepageCount } from "../utils/homePrerender.js";
import { withLudoscopioSuggestionDefaults } from "../utils/ludoscopioFilters.js";
import { formatStorePrice } from "../utils/priceFormat.js";
import { storeDisplayName, storeOfferUrl } from "../utils/storeLinks.js";
import { storeAvailabilityRank, storeAvailabilityState } from "../utils/storeAvailability.js";
import { tiktokTutorialFromUrl, youtubeIdFromUrl } from "../utils/tutorialLinks.js";
import {
  type Game,
  type GameDetail,
  type GameReference,
  type GameTaxonomyEntry,
  type StoreEntry,
} from "./games";

export interface CatalogRow {
  categoryId: number;
  categoryName: string;
  categoryType: string;
  title: string;
  games: Game[];
}

export interface HomepageStats {
  catalogProductCount?: number;
  trackedStoreCount?: number;
}

type CatalogGameStats = Pick<GameDetail, "players" | "playTime" | "complexity">;

export interface CatalogGameSummary extends Game, CatalogGameStats {
  rating: number;
  categories: string[];
  categoryEntries: GameTaxonomyEntry[];
  mechanics: string[];
  mechanicEntries: GameTaxonomyEntry[];
}

export type CatalogSearchResult = Game & CatalogGameStats;

type CachedCatalogSearchResult = Game & Partial<CatalogGameStats> & {
  minPlayers?: number | null;
  maxPlayers?: number | null;
  minMinutes?: number | null;
  maxMinutes?: number | null;
};

export interface CatalogFilterOptions {
  categories: GameTaxonomyEntry[];
  mechanics: GameTaxonomyEntry[];
}

type ApiCatalogGameBase = Pick<
  ApiItem,
  | "id"
  | "canonical_name"
  | "canonical_name_es"
  | "image_url"
  | "image_url_es"
> &
  Partial<
    Pick<
      ApiItem,
      | "item_type"
      | "parent_item_id"
      | "is_expansion"
    >
  > & {
  categories?: ApiTaxonomyEntry[];
  families?: ApiTaxonomyEntry[];
  mechanics?: ApiTaxonomyEntry[];
};

type ApiCatalogGameStats = Pick<ApiItem, "min_players" | "max_players" | "min_minutes" | "max_minutes" | "complexity">;

export function gamesFromRows(rows: CatalogRow[]): Game[] {
  const gamesById = new Map<number, Game>();

  for (const row of rows) {
    for (const game of row.games) {
      if (!gamesById.has(game.id)) gamesById.set(game.id, game);
    }
  }

  return Array.from(gamesById.values());
}

export async function loadFrontPage(): Promise<{ rows: CatalogRow[]; stats?: HomepageStats }> {
  try {
    const { data, meta } = await fetchFrontPage();
    const rows = data
      .map(mapFrontPageRow)
      .filter((row) => row.games.length > 0);
    return {
      rows,
      stats: {
        catalogProductCount: parseHomepageCount(meta?.catalog_product_count),
        trackedStoreCount: parseHomepageCount(meta?.tracked_store_count),
      },
    };
  } catch {
    return { rows: [] };
  }
}

export async function loadGames(): Promise<Game[]> {
  return gamesFromRows((await loadFrontPage()).rows);
}

export async function loadCatalogGameSummaries(query?: Parameters<typeof fetchItemSummaries>[0]): Promise<CatalogGameSummary[]> {
  try {
    const items = await fetchItemSummaries(query ?? { limit: 200 });
    return items.map((item) => mapApiItemToSummary(item));
  } catch {
    return [];
  }
}

export async function loadCatalogSearchResults(query?: Parameters<typeof fetchSearchResults>[0]): Promise<CatalogSearchResult[]> {
  try {
    const items: ApiSearchResultItem[] = await fetchSearchResults(query ?? { limit: 200 });
    return items.map(mapApiItemToSearchResult);
  } catch {
    return [];
  }
}

export async function loadRelatedGames(id: number, limit = 18): Promise<Game[]> {
  try {
    const items = await fetchRelatedItems(id, limit);
    return items.map((item) => mapApiItemToGame(item));
  } catch {
    return [];
  }
}

export async function loadGameExpansions(id: number, limit = 18): Promise<Game[]> {
  try {
    const items = await fetchItemExpansions(id, limit);
    return items.map((item) => mapApiItemToGame(item));
  } catch {
    return [];
  }
}

export async function loadCatalogFilterOptions(): Promise<CatalogFilterOptions> {
  try {
    const options = await fetchCatalogFilterOptions();
    return {
      categories: taxonomyEntries(options.categories ?? []),
      mechanics: taxonomyEntries(options.mechanics ?? []),
    };
  } catch {
    return { categories: [], mechanics: [] };
  }
}

export async function loadCatalogGameDetails(query?: Parameters<typeof fetchItems>[0]): Promise<GameDetail[]> {
  try {
    const items = await fetchItems(query ?? { limit: 200 });
    return items.map((item) => mapApiItemToDetail(item));
  } catch {
    return [];
  }
}

export async function loadSemanticCatalogGameDetails(query: string, limit = 40): Promise<GameDetail[]> {
  const items = await fetchSemanticItems({ q: query, limit });
  return items.map((item) => mapApiItemToDetail(item));
}

export async function loadLudoscopioCatalogGames(input: LudoscopioInput, signal: AbortSignal) {
  const { data, meta } = await fetchLudoscopioItems(input, signal);
  return { filters: withLudoscopioSuggestionDefaults(meta.filters), results: data.map(mapApiItemToSearchResult) };
}

export async function loadGameDetail(id: number): Promise<GameDetail | undefined> {
  try {
    return mapApiItemToDetail(await fetchItem(id));
  } catch {
    return undefined;
  }
}

function mapFrontPageRow(row: ApiFrontPageRow): CatalogRow {
  const rowGenre = preferredText(row.category_name_es, row.category_name);

  return {
    categoryId: row.category_id,
    categoryName: rowGenre,
    categoryType: row.category_type,
    title: frontPageRowTitle(row, rowGenre),
    games: (row.products ?? []).map((item) => mapApiItemToGame(item, rowGenre)),
  };
}

function frontPageRowTitle(row: ApiFrontPageRow, rowGenre: string): string {
  const titleDisplay = preferredText(row.title_display);
  if (titleDisplay) return titleDisplay;

  const title = preferredText(row.title);
  const categoryName = preferredText(row.category_name);
  const translatedCategoryName = preferredText(row.category_name_es);

  if (!title) return rowGenre || "Ludo Radar";
  if (translatedCategoryName && categoryName && title === categoryName) return translatedCategoryName;
  return title;
}

export function mapApiItemToGame(item: ApiCatalogGameBase, extraGenre?: string): Game {
  const id = positiveInteger(item.id) ?? 0;
  const name = preferredText(item.canonical_name_es, item.canonical_name, "Juego sin nombre");
  const altTitle = item.canonical_name_es ? item.canonical_name : undefined;
  const genres = collectGenres(item, extraGenre);

  return {
    id,
    name,
    image: preferredText(item.image_url_es, item.image_url),
    altTitle: altTitle && altTitle !== name ? altTitle : undefined,
    isExpansion: isExpansionItem(item),
    parentItemId: positiveInteger(item.parent_item_id),
    genres,
  };
}

function mapApiItemToSearchResult(item: ApiCatalogGameBase & ApiCatalogGameStats): CatalogSearchResult {
  return { ...mapApiItemToGame(item), ...mapApiItemStats(item) };
}

export function mapCachedSearchResult(result: CachedCatalogSearchResult): CatalogSearchResult {
  const stats = mapApiItemStats({
    min_players: result.minPlayers,
    max_players: result.maxPlayers,
    min_minutes: result.minMinutes,
    max_minutes: result.maxMinutes,
    complexity: result.complexity,
  });
  return {
    ...result,
    ...stats,
    players: preferredText(result.players, stats.players),
    playTime: preferredText(result.playTime, stats.playTime),
  };
}

function mapApiItemStats(item: ApiCatalogGameStats): CatalogGameStats {
  return {
    players: rangeText(item.min_players, item.max_players) || "Sin registrar",
    playTime: minutesText(item.min_minutes, item.max_minutes) || "Sin registrar",
    complexity: Math.max(0, Math.min(5, Math.round(numericValue(item.complexity, 0)))),
  };
}

function mapApiItemToSummary(item: ApiItemSummary): CatalogGameSummary {
  const base = mapApiItemToGame(item);
  const categoryEntries = taxonomyEntries(item.categories ?? []);
  const mechanicEntries = taxonomyEntries(item.mechanics ?? []);
  const categories = categoryEntries.map((entry) => entry.name);
  const mechanics = mechanicEntries.map((entry) => entry.name);

  return {
    ...base,
    rating: numericValue(item.rating, 0),
    categories,
    categoryEntries,
    mechanics,
    mechanicEntries,
    ...mapApiItemStats(item),
  };
}

export function mapApiItemToDetail(item: ApiItem): GameDetail {
  const base = mapApiItemToGame(item);
  const categoryEntries = taxonomyEntries(item.categories ?? []);
  const mechanicEntries = taxonomyEntries(item.mechanics ?? []);
  const categories = categoryEntries.map((entry) => entry.name);
  const mechanics = mechanicEntries.map((entry) => entry.name);
  const designers = taxonomyNames(item.designers ?? []);
  const publishers = taxonomyNames(item.publishers ?? []);
  const tutorials = item.tutorials ?? [];
  const youtubeId = tutorials.map((tutorial) => youtubeIdFromUrl(tutorial.url)).find(Boolean);
  const tiktokTutorial = tutorials.map((tutorial) => tiktokTutorialFromUrl(tutorial.url)).find(Boolean);

  return {
    ...base,
    bggId: positiveInteger(item.bgg_id),
    bggUrl: boardGameGeekUrl(item.bgg_url),
    rating: numericValue(item.rating, 0),
    categories,
    categoryEntries,
    mechanics,
    mechanicEntries,
    description: descriptionParagraphs(item),
    ...mapApiItemStats(item),
    designer: designers.join(", ") || "Sin registrar",
    publisher: publishers.join(", ") || "Sin registrar",
    parentGames: itemReferences(item.parent_items ?? []),
    tiktokId: tiktokTutorial?.id,
    tiktokUser: tiktokTutorial?.user,
    youtubeId,
    stores: (item.offers ?? [])
      .filter((offer) => offer.store_active !== false)
      .map((offer) => mapOffer(offer, base))
      .sort(
        (left, right) =>
          storeAvailabilityRank(left.availabilityStatus) - storeAvailabilityRank(right.availabilityStatus),
      ),
  };
}

function boardGameGeekUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    const [, kind, id] = url.pathname.split("/");
    const isRpgGeek = ["rpggeek.com", "www.rpggeek.com"].includes(url.hostname);
    const isBoardGameGeek = ["boardgamegeek.com", "www.boardgamegeek.com"].includes(url.hostname);
    const validKind = isRpgGeek ? kind === "rpgitem" : isBoardGameGeek &&
      ["boardgame", "boardgameexpansion", "boardgameaccessory", "boardgameversion", "rpgitem"].includes(kind);
    const itemId = Number(id);
    if (url.protocol === "https:" && !url.port && !url.username && !url.password && validKind &&
        /^\d+$/.test(id) && Number.isSafeInteger(itemId) && itemId > 0) {
      return url.href;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function itemReferences(items: ApiItemReference[]): GameReference[] {
  const references = items
    .map((item) => ({
      id: positiveInteger(item.id),
      name: preferredText(item.canonical_name_es, item.canonical_name),
    }))
    .filter((item): item is GameReference => item.id !== undefined && Boolean(item.name));

  return Array.from(new Map(references.map((item) => [item.id, item])).values());
}

function collectGenres(item: ApiCatalogGameBase, extraGenre?: string): string[] {
  const names = [
    extraGenre,
    ...taxonomyNames(item.categories ?? []),
    ...taxonomyNames(item.families ?? []),
    ...taxonomyNames(item.mechanics ?? []),
  ].filter(Boolean);
  const expanded = names.flatMap((name) => [name, ...genreAliases(name)]);
  return Array.from(new Set(expanded));
}

function taxonomyNames(entries: ApiTaxonomyEntry[]): string[] {
  return entries.map((entry) => preferredText(entry.name_es, entry.name)).filter(Boolean);
}

function taxonomyEntries(entries: ApiTaxonomyEntry[]): GameTaxonomyEntry[] {
  return entries
    .map((entry) => ({
      id: entry.id,
      name: preferredText(entry.name_es, entry.name),
    }))
    .filter((entry) => Number.isInteger(entry.id) && entry.id > 0 && entry.name);
}

function descriptionParagraphs(item: ApiItem): string[] {
  const source = preferredText(item.description_es, item.description);
  if (!source) return [];

  return source
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function mapOffer(offer: ApiOffer, game: Game): StoreEntry {
  const priceValue = numericValue(offer.price, 0);
  const currency = typeof offer.currency === "string" ? offer.currency.trim().toUpperCase() : "";
  const availabilityStatus = storeAvailabilityState(offer.availability);
  const stockLevel = availabilityStatus === "available" ? stockLevelFromAvailability(offer.availability)
    : availabilityStatus === "unknown" ? "unknown" : "out";

  return {
    id: offer.id,
    storeId: positiveInteger(offer.store_id),
    storeActive: offer.store_active,
    listingStatus: offer.listing_status,
    language: preferredText(offer.language) || null,
    lastSeenAt: offer.last_seen_at ?? null,
    lastUpdated: offer.last_updated ?? null,
    refreshedDate: offer.refreshed_date ?? null,
    storeUpdatedAt: offer.store_updated_at ?? null,
    listingUrl: storeOfferUrl({ source_url: offer.source_url, source_listing_url: offer.source_listing_url }) ?? null,
    name: storeDisplayName(offer.store_name, offer.store_platform),
    url: storeOfferUrl(offer),
    country: offer.store_country || "MX",
    image: offer.image_url || game.image,
    gameTitle: offer.game_title || game.name,
    price: formatStorePrice(priceValue, currency),
    priceValue,
    currency,
    inStock: availabilityStatus === "available",
    stockLevel,
    availabilityStatus,
    isBundle: typeof offer.is_bundle === "boolean" ? offer.is_bundle : undefined,
    fulfillment: "shipping",
    storeRating: 0,
    reviewCount: 0,
  };
}

function preferredText(...values: Array<string | undefined | null>): string {
  return values.find((value) => typeof value === "string" && value.trim().length > 0)?.trim() ?? "";
}

function numericValue(value: number | string | null | undefined, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function rangeText(min?: number | null, max?: number | null): string {
  const minValue = positiveInteger(min);
  const maxValue = positiveInteger(max);
  if (minValue && maxValue && minValue !== maxValue) return `${minValue}-${maxValue}`;
  return (minValue ?? maxValue)?.toString() ?? "";
}

function minutesText(min?: number | null, max?: number | null): string {
  const range = rangeText(min, max);
  return range ? `${range} mins` : "";
}

function stockLevelFromAvailability(value?: string): StoreEntry["stockLevel"] {
  const normalized = (value ?? "").toLowerCase();
  if (normalized.includes("out") || normalized.includes("agotado") || normalized.includes("unavailable")) return "out";
  if (normalized.includes("low") || normalized.includes("pocas")) return "low";
  return "high";
}

function genreAliases(value: string): string[] {
  const normalized = value.toLowerCase();
  const aliases: string[] = [];
  if (normalized.includes("party") || normalized.includes("fiesta")) aliases.push("Party");
  if (normalized.includes("strategy") || normalized.includes("estrateg")) aliases.push("Strategy");
  if (normalized.includes("classic") || normalized.includes("clasico")) aliases.push("Classic");
  if (normalized.includes("abstract")) aliases.push("Abstract");
  if (normalized.includes("cooperative") || normalized.includes("coop")) aliases.push("Cooperative");
  if (normalized.includes("deck")) aliases.push("Deck Building");
  if (normalized.includes("worker")) aliases.push("Worker Placement");
  if (normalized.includes("tile")) aliases.push("Tile Placement");
  if (normalized.includes("hand")) aliases.push("Hand Management");
  if (normalized.includes("set collection")) aliases.push("Set Collection");
  if (normalized.includes("draft")) aliases.push("Drafting");
  if (normalized.includes("engine")) aliases.push("Engine Building");
  if (normalized.includes("area")) aliases.push("Area Control");
  if (normalized.includes("push your luck")) aliases.push("Push Your Luck");
  if (normalized.includes("fantasy") || normalized.includes("fantasia")) aliases.push("Fantasy");
  if (normalized.includes("horror") || normalized.includes("terror")) aliases.push("Horror");
  if (normalized.includes("economic") || normalized.includes("econom")) aliases.push("Economic");
  if (normalized.includes("card") || normalized.includes("carta")) aliases.push("Card Game");
  if (normalized.includes("dice") || normalized.includes("dado")) aliases.push("Dice Rolling");
  if (normalized.includes("adventure") || normalized.includes("aventura")) aliases.push("Adventure");
  if (normalized.includes("auction") || normalized.includes("subasta")) aliases.push("Auction");
  if (normalized.includes("trading") || normalized.includes("negociacion")) aliases.push("Trading");
  if (normalized.includes("pattern") || normalized.includes("patron")) aliases.push("Pattern Building");
  return aliases;
}
