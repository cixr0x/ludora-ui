import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (relativePath) => readFileSync(new URL(relativePath, import.meta.url), "utf8");

test("the homepage renderer embeds safe minimal data in the existing HTML template", () => {
  const serverSource = source("../../entry-server.tsx");

  assert.match(serverSource, /export function renderHomepageDocument/);
  assert.match(serverSource, /createMemoryRouter\(routeDefinitions, \{ initialEntries: \["\/"\] \}\)/);
  assert.match(serverSource, /serializeJsonForHtml\(prerenderData\)/);
});

test("the homepage hydrates its prerendered featured games", () => {
  const homeSource = source("../pages/Home.tsx");
  const mainSource = source("../../main.tsx");

  assert.match(homeSource, /Juegos destacados/);
  assert.match(homeSource, /usePrerenderedHomepage/);
  assert.match(mainSource, /prerenderData\?\.homepage/);
  assert.match(mainSource, /hydrateRoot\(root, app\)/);
});
