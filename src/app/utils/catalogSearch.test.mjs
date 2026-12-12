import assert from "node:assert/strict";
import test from "node:test";

import {
  appendUniqueCatalogResults,
  buildCatalogSearchParams,
  buildExploreSearchPath,
  buildExploreTaxonomyPath,
  hasMoreCatalogResults,
  parseCatalogSort,
  parsePositiveIntegerSetParam,
  parseExploreControlParams,
  setPositiveIntegerSetParam,
  shouldShowFilterRemoveIcon,
  sortTaxonomyOptionsByActive,
  taxonomyOptionsFromItems,
} from "./catalogSearch.js";

test("buildCatalogSearchParams sends search filters using taxonomy ids", () => {
  const params = buildCatalogSearchParams({
    categoryIds: [5, 7],
    complexity: [2, 4],
    limit: 80,
    mechanicIds: [8, 9],
    players: 4,
    playtimeRanges: [
      [30, 44],
      [45, 90],
    ],
    query: " coffee ",
  });

  assert.equal(
    params.toString(),
    "q=coffee&players=4&duration_min=30&duration_max=90&complexity_min=2&complexity_max=4&category_ids=5%2C7&mechanic_ids=8%2C9&limit=80",
  );
});

test("buildCatalogSearchParams omits inactive filters", () => {
  const params = buildCatalogSearchParams({
    categoryIds: [],
    complexity: [1, 5],
    limit: 80,
    mechanicIds: [],
    players: null,
    playtimeRanges: [],
    query: " ",
  });

  assert.equal(params.toString(), "limit=80");
});

test("catalog search sends valid sorting alongside filters and the page offset", () => {
  for (const sort of ["popularity", "title", "newest"]) {
    assert.equal(parseCatalogSort(sort), sort);
    const params = buildCatalogSearchParams({ query: "azul", players: 2, offset: 60, sort });
    assert.deepEqual(Object.fromEntries(params), { q: "azul", players: "2", offset: "60", sort });
  }

  assert.equal(parseCatalogSort(null), undefined);
  assert.equal(buildCatalogSearchParams({ sort: "rating" }).has("sort"), false);
});

test("appendUniqueCatalogResults adds only unseen result ids in page order", () => {
  const current = [
    { id: 10, name: "Azul" },
    { id: 20, name: "Calico" },
  ];
  const nextPage = [
    { id: 20, name: "Calico duplicate" },
    { id: 30, name: "Cascadia" },
    { id: 40, name: "Catan" },
  ];

  assert.deepEqual(appendUniqueCatalogResults(current, nextPage), [
    { id: 10, name: "Azul" },
    { id: 20, name: "Calico" },
    { id: 30, name: "Cascadia" },
    { id: 40, name: "Catan" },
  ]);
});

test("hasMoreCatalogResults keeps loading while pages are full", () => {
  assert.equal(hasMoreCatalogResults(60, 60), true);
  assert.equal(hasMoreCatalogResults(59, 60), false);
  assert.equal(hasMoreCatalogResults(0, 60), false);
});

test("buildExploreTaxonomyPath links taxonomy ids to explore filters", () => {
  assert.equal(buildExploreTaxonomyPath("category", 42), "/search?category_ids=42");
  assert.equal(buildExploreTaxonomyPath("mechanic", 8), "/search?mechanic_ids=8");
  assert.equal(buildExploreTaxonomyPath("family", 12), "/search");
});

test("buildExploreSearchPath carries a trimmed text query to Explore", () => {
  assert.equal(buildExploreSearchPath("  Star Wars: Rebellion  "), "/search?q=Star+Wars%3A+Rebellion");
  assert.equal(buildExploreSearchPath("   "), "/search");
});

test("parsePositiveIntegerSetParam reads comma-separated URL filter ids", () => {
  assert.deepEqual(Array.from(parsePositiveIntegerSetParam("5,no,7,5,0,-1")), [5, 7]);
  assert.deepEqual(Array.from(parsePositiveIntegerSetParam(null)), []);
});

test("setPositiveIntegerSetParam removes a cleared taxonomy filter without disturbing the text query", () => {
  const currentParams = new URLSearchParams("category_ids=42&mechanic_ids=8&q=azul");
  const nextParams = setPositiveIntegerSetParam(currentParams, "category_ids", new Set());

  assert.equal(nextParams.toString(), "mechanic_ids=8&q=azul");
  assert.equal(currentParams.toString(), "category_ids=42&mechanic_ids=8&q=azul");
});

test("setPositiveIntegerSetParam writes sorted unique taxonomy filter ids", () => {
  const nextParams = setPositiveIntegerSetParam(
    new URLSearchParams("q=azul"),
    "category_ids",
    new Set([9, 3, 0]),
  );

  assert.equal(nextParams.toString(), "q=azul&category_ids=3%2C9");
});

test("sortTaxonomyOptionsByActive groups active filters first", () => {
  const options = [
    { id: 1, name: "Strategy" },
    { id: 2, name: "Animals" },
    { id: 3, name: "Economic" },
    { id: 4, name: "Adventure" },
  ];

  const sorted = sortTaxonomyOptionsByActive(options, new Set([3, 1]));

  assert.deepEqual(sorted.map((option) => option.name), ["Economic", "Strategy", "Adventure", "Animals"]);
  assert.deepEqual(options.map((option) => option.name), ["Strategy", "Animals", "Economic", "Adventure"]);
});

test("taxonomyOptionsFromItems builds unique sorted taxonomy options", () => {
  const items = [
    {
      categories: [
        { id: 5, name: "Estrategia" },
        { id: 2, name: "Aventura" },
      ],
    },
    {
      categories: [
        { id: 5, name: "Estrategia duplicada" },
        { id: 9, name: "Ciencia Ficcion" },
        { id: 0, name: "Sin id" },
        { id: 10, name: "" },
      ],
    },
  ];

  const options = taxonomyOptionsFromItems(items, "categories");

  assert.deepEqual(options, [
    { id: 2, name: "Aventura" },
    { id: 9, name: "Ciencia Ficcion" },
    { id: 5, name: "Estrategia" },
  ]);
});

test("shouldShowFilterRemoveIcon only marks active removable filters", () => {
  assert.equal(shouldShowFilterRemoveIcon({ active: true, removable: true }), true);
  assert.equal(shouldShowFilterRemoveIcon({ active: false, removable: true }), false);
  assert.equal(shouldShowFilterRemoveIcon({ active: true, removable: false }), false);
});

test("Explore control URL state restores supported filters and rejects malformed ranges", () => {
  assert.deepEqual(parseExploreControlParams(new URLSearchParams("players=3&playtimes=short,long&complexity_min=2&complexity_max=4")),
    { players: 3, playtimes: ["short", "long"], complexity: [2, 4] });
  for (const query of ["", "players=0&playtimes=unknown&complexity_min=4&complexity_max=2", "players=1.5&complexity_min=NaN&complexity_max=6"]) {
    assert.deepEqual(parseExploreControlParams(new URLSearchParams(query)), { players: null, playtimes: [], complexity: [1, 5] });
  }
  assert.deepEqual(parseExploreControlParams(new URLSearchParams("playtimes=long,short,long,invalid")),
    { players: null, playtimes: ["short", "long"], complexity: [1, 5] });
});
