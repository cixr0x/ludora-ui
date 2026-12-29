import assert from "node:assert/strict";
import test from "node:test";
import { chromium, expect } from "@playwright/test";
import { startFixtureServer } from "./fixture-server.mjs";
import { item, offer } from "./fixtures.mjs";

const staleOfferWarning = "Este dato tiene más de 48 horas sin actualizarse";
const disclosure = "Ludo Radar puede recibir una comisión si compras a través de algunos de estos enlaces.";

test("real browser hydration retains SSR offers and relationships then refreshes price and JSON-LD together", { timeout: 60000 }, async () => {
  const server = await startFixtureServer();
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    await page.clock.setFixedTime(new Date("2026-09-10T06:00:00.000Z"));
    const justStale = "2026-09-08T05:59:59.999Z";
    const boundary = "2026-09-08T06:00:00.000Z";
    const extraOffers = [
      { store_name: "Tienda Actualizada", availability: "available", refreshed_date: "2026-09-08T06:00:00.001Z", language: "en" },
      { store_name: "Tienda Límite", availability: "available", refreshed_date: boundary, language: null },
      { store_name: "Tienda Agotada", availability: "out_of_stock", refreshed_date: justStale },
      { store_name: "Tienda de Paquetes", availability: "unknown", refreshed_date: justStale, is_bundle: true, language: "en",
        affiliate_link: "https://affiliate.example/bundle" },
      { store_name: "Tienda No Disponible", availability: "unavailable", refreshed_date: justStale, language: "fr" },
      { store_name: "Tienda Sin Fecha", availability: "available", refreshed_date: null },
      { store_name: "Tienda Fecha Inválida", availability: "available", refreshed_date: "invalid" },
    ].map((extra, index) => ({ ...offer, id: 20 + index, price: 450, ...extra }));
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => { if (/hydration|did not match|server HTML/i.test(message.text())) errors.push(message.text()); });
    let releaseClient, releaseApi, apiStarted;
    const clientGate = new Promise(resolve => { releaseClient = resolve; });
    const apiGate = new Promise(resolve => { releaseApi = resolve; });
    const requestStarted = new Promise(resolve => { apiStarted = resolve; });
    let apiRequests = 0;
    await page.route("**/src/main.tsx", async route => { await clientGate; await route.continue(); });
    await page.route(url => url.pathname.startsWith("/api/"), async route => {
      const url = new URL(route.request().url());
      apiRequests += 1;
      apiStarted(); await apiGate;
      const data = url.pathname === "/api/items/851"
        ? { ...item, offers: [{ ...offer, price: 425, refreshed_date: justStale }, ...extraOffers] }
        : url.pathname.endsWith("/related") ? [{ id: 854, canonical_name: "Nuevo relacionado" }]
        : url.pathname.endsWith("/expansions") ? [{ id: 855, canonical_name: "Nueva expansión" }] : [];
      await route.fulfill({ json: { data } });
    });
    await page.goto("http://127.0.0.1:5175/game/851/dixit", { waitUntil: "commit" });
    const offers = page.locator("#store-offers");
    const language = offers.getByRole("combobox", { name: "Idioma", exact: true });
    await expect(language).toHaveValue("");
    await expect(offers.getByRole("status")).toBeEmpty();
    const snapshot = () => page.evaluate(() => ({
      text: document.querySelector("#store-offers").textContent,
      links: [...document.querySelectorAll('a[href^="/game/"]')].map(a => a.getAttribute("href")),
      offers: JSON.parse(document.getElementById("product-structured-data").textContent)["@graph"][0].offers,
    }));
    const before = await snapshot();
    assert.ok(!before.text.includes(disclosure));
    assert.match(before.text, /\$350\.00/);
    assert.equal(before.offers[0].price, 350);
    assert.ok(before.links.includes("/game/852/juego-relacionado"));
    assert.ok(before.links.includes("/game/853/expansion-de-dixit"));
    await page.evaluate(() => { window.originalRoot = document.getElementById("root").firstChild; });
    releaseClient(); await requestStarted;
    assert.deepEqual(await snapshot(), before, "hydration must preserve the exact initial offer/relationship model");
    assert.equal(await page.getByTitle(staleOfferWarning, { exact: true }).count(), 0, "the prerendered offer is not treated as live during hydration");
    assert.equal(await page.evaluate(() => window.originalRoot === document.getElementById("root").firstChild), true);
    await language.selectOption("en");
    await expect(offers.getByRole("status")).toHaveText("No hay ofertas en el idioma seleccionado.");
    assert.deepEqual((await snapshot()).offers, before.offers);
    await language.selectOption("");
    await expect(offers.getByRole("status")).toBeEmpty();
    releaseApi();
    await page.waitForFunction(() => document.querySelector("#store-offers").textContent.includes("$425.00") &&
      JSON.parse(document.getElementById("product-structured-data").textContent)["@graph"][0].offers?.[0]?.price === 425)
      .catch(async error => { throw new Error(`${error.message}\n${JSON.stringify({ snapshot: await snapshot(), errors })}`); });
    const after = await snapshot();
    assert.doesNotMatch(after.text, /\$350\.00/);
    for (const name of ["Tienda Mesa", "Tienda Agotada", "Tienda de Paquetes"]) {
      const link = offers.getByRole("link", { name: `Ver oferta de ${offer.game_title} en ${name}`, exact: true });
      const icon = link.getByTitle(staleOfferWarning, { exact: true });
      await icon.waitFor({ timeout: 2000 });
      await icon.hover();
      const descriptionId = await link.getAttribute("aria-describedby");
      assert.ok(descriptionId);
      assert.equal(await page.evaluate(id => document.getElementById(id)?.textContent, descriptionId), staleOfferWarning);
    }
    for (const name of ["Tienda Actualizada", "Tienda Límite", "Tienda No Disponible", "Tienda Sin Fecha", "Tienda Fecha Inválida"]) {
      const link = offers.getByRole("link", { name: `Ver oferta de ${offer.game_title} en ${name}`, exact: true });
      await link.waitFor();
      assert.equal(await link.getByTitle(staleOfferWarning, { exact: true }).count(), 0, name);
    }
    await page.locator('a[href="/game/854/nuevo-relacionado"]').waitFor();
    await page.locator('a[href="/game/855/nueva-expansion"]').waitFor();

    const originalUrl = page.url();
    const allOffers = await snapshot();
    assert.equal(allOffers.text.split(disclosure).length - 1, 1);
    const apiRequestsBeforeFilter = apiRequests;
    const cards = offers.getByRole("link", { name: /^Ver oferta de/ });
    await language.selectOption("en");
    await expect(cards).toHaveCount(2);
    await expect(cards).toContainText(["Tienda Actualizada", "Tienda de Paquetes"]);
    await expect(offers.getByRole("heading", { name: "Paquetes" })).toBeVisible();
    await expect(offers).toContainText(disclosure);
    assert.deepEqual((await snapshot()).offers, allOffers.offers);
    await language.selectOption("es");
    await expect(cards).toHaveCount(4);
    await expect(offers.getByRole("heading", { name: "Paquetes" })).toHaveCount(0);
    await expect(offers).not.toContainText(disclosure);
    await language.selectOption("");
    await expect(cards).toHaveCount(8);
    assert.deepEqual(await snapshot(), allOffers);
    assert.equal(page.url(), originalUrl);
    assert.equal(apiRequests, apiRequestsBeforeFilter);
    assert.deepEqual(errors, []);

    for (const path of ["/search", "/privacidad", "/terminos"]) {
      await page.goto(`http://127.0.0.1:5175${path}`);
      await page.waitForFunction(() => document.querySelector("#store-offers") === null);
      assert.equal(new URL(page.url()).pathname, path);
      assert.equal(await page.title(), "Comparador de precios de juegos de mesa en México | Ludo Radar");
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://www.ludoradar.mx/");
      assert.equal(await page.locator("#product-structured-data").count(), 0);
      assert.equal(await page.locator('meta[property="og:type"]').getAttribute("content"), "website");
      assert.equal(await page.locator('meta[property="og:url"]').getAttribute("content"), "https://www.ludoradar.mx/");
    }
    // Navigate within this mounted app while the API is pending. A rejected
    // snapshot must not remain available through the React context provider.
    let releaseNavigation;
    const navigationGate = new Promise(resolve => { releaseNavigation = resolve; });
    await page.route(url => url.pathname.startsWith("/api/"), async route => {
      await navigationGate;
      await route.fulfill({ json: { data: new URL(route.request().url()).pathname === "/api/items/851" ? item : [] } });
    });
    await page.evaluate(() => {
      history.pushState({ idx: 1 }, "", "/game/851/dixit");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await page.getByText("Cargando juego...", { exact: true }).first().waitFor();
    assert.equal(await page.locator("#store-offers").count(), 0, "rejected product context cannot populate a later game route");
    assert.equal(await page.locator("#product-structured-data").count(), 0);
    releaseNavigation();
    await page.locator("#store-offers").waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await server.close(); }
});
