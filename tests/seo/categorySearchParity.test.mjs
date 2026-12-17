import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import { startFixtureServer } from "./fixture-server.mjs";
import { item } from "./fixtures.mjs";

const origin = "http://127.0.0.1:5175", category = "/categoria/7/estrategia";
const exploreSwitchLabel = "Secciones de Explorar";
const rows = Array.from({ length: 125 }, (_, i) => ({ id: i + 1,
  canonical_name: `Game ${String(i + 1).padStart(3, "0")}`,
  canonical_name_es: `Juego ${String(i + 1).padStart(3, "0")}`, image_url: "", image_url_es: "",
  is_expansion: i % 7 === 0, categories: [{ id: 7, name: "Estrategia" }], families: [], mechanics: [] }));

async function configure(page, categoryOption = { id: 7, name: "Estrategia" }, searchRows = rows) {
  const requests = [], errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (["warning", "error"].includes(message.type())) errors.push(message.text()); });
  await page.route("**/api/items/filter-options", route => route.fulfill({ json: { data: {
    categories: [categoryOption], mechanics: [],
  } } }));
  await page.route("**/api/items/search-results?*", route => {
    const query = new URL(route.request().url()).searchParams;
    requests.push(Object.fromEntries(query));
    const offset = Number(query.get("offset") ?? 0), limit = Number(query.get("limit"));
    return route.fulfill({ json: { data: searchRows.slice(offset, offset + limit).map(row => ({ ...row, categories: [categoryOption] })) } });
  });
  return { requests, errors };
}

async function visibleUi(page, hiddenSelectors = []) {
  return page.evaluate(selectors => {
    function visit(node) {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent.trim() || null;
      if (!(node instanceof HTMLElement || node instanceof SVGElement) || ["SCRIPT", "STYLE"].includes(node.tagName)) return null;
      const css = getComputedStyle(node);
      if (css.display === "none" || css.visibility === "hidden") return null;
      const rect = node.getBoundingClientRect();
      return { tag: node.tagName, attributes: Object.fromEntries(["class", "role", "href", "aria-label", "aria-expanded", "placeholder", "type"].flatMap(key => node.hasAttribute(key) ? [[key, node.getAttribute(key)]] : [])),
        style: [css.background, css.color, css.display, css.fontFamily, css.fontSize, css.fontWeight, css.lineHeight, css.gridTemplateColumns],
        value: node instanceof HTMLInputElement ? node.value : undefined,
        layout: [rect.x, rect.y, rect.width, rect.height],
        children: [...node.childNodes].map(visit).filter(value => value !== null) };
    }
    const hidden = selectors.flatMap(selector => Array.from(document.querySelectorAll(selector), element => ({
      element, previousStyle: element.getAttribute("style"),
    })));
    for (const { element } of hidden) element.style.setProperty("display", "none", "important");
    try {
      return visit(document.querySelector("#root"));
    } finally {
      for (const { element, previousStyle } of hidden) {
        if (previousStyle === null) element.removeAttribute("style");
        else element.setAttribute("style", previousStyle);
      }
    }
  }, hiddenSelectors);
}

async function categoryParitySnapshot(page) {
  const isExplore = new URL(page.url()).pathname === "/search";
  const exploreSwitch = page.getByRole("navigation", { name: exploreSwitchLabel, exact: true, includeHidden: true });
  const catalogSort = page.getByRole("combobox", { name: "Ordenar por", exact: true, includeHidden: true });
  const themeSearch = page.getByRole("form", { name: "Temática", exact: true, includeHidden: true });
  if (isExplore) {
    await expect(exploreSwitch).toBeVisible();
    await expect(catalogSort).toHaveValue("popularity");
    await expect(themeSearch).toBeVisible();
  } else {
    await expect(exploreSwitch).toHaveCount(0);
    await expect(catalogSort).toHaveCount(0);
    await expect(themeSearch).toHaveCount(0);
  }
  return visibleUi(page, isExplore ? [
    `nav[aria-label="${exploreSwitchLabel}"]`, 'label[for="catalog-sort"]', 'form[aria-labelledby="explore-theme-label"]',
  ] : []);
}

function categoryParityRequests(path, requests) {
  const expectedSort = path.startsWith("/search") ? "popularity" : undefined;
  return requests.map(({ sort, ...request }) => {
    assert.equal(sort, expectedSort);
    return request;
  });
}

const savedSession = { prompt: "sesión semántica guardada", results: [{
  id: 1, name: "Juego 01", altTitle: "Resultado guardado", image: "", isExpansion: false,
  genres: ["Estrategia abstracta"], categories: [{ id: 33, name: "Estrategia abstracta" }], mechanics: [],
  categoryNames: ["Estrategia abstracta"], mechanicNames: [], minPlayers: 1, maxPlayers: 4,
  minMinutes: 30, maxMinutes: 60, complexity: 2,
}] };
async function seedSession(page) {
  await page.addInitScript(session => {
    if (sessionStorage.getItem("ludora:ludoscopio:session:v2") === null) {
      sessionStorage.setItem("ludora:ludoscopio:session:v2", JSON.stringify(session));
    }
  }, savedSession);
}

const emptyFilters = {
  players: null, playtimes: [], durationMin: null, durationMax: null,
  complexityMin: null, complexityMax: null, categoryIds: [], mechanicIds: [],
  theme: null, exactTitle: null, query: null,
};

