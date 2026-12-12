import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const gameRowSource = () => readFileSync(new URL("../components/GameRow.tsx", import.meta.url), "utf8");
const siteHeaderSource = () => readFileSync(new URL("../components/SiteHeader.tsx", import.meta.url), "utf8");

test("landing shelves show the complete artwork at its measured aspect ratio", () => {
  const source = gameRowSource();

  assert.match(source, /className="block h-full w-auto max-w-full rounded-\[4px\] object-contain"/);
  assert.match(source, /width: image\.naturalWidth, height: image\.naturalHeight/);
  assert.match(source, /coverWidth\(height, size\.width, size\.height\)/);
  assert.doesNotMatch(source, /cover-well|object-cover|line-clamp-2/);
});

test("each shelf can expand in place and restore its scroll position without replacing links", () => {
  const source = gameRowSource();

  assert.match(source, /aria-expanded=\{expanded\}/);
  assert.match(source, /expanded \? "Ver menos" : "Ver todos"/);
  assert.match(source, /grid-cols-\[repeat\(auto-fill/);
  assert.match(source, /loading=\{expanded \|\| typeof IntersectionObserver === "undefined" \? "lazy" : "eager"\}/);
  assert.match(source, /mounted && size === undefined/);
  assert.match(source, /savedScroll\.current = railRef\.current\?\.scrollLeft/);
  assert.match(source, /rail\.scrollTo\(\{ left: savedScroll\.current, behavior: "instant" \}\)/);
  assert.match(source, /to=\{productPath\(game\.id, game\.name\)\}/);
});

test("landing search thumbnails round the actual image for non-square artwork", () => {
  const source = siteHeaderSource();

  assert.match(source, /className="flex-none w-9 h-9 rounded-\[4px\] overflow-hidden flex items-center justify-center"/);
  assert.match(
    source,
    /className="[^"]*max-w-full[^"]*max-h-full[^"]*rounded-\[4px\][^"]*object-contain[^"]*"/,
  );
});
