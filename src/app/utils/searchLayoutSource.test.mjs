import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const searchSource = () => readFileSync(new URL("../pages/Search.tsx", import.meta.url), "utf8");

test("search page uses full-width explore layout instead of a centered section", () => {
  const source = searchSource();

  assert.match(source, /<main className="grid w-full [^"]*lg:grid-cols-\[320px_minmax\(0,1fr\)\]/);
  assert.match(source, /<section className="min-w-0">/);
  assert.doesNotMatch(source, /max-w-6xl mx-auto/);
});

test("the narrow search layout keeps the query visible and discloses the same desktop filters", () => {
  const source = searchSource();

  assert.match(source, /id="catalog-search"[\s\S]*aria-controls="catalog-filters"[\s\S]*aria-expanded=\{mobileFiltersOpen\}[\s\S]*lg:hidden/);
  assert.match(source, /id="catalog-filters"[^>]*mobileFiltersOpen \? "block" : "hidden lg:block"[\s\S]*Jugadores[\s\S]*Mecánicas[\s\S]*<\/aside>/);
  assert.match(source, /panelFilterCount > 0[\s\S]*\{panelFilterCount\}/);
});