test("Explore applies Temática below Nombre as a manual filter and restores it from the URL", { timeout: 30000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  let releaseFailure, releaseStale;
  const holdFailure = new Promise(resolve => { releaseFailure = resolve; });
  const holdStale = new Promise(resolve => { releaseStale = resolve; });
  try {
    const width = 320;
    const page = await browser.newPage({ viewport: { width, height: 760 } });
    const { requests } = await configure(page);
    await seedSession(page);
    const assertRadarCache = async () => {
      assert.deepEqual(await page.evaluate(() => ({
        saved: JSON.parse(sessionStorage.getItem("ludora:ludoscopio:session:v2")),
        newSession: sessionStorage.getItem("ludora:ludoscopio:session:v3"),
      })), { saved: savedSession, newSession: null });
    };
    const submissions = [];
    await page.route("**/api/items/ludoscopio", async route => {
      assert.equal(route.request().method(), "POST");
      const submission = route.request().postDataJSON();
      submissions.push(submission);
      if (submissions.length === 1) {
        await holdFailure;
        return route.fulfill({ status: 503 });
      }
      if (submission.filters.theme === "bosque") await holdStale;
      return route.fulfill({ json: {
        data: [{ ...item, id: 126, canonical_name_es: `Coincidencia de ${submission.filters.theme}` }],
        meta: { filters: submission.filters },
      } }).catch(error => {
        if (submission.filters.theme !== "bosque") throw error;
      });
    });

    const catalogParams = {
      category_ids: "7", mechanic_ids: "12", players: "2", playtimes: "short,long",
      complexity_min: "2", complexity_max: "4", sort: "title",
    };
    await page.goto(`${origin}/search?${new URLSearchParams(catalogParams)}`);
    const name = page.getByPlaceholder("Nombre...", { exact: true });
    const theme = page.getByRole("textbox", { name: "Temática", exact: true });
    const submit = page.getByRole("button", { name: "Buscar por temática", exact: true });
    const sort = page.getByRole("combobox", { name: "Ordenar por", exact: true });
    const sections = page.getByRole("navigation", { name: exploreSwitchLabel });
    const manualTab = sections.getByRole("link", { name: "Búsqueda manual", exact: true });
    const radarTab = sections.getByRole("link", { name: "Ludo Radar", exact: true });
    const cards = page.locator('[aria-label="Resultados de juegos"] > a');
    const activeFilters = page.getByRole("group", { name: "Filtros activos", exact: true });
    const themeChip = value => activeFilters.getByRole("button", {
      name: `Temática · ${value}, desactivar filtro`, exact: true,
    });
    const categoryChip = activeFilters.getByRole("button", { name: "Estrategia, desactivar filtro", exact: true });
    await expect(theme).toBeVisible();
    await expect(name).toBeVisible();
    await expect(submit).toBeVisible();
    const [nameBox, themeBox, submitBox] = await Promise.all([name.boundingBox(), theme.boundingBox(), submit.boundingBox()]);
    assert.ok(nameBox && themeBox && submitBox);
    assert.ok(nameBox.y + nameBox.height <= themeBox.y && themeBox.x + themeBox.width <= submitBox.x);
    assert.ok(submitBox.x + submitBox.width <= width && themeBox.width >= 160 && nameBox.width >= 160);
    await expect(theme).toHaveAttribute("maxlength", "250");
    await expect(sort).toHaveValue("title");
    await theme.fill("   ");
    await expect(submit).toBeDisabled();
    await theme.press("Enter");
    assert.equal(submissions.length, 0);

    await name.fill("azul");
    await expect.poll(() => requests.some(request => request.q === "azul" && request.sort === "title")).toBe(true);
    assert.equal(requests.at(-1).duration_min, "0");
    assert.equal(requests.at(-1).duration_max, "999");
    await page.waitForLoadState("networkidle");
    const ordinaryRequests = requests.length;
    await theme.fill("  piratas  ");
    await theme.press("Enter");
    await expect.poll(() => submissions.length).toBe(1);
    await expect(page.getByText("Cargando catálogo...", { exact: true })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "· Cargando" })).toBeVisible();
    await expect(submit).toBeDisabled();
    await expect(manualTab).toHaveAttribute("aria-current", "page");
    await expect(radarTab).not.toHaveAttribute("aria-current", "page");
    await expect(sort).toHaveCount(0);
    assert.deepEqual(Object.fromEntries(new URL(page.url()).searchParams), { ...catalogParams, q: "azul", theme: "piratas" });
    releaseFailure();
    await expect(page.getByRole("alert")).toHaveText(/No se pudo buscar por temática/);
    await expect(theme).toHaveValue("piratas");
    await expect(themeChip("piratas")).toHaveAttribute("aria-pressed", "true");
    await expect(categoryChip).toBeVisible();
    await page.getByRole("button", { name: "Reintentar", exact: true }).click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toHaveAccessibleName("Coincidencia de piratas");
    await expect(page.getByRole("status").filter({ hasText: "· 1 resultado" })).toBeVisible();
    await expect(page.getByText(/^Resultados para /)).toHaveCount(0);
    assert.equal(requests.length, ordinaryRequests);
    await assertRadarCache();

    await page.reload();
    await expect(theme).toHaveValue("piratas");
    await expect(themeChip("piratas")).toBeVisible();
    await expect(name).toHaveValue("azul");
    await expect(cards.first()).toHaveAccessibleName("Coincidencia de piratas");
    await expect(manualTab).toHaveAttribute("aria-current", "page");
    assert.equal(requests.length, ordinaryRequests);

    await name.fill("naves");
    await expect.poll(() => submissions.at(-1)?.filters.query).toBe("naves");
    await expect(cards.first()).toHaveAccessibleName("Coincidencia de piratas");

    await theme.fill("  bosque  ");
    await expect(themeChip("piratas")).toBeVisible();
    await expect(themeChip("bosque")).toHaveCount(0);
    await submit.click();
    await expect.poll(() => submissions.at(-1)?.filters.theme).toBe("bosque");
    await themeChip("bosque").click();
    releaseStale();
    await expect(themeChip("bosque")).toHaveCount(0);
    await expect(categoryChip).toBeVisible();
    await expect(theme).toHaveValue("");
    await expect(sort).toHaveValue("title");
    await expect(page.getByText("Juego 001", { exact: true })).toBeVisible();
    await expect(page.getByText("Coincidencia de bosque", { exact: true })).toHaveCount(0);
    assert.deepEqual(Object.fromEntries(new URL(page.url()).searchParams), { ...catalogParams, q: "naves" });

    const longTheme = "extraordinariamente".repeat(10);
    await page.goto(`${origin}/search?${new URLSearchParams({ theme: longTheme })}`);
    await expect(cards.first()).toHaveAccessibleName(`Coincidencia de ${longTheme}`);
    await expect(activeFilters.getByRole("button")).toHaveCount(1);
    const longThemeChip = themeChip(longTheme);
    await expect(longThemeChip).toBeVisible();
    const [panelBox, chipBox, resultBox] = await Promise.all([
      activeFilters.boundingBox(), longThemeChip.boundingBox(), cards.first().boundingBox(),
    ]);
    assert.ok(panelBox && chipBox && resultBox);
    assert.ok(panelBox.y + panelBox.height <= resultBox.y, "active filters appear above the results");
    assert.ok(
      chipBox.x > panelBox.x && chipBox.x + chipBox.width < panelBox.x + panelBox.width
        && panelBox.x + panelBox.width <= width,
      "the chip fits inside the panel on a narrow screen",
    );
    assert.ok(await longThemeChip.locator("span").evaluate(label => {
      const lines = document.createRange();
      lines.selectNodeContents(label);
      return lines.getClientRects().length > 1;
    }), "the theme label wraps onto multiple lines");
    await expect(manualTab).toHaveAttribute("aria-current", "page");
    await page.getByRole("button", { name: "Borrar filtros (1)", exact: true }).click();
    await expect(page).toHaveURL(`${origin}/search`);
    await expect(activeFilters).toHaveCount(0);
    await expect(theme).toHaveValue("");
    await expect(page.getByText("Juego 001", { exact: true })).toBeVisible();

    const longName = "a".repeat(501);
    await page.goto(`${origin}/search?${new URLSearchParams({ q: longName, theme: "espacio" })}`);
    await expect(name).toHaveValue(longName);
    await expect(name).toHaveAttribute("maxlength", "500");
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("alert")).toHaveText("Para buscar por temática, el nombre debe tener 500 caracteres o menos.");
    await expect(page.getByRole("button", { name: "Reintentar", exact: true })).toHaveCount(0);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Quitar temática", exact: true }).click();
    await expect(name).toHaveValue(longName);
    await expect(name).not.toHaveAttribute("maxlength", "500");
    await expect.poll(() => requests.at(-1)?.q).toBe(longName);
    await assertRadarCache();

    const defaults = { ...emptyFilters, suggestedCategoryIds: [], suggestedMechanicIds: [] };
    const combined = {
      ...defaults, players: 2, playtimes: ["short", "medium", "long"], complexityMin: 2, complexityMax: 4,
      categoryIds: [7], mechanicIds: [12], query: "azul", theme: "piratas",
    };
    assert.deepEqual(submissions, [
      { filters: combined }, { filters: combined }, { filters: combined },
      { filters: { ...combined, query: "naves" } },
      { filters: { ...combined, query: "naves", theme: "bosque" } },
      { filters: { ...defaults, theme: longTheme } },
    ]);
  } finally { releaseFailure(); releaseStale(); await browser.close(); await server.close(); }
});

