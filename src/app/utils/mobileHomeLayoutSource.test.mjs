import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (relativePath) => readFileSync(new URL(relativePath, import.meta.url), "utf8");

test("home restores its original content spacing at the desktop breakpoint", () => {
  const homeSource = source("../pages/Home.tsx");

  assert.match(homeSource, /pt-4 pb-10 md:pt-8 md:pb-16/);
  assert.match(homeSource, /px-3 mb-4 md:px-14 md:mb-7/);
  assert.match(homeSource, /px-3 py-10[\s\S]*md:px-14 md:py-16/);
});

test("home places the Ludo Radar dismiss control after its primary action", () => {
  const calloutSource = source("../components/LudoscopioCallout.tsx");

  assert.match(
    calloutSource,
    /\{action\}[\s\S]*?aria-label="Cerrar sugerencia de Ludo Radar"/,
  );
});

test("semantic search uses Ludo Radar wording and magnifier icons on public surfaces", () => {
  const calloutSource = source("../components/LudoscopioCallout.tsx");
  const searchSource = source("../pages/Search.tsx");

  assert.doesNotMatch(calloutSource, /<Sparkles/);
  assert.match(calloutSource, /¿Buscas ideas\?/);
  assert.match(calloutSource, /<Link[\s\S]*?to=\{RADAR_PATH\}[\s\S]*?<SearchIcon[\s\S]*?Ludo Radar\s*<\/Link>/);
  assert.doesNotMatch(calloutSource, /<Dialog|<form/);
  assert.match(searchSource, /<SearchIcon className="mt-0\.5 h-4 w-4 flex-none text-fuchsia-300" \/>/);
  assert.match(searchSource, />Ludo Radar<\/p>/);
  assert.match(searchSource, /Consultando Ludo Radar\.\.\./);
});

test("home rows keep responsive rendering and lazy-loading geometry synchronized", () => {
  const rowSource = source("../components/GameRow.tsx");

  assert.match(rowSource, /const DESKTOP_CARD_SIZE = 168/);
  assert.match(rowSource, /const DESKTOP_CARD_GAP = 16/);
  assert.match(rowSource, /const MOBILE_CARD_SIZE = 132/);
  assert.match(rowSource, /const MOBILE_CARD_GAP = 10/);
  assert.match(rowSource, /const cardSize = isMobile \? MOBILE_CARD_SIZE : DESKTOP_CARD_SIZE/);
  assert.match(rowSource, /const left = index \* \(cardSize \+ cardGap\)/);
  assert.match(rowSource, /right: left \+ cardSize/);
  assert.match(rowSource, /style=\{\{ width: cardSize, height: cardSize \}\}/);
  assert.match(rowSource, /px-3 pb-1 md:px-14/);
  assert.match(rowSource, /style=\{\{ gap: cardGap \}\}/);
  assert.match(rowSource, /canScrollLeft \|\| canScrollRight[\s\S]*hidden gap-2 md:flex/);
  assert.match(rowSource, /disabled=\{!canScrollLeft\}/);
  assert.match(rowSource, /disabled=\{!canScrollRight\}/);
});

test("shared home chrome is compact only below the desktop breakpoint", () => {
  const headerSource = source("../components/SiteHeader.tsx");
  const footerSource = source("../components/SiteFooter.tsx");

  assert.match(headerSource, /flex-col[\s\S]*md:h-16 md:flex-row[\s\S]*md:gap-4 md:px-8/);
  assert.match(headerSource, /gap-1 px-2 pb-2 md:gap-3 md:px-8/);
  assert.match(headerSource, /overflow-x-auto[\s\S]*gap-4 md:gap-7/);
  assert.match(footerSource, /gap-4 px-4 py-6[\s\S]*md:gap-5 md:px-6 md:py-8/);
  assert.match(footerSource, /h-\[2\.6rem\] w-auto md:h-\[3\.25rem\]/);
});
