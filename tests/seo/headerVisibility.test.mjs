import assert from "node:assert/strict";
import test from "node:test";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import { startFixtureServer } from "./fixture-server.mjs";

const sentence = "Descubre juegos de mesa, compara precios y encuentra ofertas disponibles en tiendas de México.";
const mobileSentence = "Encuentra juegos y compara precios en México.";
const comparisonCopy = /Compara precios de juegos de mesa en México|productos? en el catálogo|tiendas? monitoreadas?|Ver catálogo|Explorar categorías/;
const title = "Comparador de precios de juegos de mesa en México | Ludo Radar";

test("the homepage keeps header metadata and crawl links before and after hydration", { timeout: 60000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const assertHomepageContent = async page => {
      const nav = page.locator('header nav[aria-label="Catálogo y categorías"]');
      assert.equal(await nav.evaluate(element => element.hidden), true);
      assert.equal(await nav.isVisible(), false);
      assert.equal(await page.getByRole("navigation", { name: "Catálogo y categorías" }).count(), 0);
      assert.equal(await page.locator("main").getByText(comparisonCopy).count(), 0);
      assert.equal(await page.getByRole("heading", { name: "Juegos destacados", exact: true }).count(), 0);
      assert.deepEqual(await nav.locator("a").evaluateAll(links => links.map(link => link.getAttribute("href"))), ["/juegos-de-mesa", "/categorias"]);
      assert.equal(await page.locator('main [hidden] a[href^="/game/"]').count(), 8);
      const expectedSentence = page.viewportSize().width < 768 ? mobileSentence : sentence;
      assert.equal(await page.locator("header").getByText(expectedSentence, { exact: true }).isVisible(), true);
      assert.equal(await page.title(), title);
      assert.equal(await page.locator('meta[property="og:title"]').getAttribute("content"), title);
      assert.equal(await page.locator('meta[name="twitter:title"]').getAttribute("content"), title);
      assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "index, follow");
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://www.ludoradar.mx/");
    };
    const noJs = await browser.newContext({ javaScriptEnabled: false });
    const page = await noJs.newPage();
    await page.goto("http://127.0.0.1:5175/");
    await assertHomepageContent(page);
    await mkdir(new URL("../../output/playwright/header-visibility/", import.meta.url), { recursive: true });
    for (const [name, width, height] of [["desktop", 1280, 900], ["small-desktop", 1024, 900], ["wide-tablet", 900, 900], ["tablet", 768, 900], ["below-md", 767, 900], ["mobile", 390, 844], ["small-mobile", 320, 800]]) {
      await page.setViewportSize({ width, height });
      const logo = await page.locator("header .ludora-wordmark").boundingBox();
      const description = await page.locator("header").getByText(width < 768 ? mobileSentence : sentence, { exact: true }).boundingBox();
      const input = await page.getByPlaceholder("Buscar juegos...").boundingBox();
      assert.ok(logo && description && input);
      assert.ok(description.x >= logo.x + logo.width - 1, `${name}: sentence stays next to logo`);
      assert.ok(input.width >= 100, `${name}: search remains usable`);
      if (width >= 768) {
        const row = await page.locator("header > div").first().boundingBox();
        assert.ok(Math.abs((logo.y + logo.height / 2) - (input.y + input.height / 2)) <= 1, `${name}: logo and search share the md desktop row`);
        assert.equal(row.height, 64, `${name}: md row retains its 64px height`);
        assert.equal(input.width, width >= 1024 ? 288 : Math.min(256, Math.max(128, width - 640)), `${name}: search scales within its desktop width bounds`);
        assert.ok(description.y >= row.y && description.y + description.height <= row.y + row.height, `${name}: whole sentence fits inside the desktop row ${JSON.stringify({ row, logo, description, input })}`);
        assert.ok(input.x >= description.x + description.width, `${name}: sentence does not overlap search`);
      } else {
        assert.ok(input.y >= Math.max(logo.y + logo.height, description.y + description.height), `${name}: search remains on the second mobile row`);
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${name}: no horizontal overflow`);
      assert.equal(await page.getByRole("link", { name: "Explorar catálogo", exact: true }).isVisible(), true);
      if (name === "desktop" || name === "mobile" || name === "tablet") await page.screenshot({ path: fileURLToPath(new URL(`../../output/playwright/header-visibility/${name}.png`, import.meta.url)), fullPage: false });
    }
    await noJs.close();

    const hydrated = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    hydrated.on("pageerror", error => errors.push(error.message));
    hydrated.on("console", message => { if (/hydration|did not match|server HTML/i.test(message.text())) errors.push(message.text()); });
    let releaseClient;
    const clientGate = new Promise(resolve => { releaseClient = resolve; });
    await hydrated.route("**/src/main.tsx", async route => { await clientGate; await route.continue(); });
    await hydrated.route("**/api/front-page", route => route.fulfill({
      json: { data: [], meta: { catalog_product_count: 9876, tracked_store_count: 21 } },
    }));
    await hydrated.goto("http://127.0.0.1:5175/", { waitUntil: "commit" });
    await hydrated.locator("main").waitFor({ state: "attached" });
    await hydrated.evaluate(() => { window.originalHomeRoot = document.getElementById("root").firstChild; });
    releaseClient(); await hydrated.waitForLoadState("networkidle");
    await assertHomepageContent(hydrated);
    assert.equal(await hydrated.evaluate(() => window.originalHomeRoot === document.getElementById("root").firstChild), true);
    await hydrated.getByRole("link", { name: "Explorar catálogo", exact: true }).click();
    await hydrated.waitForURL("**/search");
    await hydrated.locator('header a[href="/"]').click();
    await hydrated.waitForURL("http://127.0.0.1:5175/");
    // The URL changes before React Router replaces the previous page's search input.
    await expect(hydrated.getByRole("navigation", { name: "Categorías de juegos" })).toBeVisible();
    await hydrated.getByPlaceholder("Buscar juegos...").fill("Dixit");
    await hydrated.getByPlaceholder("Buscar juegos...").press("Enter");
    await hydrated.waitForURL("**/search?q=Dixit");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await server.close(); }
});

test("a homepage reached from another document ignores aggregate counts in the front page feed", { timeout: 60000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    await page.route("**/api/front-page", route => route.fulfill({
      json: { data: [], meta: { catalog_product_count: 9876, tracked_store_count: 0 } },
    }));
    await page.goto("http://127.0.0.1:5175/search");
    await page.locator('header a[href="/"]').click();
    await page.waitForURL("http://127.0.0.1:5175/");
    await page.getByText("No pudimos cargar el catálogo.", { exact: true }).waitFor();
    assert.equal(await page.locator("main").getByText(comparisonCopy).count(), 0);
    assert.equal(await page.locator("#ludo-radar-prerender-data").count(), 0);
  } finally { await browser.close(); await server.close(); }
});

test("header name suggestions scroll and open products without a partial result count", { timeout: 45000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, hasTouch: true });
    const home = "http://127.0.0.1:5175/";
    const image = "/discovery-tools/palabras.webp";
    const longName = "Un juego con un título muy largo que sigue disponible para consultarlo en la lista";
    const games = Array.from({ length: 24 }, (_, index) => ({
      id: index + 1, canonical_name: index === 4 ? longName : `Juego ${String(index + 1).padStart(2, "0")}`,
      image_url: index % 2 === 0 ? image : "",
    }));
    const requests = [];
    await page.route("**/api/items/search-results?**", route => {
      const params = new URL(route.request().url()).searchParams;
      if (params.get("limit") !== "12") return route.fallback();
      const offset = Number(params.get("offset") ?? 0), query = params.get("q");
      requests.push([query, offset]);
      if (query === "dixit") return route.fulfill({ json: { data: [{ id: 851, canonical_name: "Dixit", image_url: image }] } });
      const rows = offset === 0 ? games.slice(0, 12) : offset === 12 ? games.slice(11, 23) : games.slice(offset - 1);
      return route.fulfill({ json: { data: rows } });
    });

    const input = page.getByPlaceholder("Buscar juegos...");
    const suggestions = page.getByRole("region", { name: "Sugerencias de juegos", exact: true });
    const scrollToEnd = () => suggestions.evaluate(node => { node.scrollTop = node.scrollHeight; });
    const visibleRows = () => suggestions.evaluate(node => {
      const bounds = node.getBoundingClientRect();
      return [...node.querySelectorAll(":scope > a")].filter(row => {
        const rect = row.getBoundingClientRect();
        return rect.top >= bounds.top && rect.bottom <= bounds.bottom;
      }).length;
    });
    await page.goto(home);
    await input.fill("j");
    await expect(suggestions).toHaveCount(0);
    await input.fill(" juego ");
    await expect(suggestions.getByRole("link")).toHaveCount(12);
    await expect(page.getByRole("banner").getByText(/^\d+ resultados?$/i)).toHaveCount(0);
    const first = suggestions.getByRole("link", { name: "Juego 01", exact: true });
    await expect(first.getByRole("img", { name: "Juego 01" })).toHaveAttribute("src", image);
    await expect(suggestions.getByRole("link", { name: longName, exact: true })).toHaveText(longName);
    await expect.poll(visibleRows).toBe(10);

    await page.setViewportSize({ width: 320, height: 800 });
    await expect.poll(visibleRows).toBe(10);
    const bounds = await suggestions.boundingBox();
    assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 320 && bounds.y + bounds.height <= 800);
    assert.ok(await suggestions.evaluate(node => node.scrollHeight > node.clientHeight));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.setViewportSize({ width: 320, height: 300 });
    const shortPopup = await suggestions.locator("..").boundingBox();
    assert.ok(shortPopup && shortPopup.y + shortPopup.height <= 300 && shortPopup.height < bounds.height);
    assert.ok(await suggestions.evaluate(node => node.scrollHeight > node.clientHeight));
    await expect.poll(visibleRows).toBeLessThan(10);
    await page.setViewportSize({ width: 320, height: 800 });
    await expect.poll(visibleRows).toBe(10);
    assert.deepEqual(requests, [["juego", 0]]);
    await scrollToEnd();
    await expect(suggestions.getByRole("link", { name: "Juego 23", exact: true })).toHaveCount(1);
    await expect(suggestions.getByRole("link", { name: "Juego 12", exact: true })).toHaveCount(1);
    await scrollToEnd();
    const last = suggestions.getByRole("link", { name: "Juego 24", exact: true });
    await expect(last).toBeVisible();
    await expect(suggestions.getByRole("link")).toHaveCount(24);
    assert.deepEqual(requests, [["juego", 0], ["juego", 12], ["juego", 24]]);
    await last.press("Enter");
    await expect(page).toHaveURL(`${home}game/24/juego-24`);
    await expect(input).toHaveValue("");

    const dixit = suggestions.getByRole("link", { name: "Dixit", exact: true });
    await input.fill("dixit");
    await expect(dixit).toBeVisible();
    assert.ok(await suggestions.evaluate(node => node.scrollTop === 0 && node.scrollHeight === node.clientHeight));
    await input.press("Escape");
    await expect(input).toHaveValue("");
    await expect(suggestions).toHaveCount(0);
    await input.fill("dixit");
    await expect(dixit).toBeVisible();
    await page.getByRole("button", { name: "Limpiar búsqueda", exact: true }).press("Enter");
    await expect(input).toHaveValue("");
    await expect(suggestions).toHaveCount(0);
    await input.fill("dixit");
    await dixit.tap();
    await expect(page).toHaveURL(`${home}game/851/dixit`);
    await expect(input).toHaveValue("");

    await page.goto(home);
    await input.fill("dixit");
    await expect(dixit).toBeVisible();
    await input.press("Enter");
    await expect(page).toHaveURL(`${home}search?q=dixit`);
  } finally { await browser.close(); await server.close(); }
});