test("catalog and category cards display the localized cover, names, and available stats on narrow screens", { timeout: 30000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 760 } });
    const cover = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    await configure(page, undefined, [
      {
        id: 1, canonical_name: "Coffee Rush", canonical_name_es: "Cafetería",
        image_url: "/original-cover.png", image_url_es: cover, is_expansion: true,
        min_players: 2, max_players: 4, min_minutes: 30, max_minutes: 60, complexity: "2.5",
      },
      {
        id: 2, canonical_name: "Juego sin datos", is_expansion: false,
        min_players: null, max_players: null, min_minutes: null, max_minutes: null, complexity: null,
      },
      {
        id: 3, canonical_name: "Juego con límites incompletos", is_expansion: false,
        min_players: 0, max_players: 5, min_minutes: 0, max_minutes: 45, complexity: null,
      },
    ]);

    for (const path of ["/search?q=cafeteria", category]) {
      await page.goto(origin + path);
      const cards = page.locator('[aria-label="Resultados de juegos"] > a');
      await expect(cards).toHaveCount(3);
      const card = cards.first();
      const title = card.getByText("Cafetería", { exact: true });
      const image = card.getByRole("img", { name: "Cafetería" });
      await expect(card).toHaveAttribute("href", "/game/1/cafeteria");
      await expect(title).toBeVisible();
      await expect(image).toHaveAttribute("src", cover);
      await expect(card.getByText("Coffee Rush", { exact: true })).toBeVisible();
      await expect(card.getByText("Expansión", { exact: true })).toBeVisible();
      await expect(card.locator("dt")).toHaveText(["Jugadores", "Duración", "Complejidad"], { timeout: 1500 });
      await expect(card.locator("dd")).toHaveText(["2-4", "30-60 mins", "3/5"]);
      await expect(cards.nth(1).locator("dd")).toHaveText(["Sin registrar", "Sin registrar", "Sin registrar"]);
      await expect(cards.last().locator("dd")).toHaveText(["5", "45 mins", "Sin registrar"], { timeout: 1500 });
      const [coverBounds, titleBounds, cardBounds] = await Promise.all([image.boundingBox(), title.boundingBox(), card.boundingBox()]);
      assert.ok(coverBounds.x + coverBounds.width <= titleBounds.x, "the cover sits to the left of the title");
      assert.ok(cardBounds.width > cardBounds.height, "the card is horizontal");
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth), "results fit the viewport");
    }
  } finally { await browser.close(); await server.close(); }
});

