import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const gameRowSource = () => readFileSync(new URL("../components/GameRow.tsx", import.meta.url), "utf8");
const siteHeaderSource = () => readFileSync(new URL("../components/SiteHeader.tsx", import.meta.url), "utf8");

test("landing row cover images round the actual image for non-square artwork", () => {
  const source = gameRowSource();

  assert.match(
    source,
    /className="[^"]*max-w-full[^"]*max-h-full[^"]*rounded-\[4px\][^"]*object-contain[^"]*"/,
  );
  assert.match(source, /className="cover-well mb-2\.5"/);
  assert.match(source, /<RowCoverImage cardSize=\{cardSize - 24\}/);
  assert.doesNotMatch(source, /<img[\s\S]*className="w-full h-full object-contain"/);
});

test("landing search thumbnails round the actual image for non-square artwork", () => {
  const source = siteHeaderSource();

  assert.match(source, /className="flex-none w-9 h-9 rounded-\[4px\] overflow-hidden flex items-center justify-center"/);
  assert.match(
    source,
    /className="[^"]*max-w-full[^"]*max-h-full[^"]*rounded-\[4px\][^"]*object-contain[^"]*"/,
  );
});