test("a direct Ludoscopio search submits once and promotes suggestions without interpreting again", { timeout: 30000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    await configure(page, { id: 35, name: "City Building", name_es: "Construcción de ciudades" });
    const prompt = "Quiero un juego como Age of Empires";
    const filters = {
      ...emptyFilters,
      theme: "construcción de ciudades y economía medieval",
      suggestedCategoryIds: [35],
      suggestedMechanicIds: [],
    };
    const submissions = [];
    await page.route("**/api/items/ludoscopio", route => {
      const body = route.request().postDataJSON();
      submissions.push(body);
      return route.fulfill({ json: {
        data: [{ ...item, id: 2, canonical_name_es: body.prompt ? "Ciudad sugerida" : "Ciudad requerida", max_minutes: 45, complexity: 4 }],
        meta: { filters: body.filters ?? filters },
      } }).catch(() => {});
    });

    await page.goto(`${origin}/search?${new URLSearchParams({ ludoscopio: prompt })}`);
    const suggestions = page.getByRole("group", { name: "Filtros sugeridos" });
    const city = suggestions.getByRole("button", { name: "Construcción de ciudades" });
    const card = page.locator('[aria-label="Resultados de juegos"] > a');
    await expect(card.getByText("Ciudad sugerida", { exact: true })).toBeVisible();
    await expect(card.locator("dd")).toHaveText(["3-6", "45 mins", "4/5"], { timeout: 1500 });
    await expect(city).toHaveAttribute("aria-pressed", "false");
    await city.click();
    await expect(page.getByText("Ciudad requerida", { exact: true })).toBeVisible();
    await expect(city).toHaveAttribute("aria-pressed", "true");
    assert.deepEqual(submissions, [{ prompt }, { filters: { ...filters, categoryIds: [35] } }]);

    await page.reload();
    await expect(city).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Ciudad requerida", { exact: true })).toBeVisible();
    await expect(card.locator("dd")).toHaveText(["3-6", "45 mins", "4/5"]);
    assert.equal(submissions.length, 2);
  } finally { await browser.close(); await server.close(); }
});

test("Ludoscopio applies Explore filters, refines on the server, and ignores results returned after clearing", { timeout: 30000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    await configure(page);
    const submissions = [];
    const filters = {
      ...emptyFilters, players: 7, durationMax: 35, complexityMin: 1, complexityMax: 2.5,
      categoryIds: [7], theme: "piratas",
    };
    const prompt = "Somos siete y buscamos estrategia fácil sobre piratas de máximo 35 minutos";
    const first = { ...item, id: 2, canonical_name_es: "Primera coincidencia" };
    const added = { ...item, id: 3, canonical_name_es: "Coincidencia adicional" };
    let releaseResponse;
    const holdResponse = new Promise(resolve => { releaseResponse = resolve; });
    await page.route("**/api/items/ludoscopio", async route => {
      assert.equal(route.request().method(), "POST");
      const body = route.request().postDataJSON();
      submissions.push(body);
      const current = body.filters ?? filters;
      if (submissions.length === 3) await holdResponse;
      await route.fulfill({ json: {
        data: body.prompt ? [first] : [first, added],
        meta: { filters: current },
      } }).catch(() => {});
    });

    await page.goto(origin + "/search");
    await page.getByRole("main").getByRole("link", { name: "Ludo Radar", exact: true }).click();
    await expect(page).toHaveURL(`${origin}/search?tab=radar`);
    await page.getByRole("link", { name: /^En tus palabras/ }).click();
    await page.getByLabel("Describe la experiencia").fill(prompt);
    await page.getByRole("button", { name: "Buscar juegos", exact: true }).click();
    await expect(page.getByText("Primera coincidencia", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "7", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Estrategia, desactivar filtro", exact: true })).toBeVisible();
    await expect(page.getByLabel("Tema", { exact: true })).toHaveValue("piratas");
    await page.getByRole("button", { name: "Máximo 35 min, desactivar filtro" }).click();
    await expect(page.getByText("Coincidencia adicional", { exact: true })).toBeVisible();
    assert.deepEqual(submissions.map(({ prompt, filters }) => prompt ?? filters), [
      prompt, { ...filters, durationMax: null, suggestedCategoryIds: [], suggestedMechanicIds: [] },
    ]);

    await page.reload();
    await expect(page.getByText("Coincidencia adicional", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Tema", { exact: true })).toHaveValue("piratas");
    assert.equal(submissions.length, 2);
    await page.getByRole("button", { name: "Quitar tema" }).click();
    await expect.poll(() => submissions.length).toBe(3);
    await page.getByRole("button", { name: /^Borrar filtros \(/ }).click();
    releaseResponse();
    await expect(page.getByText("Juego 001", { exact: true })).toBeVisible();
    await expect(page.getByText("Coincidencia adicional", { exact: true })).toHaveCount(0);
    await expect(page.getByText(`Resultados para “${prompt}”`, { exact: true })).toHaveCount(0);
  } finally { await browser.close(); await server.close(); }
});

test("unfiltered Search restores its saved session and explicit Ludoscopio prompts still replace it", { timeout: 40000 }, async () => {
  const server = await startFixtureServer({ catalog: true, category: { id: 33, name: "Estrategia abstracta" } });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    const { requests, errors } = await configure(page, { id: 33, name: "Estrategia abstracta" });
    await seedSession(page);
    await page.goto(origin + "/search"); await page.waitForLoadState("networkidle");
    assert.equal(await page.getByText(`Resultados para “${savedSession.prompt}”`, { exact: true }).count(), 1);
    const cachedCard = page.locator('[aria-label="Resultados de juegos"] > a');
    assert.equal(await cachedCard.count(), 1);
    assert.equal(await page.getByText("Resultado guardado", { exact: true }).count(), 1);
    await expect(cachedCard.locator("dd")).toHaveText(["1-4", "30-60 mins", "2/5"], { timeout: 1500 });
    assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem("ludora:ludoscopio:session:v2"))), savedSession);
    assert.deepEqual(requests, [], "restoring unfiltered semantic results does not start ordinary Search");
    await page.locator('[aria-label="Resultados de juegos"] > a').click();
    await page.waitForURL("**/game/1/juego-01"); await page.locator("#store-offers").waitFor();
    await page.goBack(); await page.waitForLoadState("networkidle");
    await expect(page.getByText(`Resultados para “${savedSession.prompt}”`, { exact: true })).toBeVisible();
    const prompts = [];
    await page.route("**/api/items/ludoscopio", route => {
      prompts.push(route.request().postDataJSON().prompt);
      return route.fulfill({ json: {
        data: [{ ...item, id: 2, canonical_name_es: "Nueva coincidencia", categories: [] }],
        meta: { filters: emptyFilters },
      } });
    });
    for (const key of ["ludoscopio", "ludoscopioPrompt"]) {
      const prompt = `nueva búsqueda ${key}`;
      await page.goto(`${origin}/search?${new URLSearchParams({ category_ids: "33", [key]: prompt })}`);
      await page.getByText(`Resultados para “${prompt}”`, { exact: true }).waitFor();
      await page.waitForLoadState("networkidle");
      assert.equal(await page.getByText("Nueva coincidencia", { exact: true }).count(), 1);
      assert.equal(new URL(page.url()).search, "");
      assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem("ludora:ludoscopio:session:v3")).prompt), prompt);
      assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex, follow");
    }
    assert.deepEqual(prompts, ["nueva búsqueda ludoscopio", "nueva búsqueda ludoscopioPrompt"]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await server.close(); }
});

test("ordinary and semantic filter navigation retain their result mode through reload and Back", { timeout: 60000 }, async () => {
  const categoryOption = { id: 33, name: "Estrategia abstracta" };
  const server = await startFixtureServer({ catalog: true, category: categoryOption });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const path of ["/search?category_ids=33", "/categoria/33/estrategia-abstracta", "/categoria/33/estrategia-abstracta/pagina/2"]) {
      const page = await browser.newPage(), { errors } = await configure(page, categoryOption);
      await seedSession(page);
      await page.route("**/api/items/ludoscopio", route => {
        const { filters } = route.request().postDataJSON();
        assert.equal(filters.theme, savedSession.prompt);
        assert.deepEqual(filters.categoryIds, [33]);
        return route.fulfill({ json: {
          data: [{ ...item, id: 1, canonical_name_es: "Juego 01", canonical_name: "Resultado guardado" }],
          meta: { filters },
        } });
      });
      await page.goto(origin + path); await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "Estrategia abstracta, desactivar filtro", exact: true }).click();
      await page.waitForURL(origin + "/search"); await page.waitForLoadState("networkidle");
      await expect(page.locator('[aria-label="Resultados de juegos"] > a')).toHaveCount(60);
      assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem("ludora:ludoscopio:session:v2"))), savedSession);
      await page.reload(); await page.waitForLoadState("networkidle");
      assert.equal(await page.getByText(`Resultados para “${savedSession.prompt}”`, { exact: true }).count(), 0, "reloading an ordinary filter edit does not restore an unrelated session");
      await page.locator('[aria-label="Resultados de juegos"] > a').first().click();
      await page.waitForURL("**/game/1/juego-01"); await page.locator("#store-offers").waitFor();
      await page.goBack(); await page.waitForLoadState("networkidle");
      await expect(page.locator('[aria-label="Resultados de juegos"] > a')).toHaveCount(60);
      await page.getByRole("banner").getByRole("link", { name: "Explorar catálogo", exact: true }).click();
      await page.getByText(`Resultados para “${savedSession.prompt}”`, { exact: true }).waitFor();
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "Expandir categorías", exact: true }).click();
      await page.getByRole("button", { name: "Estrategia abstracta", exact: true }).click();
      await page.waitForURL("**/search?category_ids=33"); await page.waitForLoadState("networkidle");
      for (const step of ["filter", "reload", "product/Back"]) {
        if (step === "reload") { await page.reload(); await page.waitForLoadState("networkidle"); }
        if (step === "product/Back") {
          await page.locator('[aria-label="Resultados de juegos"] > a').click();
          await page.waitForURL("**/game/1/juego-01"); await page.locator("#store-offers").waitFor();
          await page.goBack(); await page.waitForLoadState("networkidle");
        }
        await expect(page.getByText(`Resultados para “${savedSession.prompt}”`, { exact: true }), `${step} keeps the explicitly filtered semantic result`).toBeVisible();
        assert.equal(await page.locator('[aria-label="Resultados de juegos"] > a').count(), 1);
        assert.equal(new URL(page.url()).searchParams.get("category_ids"), "33");
      }
      assert.deepEqual(errors, []); await page.close();
    }
  } finally { await browser.close(); await server.close(); }
});

test("an explicit semantic search still works when session storage cannot be written", { timeout: 20000 }, async () => {
  const server = await startFixtureServer({ catalog: true }), browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage(), { errors } = await configure(page);
    await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error("storage unavailable"); }; });
    await page.route("**/api/items/ludoscopio", route => route.fulfill({ json: {
      data: [{ ...item, id: 2, canonical_name_es: "Nueva coincidencia", categories: [] }],
      meta: { filters: route.request().postDataJSON().filters ?? emptyFilters },
    } }));
    await page.goto(`${origin}/search?ludoscopio=consulta`);
    await expect(page.getByText("Resultados para “consulta”", { exact: true })).toBeVisible();
    assert.equal(await page.getByText("Nueva coincidencia", { exact: true }).count(), 1);
    await page.getByPlaceholder("Nombre...").fill("Nueva");
    await page.waitForURL("**/search?q=Nueva");
    await expect(page.getByText("Nueva coincidencia", { exact: true })).toBeVisible();
    assert.equal(await page.getByText("Resultados para “consulta”", { exact: true }).count(), 1);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await server.close(); }
});

test("a restored v2 search reapplies historical URL filters to the server", { timeout: 30000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    await configure(page);
    await seedSession(page);
    const refinements = [];
    await page.route("**/api/items/ludoscopio", route => {
      const { filters } = route.request().postDataJSON();
      refinements.push(filters);
      return route.fulfill({ json: {
        data: [{ ...item, id: 2, canonical_name_es: "Coincidencia para cuatro jugadores" }],
        meta: { filters },
      } });
    });
    await page.goto(origin + "/search?players=4");
    await page.evaluate(() => history.replaceState({
      ...history.state, usr: { exploreResultMode: "semantic" },
    }, ""));
    await page.reload();
    await expect(page.getByText("Coincidencia para cuatro jugadores", { exact: true })).toBeVisible();
    await expect(page.getByText("Resultado guardado", { exact: true })).toHaveCount(0);
    assert.deepEqual(refinements, [{ ...emptyFilters, players: 4, theme: savedSession.prompt }]);
  } finally { await browser.close(); await server.close(); }
});

test("a failed direct prompt is consumed and can be retried explicitly", { timeout: 30000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    const { requests } = await configure(page);
    const prompts = [];
    const retryPrompt = "juegos de jardinería";
    await page.route("**/api/items/ludoscopio", route => {
      const { prompt } = route.request().postDataJSON();
      prompts.push(prompt);
      if (prompt === retryPrompt && prompts.filter(value => value === retryPrompt).length === 2) {
        return route.fulfill({ json: { data: [], meta: { filters: emptyFilters } } });
      }
      return route.fulfill({ status: 503, json: { error: { message: "Unavailable" } } });
    });
    const firstPrompt = "juegos de trenes";
    await page.goto(`${origin}/search?${new URLSearchParams({ ludoscopio: firstPrompt })}`);
    await expect(page.getByRole("alert")).toContainText("No se pudo consultar Ludo Radar");
    assert.equal(new URL(page.url()).search, "");
    await page.getByRole("button", { name: "4", exact: true }).first().click();
    await expect.poll(() => requests.some(request => request.players === "4")).toBe(true);
    assert.deepEqual(prompts, [firstPrompt]);

    await page.goto(`${origin}/search?${new URLSearchParams({ ludoscopioPrompt: retryPrompt, theme: "bosque" })}`);
    await expect(page.getByRole("alert")).toContainText("No se pudo consultar Ludo Radar");
    assert.equal(new URL(page.url()).search, "");
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.getByText(`Resultados para “${retryPrompt}”`, { exact: true })).toBeVisible();
    assert.deepEqual(prompts, [firstPrompt, retryPrompt, retryPrompt]);
  } finally { await browser.close(); await server.close(); }
});

test("editing Explore during a URL prompt cancels it without starting another interpretation", { timeout: 30000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    const { requests } = await configure(page);
    let calls = 0;
    let releaseResponse;
    const holdResponse = new Promise(resolve => { releaseResponse = resolve; });
    await page.route("**/api/items/ludoscopio", async route => {
      calls += 1;
      await holdResponse;
      await route.fulfill({ json: {
        data: [{ ...item, id: 2, canonical_name_es: "Resultado atrasado" }],
        meta: { filters: emptyFilters },
      } }).catch(() => {});
    });
    await page.goto(`${origin}/search?ludoscopio=juegos+largos`, { waitUntil: "domcontentloaded" });
    await expect.poll(() => calls).toBe(1);
    await page.getByRole("button", { name: "4", exact: true }).first().click();
    await expect.poll(() => requests.some(request => request.players === "4")).toBe(true);
    assert.equal(new URL(page.url()).search, "?players=4");
    releaseResponse();
    await expect(page.getByText("Juego 001", { exact: true })).toBeVisible();
    await expect(page.getByText("Resultado atrasado", { exact: true })).toHaveCount(0);
    assert.equal(calls, 1);
  } finally { await browser.close(); await server.close(); }
});

for (const [name, width, height] of [["desktop", 1280, 900], ["mobile", 390, 844]]) {
  test(`${name}: Explore restores the same session after category query, slug and page-two navigation`, { timeout: 60000 }, async t => {
    const categoryOption = { id: 33, name: "Estrategia abstracta" };
    const server = await startFixtureServer({ catalog: true, category: categoryOption });
    const browser = await chromium.launch({ channel: "chrome", headless: true });
    try {
      const outcomes = [];
      for (const path of ["/search?category_ids=33", "/categoria/33/estrategia-abstracta", "/categoria/33/estrategia-abstracta/pagina/2"]) {
        const page = await browser.newPage({ viewport: { width, height } });
        const { errors } = await configure(page, categoryOption);
        await seedSession(page);
        await page.goto(origin + path); await page.waitForLoadState("networkidle");
        assert.equal(await page.locator('[aria-label="Resultados de juegos"] > a').count(), 60);
        await page.getByRole("banner").getByRole("link", { name: "Explorar catálogo", exact: true }).click();
        await page.waitForURL(origin + "/search"); await page.waitForLoadState("networkidle");
        const states = [];
        for (const step of ["Explore", "product/Back", "reload"]) {
          if (step === "product/Back") {
            await page.locator('[aria-label="Resultados de juegos"] > a').first().click();
            await page.waitForURL("**/game/1/juego-01"); await page.locator("#store-offers").waitFor();
            await page.goBack(); await page.waitForLoadState("networkidle");
            await expect(page.getByText(`Resultados para “${savedSession.prompt}”`, { exact: true })).toBeVisible();
          } else if (step === "reload") {
            await page.reload(); await page.waitForLoadState("networkidle");
          }
          // Neutralize hover and restored scroll before comparing complete visible UI geometry.
          await page.mouse.move(0, 0); await page.evaluate(() => window.scrollTo(0, 0));
          await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))));
          const state = { step, prompt: await page.getByText(`Resultados para “${savedSession.prompt}”`, { exact: true }).count(),
            cards: await page.locator('[aria-label="Resultados de juegos"] > a').count(), ui: await visibleUi(page) };
          t.diagnostic(JSON.stringify({ path, step, prompt: state.prompt, cards: state.cards }));
          states.push(state);
          assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, "/search");
          assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex, follow");
        }
        assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem("ludora:ludoscopio:session:v2"))), savedSession);
        assert.deepEqual(errors, []);
        outcomes.push(states);
        await page.close();
      }
      for (const states of outcomes) for (const state of states) {
        assert.equal(state.prompt, 1, `${state.step} restores the saved prompt regardless of mount history`);
        assert.equal(state.cards, 1);
        assert.deepEqual(state.ui, outcomes[0][1].ui);
      }
    } finally { await browser.close(); await server.close(); }
  });

  test(`${name}: explicit category URLs ignore a seeded semantic session and retain result parity`, { timeout: 40000 }, async t => {
    const categoryOption = { id: 33, name: "Estrategia abstracta" };
    const server = await startFixtureServer({ catalog: true, category: categoryOption });
    const browser = await chromium.launch({ channel: "chrome", headless: true });
    try {
      const snapshots = [], results = [], requestSequences = [];
      for (const path of ["/categoria/33/estrategia-abstracta", "/search?category_ids=33"]) {
        const page = await browser.newPage({ viewport: { width, height } });
        const { requests, errors } = await configure(page, categoryOption);
        await seedSession(page);
        await page.goto(origin + path); await page.waitForLoadState("networkidle");
        t.diagnostic(JSON.stringify({ path, cachedPromptCount: await page.getByText(`Resultados para “${savedSession.prompt}”`, { exact: true }).count(),
          cards: await page.locator('[aria-label="Resultados de juegos"] > a').count() }));
        assert.equal(await page.getByText(`Resultados para “${savedSession.prompt}”`, { exact: true }).count(), 0);
        assert.equal(await page.locator('[aria-label="Resultados de juegos"] > a').count(), 60);
        snapshots.push(await categoryParitySnapshot(page));
        for (const count of [120, 125]) {
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
          await expect(page.locator('[aria-label="Resultados de juegos"] > a')).toHaveCount(count, { timeout: 3000 });
          await page.waitForLoadState("networkidle");
        }
        results.push(await page.locator('[aria-label="Resultados de juegos"] > a').evaluateAll(links => links.map(link => link.getAttribute("href"))));
        requestSequences.push(categoryParityRequests(path, requests));
        assert.equal(new URL(page.url()).pathname, path.split("?")[0]);
        assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem("ludora:ludoscopio:session:v2"))), savedSession, "ordinary category navigation ignores, but does not erase, the saved unfiltered session");
        assert.deepEqual(errors, []);
        await page.close();
      }
      assert.deepEqual(snapshots[1], snapshots[0]);
      assert.deepEqual(results[1], results[0]);
      assert.deepEqual(requestSequences[1], requestSequences[0]);
    } finally { await browser.close(); await server.close(); }
  });

  test(`${name}: category server HTML keeps SEO links hidden and matches Search's initial loading UI`, { timeout: 30000 }, async () => {
    const server = await startFixtureServer({ catalog: true }), browser = await chromium.launch({ channel: "chrome", headless: true });
    let release;
    try {
      const search = await browser.newPage({ viewport: { width, height } });
      const gate = new Promise(resolve => { release = resolve; });
      await search.route("**/api/items/**", async route => { await gate; await route.fulfill({ json: { data: [] } }); });
      await search.goto(origin + "/search?category_ids=7");
      await search.getByText("Cargando catálogo...", { exact: true }).waitFor();
      const expected = await categoryParitySnapshot(search);
      const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height } });
      const page = await context.newPage();
      for (const [path, count, first] of [[category, 48, "/game/1/juego-01"], [`${category}/pagina/2`, 1, "/game/49/juego-49"]]) {
        assert.equal((await page.goto(origin + path)).status(), 200);
        assert.equal(await page.getByText("Cargando catálogo...", { exact: true }).count(), 1);
        const anchors = page.locator('main [hidden] a[href^="/game/"]');
        assert.equal(await anchors.count(), count);
        assert.equal(await anchors.first().getAttribute("href"), first);
        assert.equal(await anchors.first().isVisible(), false);
        assert.equal(await page.getByRole("heading", { level: 1 }).count(), 0);
        assert.equal(await page.getByRole("navigation", { name: "Paginación del catálogo" }).count(), 0);
        assert.ok(await page.locator('main [hidden] a[href^="/categoria/"]').count() > 0);
        assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), `https://www.ludoradar.mx${path}`);
        assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "index, follow");
        assert.deepEqual(await categoryParitySnapshot(page), expected);
      }
      await context.close();
      release(); await search.waitForLoadState("networkidle");
    } finally { release?.(); await browser.close(); await server.close(); }
  });

  test(`${name}: category and Search share the same catalog layout after ordinary results load`, { timeout: 30000 }, async () => {
    const server = await startFixtureServer({ catalog: true }), browser = await chromium.launch({ channel: "chrome", headless: true });
    try {
      const page = await browser.newPage({ viewport: { width, height } });
      const { errors } = await configure(page), snapshots = [];
      for (const path of ["/search?category_ids=7", category, `${category}/pagina/2`]) {
        await page.goto(origin + path); await page.waitForLoadState("networkidle");
        assert.equal(await page.getByRole("heading", { level: 1 }).count(), 0, "category-only heading is absent from visible/accessibility UI");
        assert.equal(await page.getByRole("navigation", { name: "Paginación del catálogo" }).count(), 0);
        assert.equal(await page.locator('[aria-label="Resultados de juegos"] > a').count(), 60);
        const firstCard = page.locator('[aria-label="Resultados de juegos"] > a').first();
        assert.deepEqual(await firstCard.locator("p").allTextContents(), ["Juego 001", "Game 001"]);
        assert.equal(await firstCard.getByText("Expansión", { exact: true }).count(), 1);
        assert.equal(new URL(page.url()).pathname, path.split("?")[0], "loading preserves the entry route");
        snapshots.push(await categoryParitySnapshot(page));
      }
      await mkdir("output/playwright/category-search-parity", { recursive: true });
      await writeFile(`output/playwright/category-search-parity/${name}-visible-dom.json`, JSON.stringify(snapshots));
      const hashes = snapshots.map(value => createHash("sha256").update(JSON.stringify(value)).digest("hex"));
      assert.equal(hashes[1], hashes[0], "shared category/Search DOM and geometry must match; see retained JSON");
      assert.equal(hashes[2], hashes[0], "shared page-two category/Search DOM and geometry must match");
      await page.screenshot({ path: `output/playwright/category-search-parity/${name}.png` });
      assert.deepEqual(errors, []);
    } finally { await browser.close(); await server.close(); }
  });

  test(`${name}: category and Search append the same infinite pages without changing category URLs`, { timeout: 40000 }, async () => {
    const server = await startFixtureServer({ catalog: true }), browser = await chromium.launch({ channel: "chrome", headless: true });
    try {
      const outcomes = [], requestSequences = [];
      for (const path of ["/search?category_ids=7", category, `${category}/pagina/2`]) {
        const page = await browser.newPage({ viewport: { width, height } }), { requests, errors } = await configure(page);
        await page.goto(origin + path); await page.waitForLoadState("networkidle");
        for (const count of [120, 125]) {
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
          await expect(page.locator('[aria-label="Resultados de juegos"] > a')).toHaveCount(count, { timeout: 3000 });
          await page.waitForLoadState("networkidle");
        }
        assert.equal(await page.getByText("No hay más resultados.", { exact: true }).count(), 1);
        assert.equal(new URL(page.url()).pathname, path.split("?")[0]);
        assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), path.startsWith("/search") ? "noindex, follow" : "index, follow");
        if (path.startsWith("/categoria")) assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), `https://www.ludoradar.mx${path}`);
        const offsets = requests.map(query => Number(query.offset ?? 0));
        assert.deepEqual([...new Set(offsets)], [0, 60, 120]);
        assert.equal(requests.every(query => query.category_ids === "7" && query.limit === "60"), true);
        requestSequences.push(categoryParityRequests(path, requests));
        outcomes.push(await page.locator('[aria-label="Resultados de juegos"] > a').evaluateAll(links => links.map(link => ({ href: link.getAttribute("href"), text: link.innerText }))));
        assert.deepEqual(errors, []);
        await page.close();
      }
      assert.deepEqual(outcomes[1], outcomes[0]); assert.deepEqual(outcomes[2], outcomes[0]);
      assert.deepEqual(requestSequences[1], requestSequences[0]); assert.deepEqual(requestSequences[2], requestSequences[0]);
    } finally { await browser.close(); await server.close(); }
  });
}
