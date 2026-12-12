import assert from "node:assert/strict";
import test from "node:test";
import { chromium, expect } from "@playwright/test";
import { startFixtureServer } from "./fixture-server.mjs";

const origin = "http://127.0.0.1:5175";
const cardStats = { min_players: 2, max_players: 5, min_minutes: 15, max_minutes: 25, complexity: 1.7 };

async function expectSearchCardDetails(card, synopsis) {
  const labels = ["Jugadores", "Duración", "Complejidad"];
  const values = ["2-5", "15-25 mins", "2/5"];
  if (synopsis) {
    labels.push("Sinopsis");
    values.push(synopsis);
  }
  const details = card.locator("dl");
  await expect(details).toHaveCount(1);
  await expect(details.locator("dt")).toHaveText(labels);
  await expect(details.locator("dd")).toHaveText(values);
  if (synopsis) await expect(details.locator("dd").last()).toBeVisible();
}

test("discovery name matches page inside the picker and restore popular games when cleared", { timeout: 40000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  let releaseFailure;
  const failingPage = new Promise(resolve => { releaseFailure = resolve; });
  let releaseStale;
  const stalePage = new Promise(resolve => { releaseStale = resolve; });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 1000 } });
    const longName = "Un juego cooperativo con un título muy largo que puedes leer entero al buscarlo por nombre";
    const game = (id, name = id === 5 ? longName : `Juego ${id}`) => ({
      id, canonical_name: name, image_url: id % 2 === 0 ? "/discovery-tools/palabras.webp" : "",
    });
    const nameRequests = [];
    await page.route("**/api/items/discovery/popular", route => route.fulfill({ json: { data: [game(50, "Azul")] } }));
    await page.route("**/api/client-errors", route => route.fulfill({ status: 204 }));
    await page.route("**/api/items/search-results?**", async route => {
      const params = new URL(route.request().url()).searchParams;
      const query = params.get("q"), offset = Number(params.get("offset") ?? 0);
      assert.equal(params.get("limit"), "12");
      nameRequests.push([query, offset]);
      const reply = data => route.fulfill({ json: { data } });
      if (query === "viejo") {
        await stalePage;
        return reply([game(30, "Resultado anterior")]).catch(() => {});
      }
      if (query === "nuevo") return reply([game(40, "Resultado nuevo")]);
      if (offset === 0) return reply(Array.from({ length: 12 }, (_, index) => game(index + 1)));
      if (offset === 12) {
        if (nameRequests.filter(([q, start]) => q === "juego" && start === 12).length === 1) {
          await failingPage;
          return route.fulfill({ status: 503 });
        }
        return reply(Array.from({ length: 12 }, (_, index) => game(index + 12)));
      }
      return reply(offset === 24 ? [game(23), game(24)] : []);
    });

    const popular = page.getByRole("heading", { name: "Juegos populares", exact: true });
    const input = page.getByLabel("Buscar un juego por nombre");
    const list = page.getByRole("region", { name: "Coincidencias por nombre" });
    const scrollToEnd = () => list.evaluate(node => { node.scrollTop = node.scrollHeight; });
    const visibleRows = () => list.evaluate(node => {
      const bounds = node.getBoundingClientRect();
      return [...node.querySelectorAll(":scope > button")].filter(row => {
        const rect = row.getBoundingClientRect();
        return rect.top >= bounds.top && rect.bottom <= bounds.bottom;
      }).length;
    });
    await page.goto(origin + "/search?tab=radar&tool=mezcla");
    await expect(popular).toBeVisible();
    await input.fill("j");
    await expect(popular).toBeVisible();
    await input.fill("juego");
    await expect(popular).toHaveCount(0);
    await expect(list.getByRole("button")).toHaveCount(12);
    await expect.poll(visibleRows).toBe(10);
    const shortNameRow = await list.getByRole("button", { name: "Elegir Juego 1", exact: true }).boundingBox();
    const longNameRow = await list.getByRole("button", { name: `Elegir ${longName}`, exact: true }).boundingBox();
    assert.ok(shortNameRow && longNameRow && longNameRow.height > shortNameRow.height);
    await page.setViewportSize({ width: 320, height: 360 });
    await expect.poll(visibleRows).toBeLessThan(10);
    assert.ok(await list.evaluate(node => node.scrollHeight > node.clientHeight));
    await page.setViewportSize({ width: 390, height: 1000 });
    await expect.poll(visibleRows).toBe(10);
    assert.deepEqual(nameRequests, [["juego", 0]]);
    await scrollToEnd();
    await expect.poll(() => nameRequests.length).toBe(2);
    await list.evaluate(async node => {
      node.scrollTop = 0;
      await new Promise(requestAnimationFrame);
      node.scrollTop = node.scrollHeight;
      await new Promise(requestAnimationFrame);
    });
    releaseFailure();
    await expect(list.getByRole("button", { name: "Elegir Juego 1", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Reintentar", exact: true }).click();
    await expect(list.getByRole("button", { name: "Elegir Juego 23", exact: true })).toBeVisible();
    await expect(list.getByRole("button", { name: "Elegir Juego 12", exact: true })).toHaveCount(1);
    await scrollToEnd();
    await expect(list.getByRole("button", { name: "Elegir Juego 24", exact: true })).toBeVisible();
    await expect(list.getByRole("button")).toHaveCount(24);
    await scrollToEnd();

    await input.fill("viejo");
    await expect.poll(() => nameRequests.at(-1)).toEqual(["viejo", 0]);
    await input.fill("nuevo");
    const newest = list.getByRole("button", { name: "Elegir Resultado nuevo", exact: true });
    await expect(newest).toBeVisible();
    releaseStale();
    await expect(list.getByRole("button")).toHaveText(["Resultado nuevo"]);
    assert.ok(await list.evaluate(node => node.scrollTop === 0 && node.scrollHeight === node.clientHeight));
    assert.deepEqual(nameRequests, [["juego", 0], ["juego", 12], ["juego", 12], ["juego", 24], ["viejo", 0], ["nuevo", 0]]);

    await input.fill("");
    await expect(popular).toBeVisible();
    await input.fill("nuevo");
    await newest.click();
    await expect(page.getByRole("button", { name: "Quitar Resultado nuevo", exact: true })).toBeVisible();
    await expect(input).toHaveValue("");
    await expect(popular).toBeVisible();

    await page.goto(origin + "/search?tab=radar&tool=similares");
    await expect(popular).toBeVisible();
    await input.fill("nuevo");
    await expect(newest).toBeVisible();
    await expect(popular).toHaveCount(0);
    await input.fill("n");
    await expect(popular).toBeVisible();
  } finally {
    releaseFailure();
    releaseStale();
    await browser.close();
    await server.close();
  }
});

test("popular game cards share seed selection and only load in the pickers", { timeout: 40000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const games = ["Wingspan", "Dixit", "Patchwork", "Azul", "Cascadia", "Hanabi"].map((name, index) => ({
      id: index + 1, canonical_name: name,
    }));
    let popularGames = games;
    let popularRequests = 0;
    await page.route("**/api/items/discovery/popular", route => {
      popularRequests += 1;
      return route.fulfill({ json: { data: popularGames } });
    });
    await page.route("**/api/items/discovery?**", route => {
      const ids = new URL(route.request().url()).searchParams.get("ids").split(",").map(Number);
      return route.fulfill({ json: { data: { seeds: ids.map(id => games.find(game => game.id === id)), results: [] } } });
    });
    const popularity = page.getByRole("heading", { name: "Juegos populares", exact: true }).locator("..");
    const pick = name => popularity.getByRole("button", { name: `Elegir ${name}`, exact: true });

    await page.goto(origin + "/search?tab=radar&tool=mezcla");
    await expect(page.getByLabel("Buscar un juego por nombre")).toBeVisible();
    await expect(pick("Azul")).toBeVisible({ timeout: 5000 });
    const position = await pick("Azul").evaluate(element => {
      element.scrollIntoView({ block: "nearest", inline: "center" });
      const offset = element.parentElement.scrollLeft;
      element.click();
      return offset;
    });
    assert.ok(position > 0);
    await expect(page.getByRole("button", { name: "Quitar Azul" })).toBeVisible();
    const chosen = popularity.getByRole("button", { name: "Ya elegiste Azul", exact: true });
    await expect(chosen).toBeDisabled();
    await expect.poll(() => chosen.evaluate(element => element.parentElement.scrollLeft)).toBe(position);
    await page.keyboard.press("Tab");
    await pick("Cascadia").focus();
    await page.keyboard.press("Enter");
    await expect(pick("Hanabi")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Quitar Hanabi" })).toBeVisible();
    await expect(popularity).toHaveCount(0);
    const findMix = page.getByRole("button", { name: "Encontrar la mezcla" });
    await expect(findMix).toBeFocused();
    await findMix.click();
    await expect(page.getByRole("heading", { name: "Resultados de tu mezcla" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Resultados de tu mezcla" })).toBeVisible();
    assert.equal(popularRequests, 1);

    await page.goto(origin + "/search?tab=radar&tool=similares");
    await page.keyboard.press("Tab");
    await pick("Wingspan").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Si te gustó Wingspan…", exact: true })).toBeFocused();
    await expect(popularity).toHaveCount(0);
    assert.equal(popularRequests, 2);

    popularGames = [games[0]];
    await page.goto(origin + "/search?tab=radar&tool=mezcla");
    await page.keyboard.press("Tab");
    await pick("Wingspan").focus();
    await page.keyboard.press("Enter");
    await expect(popularity.getByRole("button", { name: "Ya elegiste Wingspan", exact: true })).toBeDisabled();
    await expect(page.getByLabel("Buscar un juego por nombre")).toBeFocused();
    assert.equal(popularRequests, 3);
  } finally { await browser.close(); await server.close(); }
});

test("Partida a la medida keeps the five answers and lets people refine the results", { timeout: 40000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const synopsis = "Armen juntos un espectáculo de fuegos artificiales.";
    const queries = [];
    await page.route("**/api/items/discovery/guide?**", route => {
      const q = Object.fromEntries(new URL(route.request().url()).searchParams);
      queries.push(q);
      return route.fulfill({ json: { data: [{
        id: 25, canonical_name: "Hanabi", short_description: synopsis, ...cardStats,
        matched_style: "Juego cooperativo", matched_mood: "Construcción de patrones",
        ...(q.age ? { min_age: 8, language_dependence: 1, minimum_price_mxn: "425", matched_interaction: "Selección abierta" } : {}),
      }] } });
    });
    const next = () => page.getByRole("button", { name: "Siguiente", exact: true }).click();
    const find = () => page.getByRole("button", { name: "Encontrar juegos", exact: true }).click();
    const card = page.getByRole("link", { name: "Hanabi", exact: true });

    await page.goto(origin + "/search?tab=radar");
    await page.getByRole("link", { name: /^Partida a la medida/ }).click();
    await expect(page.getByText("Pregunta 1 de 5", { exact: true })).toBeVisible();
    const players = page.getByRole("combobox", { name: "¿Cuántas personas van a jugar?", exact: true });
    await expect(players).toHaveValue("2");
    assert.deepEqual(await players.locator("option").evaluateAll(options => options.map(option => option.value)), ["1", "2", "3", "4", "5", "6+"]);
    await expect(players.locator('option[value="1"]')).toHaveText("1 persona");
    await expect(players.locator('option[value="6+"]')).toHaveText("6+ personas");
    await players.selectOption("4");
    await page.getByRole("button", { name: "Siguiente", exact: true }).press("Enter");
    await expect(page.getByRole("heading", { name: "¿Cuánto tiempo tienen?", exact: true })).toBeFocused();
    await page.getByLabel("¿Cuánto tiempo tienen?").selectOption("45");
    await next();
    await page.getByLabel("¿Qué tipo de estrategia y reglas prefieren?").selectOption("light");
    await next();
    await page.getByLabel("¿Cómo quieren jugar?").selectOption("cooperative");
    await next();
    await page.getByLabel("¿Qué ambiente buscan?").selectOption("calm");
    await expect(page.getByRole("button", { name: "Añadir detalles opcionales", exact: true })).toBeVisible();
    await find();
    await expect(page.getByRole("heading", { name: "Juegos para tu mesa", exact: true })).toBeFocused();

    const core = { players: "4", minutes: "45", complexity: "light", style: "cooperative", mood: "calm" };
    await expect(card).toHaveAttribute("href", "/game/25/hanabi");
    await expectSearchCardDetails(card, synopsis);
    await expect(card.getByText(/Admite 4 personas \(2–5 jugadores\) · Hasta 25 min · Complejidad 1\.7\/5 · Juego cooperativo/)).toBeVisible();
    await expect(card.getByText(/Ambiente: Construcción de patrones/)).toBeVisible();
    assert.deepEqual(queries.at(-1), core);
    await page.goBack();
    await expect(page.getByLabel("¿Qué ambiente buscan?")).toHaveValue("calm");
    await page.goForward();

    await page.getByRole("link", { name: "Ajustar detalles opcionales", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Detalles opcionales", exact: true })).toBeFocused();
    await page.getByLabel("Edad de la persona más joven, si juegan niñas o niños").fill("8");
    await page.getByLabel("¿Cuánto texto en el juego está bien?", { exact: true }).selectOption("little");
    await page.getByLabel("Presupuesto máximo en pesos mexicanos").fill("500");
    await page.getByLabel("¿Cómo prefieren interactuar?", { exact: true }).selectOption("indirect");
    await find();
    await expect(card.getByText(/Edad recomendada: 8\+ · Sin texto necesario · Oferta desde \$425\.00 MXN · Interacción: Selección abierta/)).toBeVisible();
    assert.deepEqual(queries.at(-1), { ...core, age: "8", reading: "little", budget: "500", interaction: "indirect" });
    await page.reload();
    await expect(card.getByText(/Oferta desde \$425\.00 MXN/)).toBeVisible();

    await page.getByRole("link", { name: "Ajustar detalles opcionales", exact: true }).click();
    await expect(page.getByLabel("Presupuesto máximo en pesos mexicanos")).toHaveValue("500");
    await expect(page.getByLabel("¿Cuánto texto en el juego está bien?", { exact: true })).toHaveValue("little");
    await page.getByRole("button", { name: "Omitir detalles", exact: true }).click();
    await expect(card).toBeVisible();
    assert.deepEqual(queries.at(-1), core);
    await expect(card.getByText(/Oferta desde/)).toHaveCount(0);

    await page.getByRole("link", { name: "Cambiar respuestas", exact: true }).click();
    await expect(players).toHaveValue("4");
    await next();
    await expect(page.getByLabel("¿Cuánto tiempo tienen?")).toHaveValue("45");
    await next();
    await next();
    await expect(page.getByLabel("¿Cómo quieren jugar?")).toHaveValue("cooperative");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  } finally { await browser.close(); await server.close(); }
});

test("Partida a la medida opens legacy result links and skips group play for a solo game", { timeout: 40000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 700 } });
    const queries = [];
    await page.route("**/api/items/discovery/guide?**", route => {
      const q = Object.fromEntries(new URL(route.request().url()).searchParams);
      queries.push(q);
      return route.fulfill({ json: { data: [{
        id: 3, canonical_name: "Isla", ...cardStats, min_players: 1,
        matched_style: q.style === "negotiation" ? "Negociación" : null,
      }] } });
    });
    const url = origin + "/search?tab=radar&tool=brujula&players=3&style=negotiation&ver=resultados";
    await page.goto(url);
    const card = page.getByRole("link", { name: "Isla", exact: true });
    await expect(card.getByText(/Negociación/)).toBeVisible();
    assert.deepEqual(queries.at(-1), { players: "3", style: "negotiation" });

    await page.getByRole("link", { name: "Cambiar respuestas", exact: true }).click();
    const players = page.getByRole("combobox", { name: "¿Cuántas personas van a jugar?", exact: true });
    await expect(players).toHaveValue("3");
    await players.selectOption("1");
    const next = () => page.getByRole("button", { name: "Siguiente", exact: true }).click();
    await next();
    await next();
    await next();
    await expect(page.getByText("Pregunta 4 de 4", { exact: true })).toBeVisible();
    await expect(page.getByLabel("¿Qué ambiente buscan?")).toBeVisible();
    await expect(page.getByLabel("¿Cómo quieren jugar?")).toHaveCount(0);

    await page.getByRole("button", { name: "Encontrar juegos", exact: true }).click();
    await expect(card.getByText(/Admite 1 persona/)).toBeVisible();
    await expect(card.getByText(/Negociación/)).toHaveCount(0);
    assert.deepEqual(queries.at(-1), { players: "1" });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  } finally { await browser.close(); await server.close(); }
});

test("Partida a la medida keeps an exact saved group until continuing with the 6+ choice", { timeout: 40000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const queries = [];
    await page.route("**/api/items/discovery/guide?**", route => {
      queries.push(Object.fromEntries(new URL(route.request().url()).searchParams));
      return route.fulfill({ json: { data: [{ id: 9, canonical_name: "Fiesta grande", min_players: 7, max_players: 10 }] } });
    });
    const find = () => page.getByRole("button", { name: "Encontrar juegos", exact: true }).click();
    const next = () => page.getByRole("button", { name: "Siguiente", exact: true }).click();
    const card = page.getByRole("link", { name: "Fiesta grande", exact: true });

    await page.goto(origin + "/search?tab=radar&tool=brujula&players=8&ver=resultados");
    await expect(card.getByText("Admite 8 personas (7–10 jugadores)", { exact: true })).toBeVisible();
    assert.deepEqual(queries.at(-1), { players: "8" });

    await page.getByRole("link", { name: "Ajustar detalles opcionales", exact: true }).click();
    await page.getByLabel("Presupuesto máximo en pesos mexicanos").fill("1000");
    await find();
    await expect(card).toBeVisible();
    assert.deepEqual(queries.at(-1), { players: "8", budget: "1000" });

    await page.getByRole("link", { name: "Cambiar respuestas", exact: true }).click();
    const players = page.getByRole("combobox", { name: "¿Cuántas personas van a jugar?", exact: true });
    await expect(players).toHaveValue("6+");
    for (let step = 0; step < 4; step++) await next();
    await find();
    await expect(page).toHaveURL(/players=6%2B/);
    await expect(page.getByText(/^6 o más personas/)).toBeVisible();
    await expect(card.getByText("Admite 7–10 jugadores", { exact: true })).toBeVisible();
    assert.deepEqual(queries.at(-1), { players: "6+", budget: "1000" });
    await page.reload();
    await expect(card.getByText("Admite 7–10 jugadores", { exact: true })).toBeVisible();
    assert.equal(queries.at(-1).players, "6+");
  } finally { await browser.close(); await server.close(); }
});

test("similar discovery carries its selected game into an editable, shareable mix", { timeout: 60000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    const synopsis = "Haz patrones mientras cuentas una historia.";
    const games = [
      { id: 1, canonical_name: "Juego 01" }, { id: 52, canonical_name: "Azul" }, { id: 53, canonical_name: "Agrícola" },
    ];
    await page.route("**/api/items/discovery/popular", route => route.fulfill({ json: { data: [] } }));
    await page.route("**/api/items/search-results?**", route => {
      const q = new URL(route.request().url()).searchParams.get("q");
      return route.fulfill({ json: { data: games.filter(game => game.canonical_name === q) } });
    });
    await page.route("**/api/items/discovery?**", route => {
      const ids = new URL(route.request().url()).searchParams.get("ids").split(",").map(Number);
      return route.fulfill({ json: { data: { seeds: ids.map(id=>games.find(game=>game.id===id)), results: [{
        id: 852, canonical_name: "Related Game", canonical_name_es: "Juego relacionado",
        short_description: synopsis, ...cardStats,
        sources: ids.slice(0,2).map((seed_id,index) => ({
          seed_id, traits: [{ kind: "mechanic", name: index === 0 ? "Narración" : "Patrones" }],
        })),
      }] } } });
    });
    await page.goto(origin + "/search?tab=radar");
    await page.getByRole("link", { name: /Si te gustó/ }).click();
    await page.getByLabel("Buscar un juego por nombre").fill("Juego 01");
    await page.getByRole("button", { name: "Elegir Juego 01" }).click();
    await expect(page.getByRole("heading", { name: /Si te gustó Juego 01/ })).toBeVisible();
    const card = page.getByRole("link", { name: "Juego relacionado", exact: true });
    await expectSearchCardDetails(card, synopsis);
    await expect(card.getByText("Related Game", { exact: true })).toBeVisible();
    await expect(card.getByText("De Juego 01 · Narración", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Mezclar con otro juego" }).click();
    await expect(page.getByRole("button", { name: "Quitar Juego 01" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Encontrar la mezcla" })).toBeDisabled();
    for (const name of ["Azul", "Agrícola"]) {
      await page.getByLabel("Buscar un juego por nombre").fill(name);
      await page.getByRole("button", { name: "Elegir " + name }).click();
      await expect(page.getByRole("button", { name: "Quitar " + name })).toBeVisible();
    }
    await page.getByRole("button", { name: "Encontrar la mezcla" }).click();
    await expectSearchCardDetails(card, synopsis);
    await expect(card.getByText("Combina 2 de 3 juegos")).toBeVisible();
    await expect(card.getByText("De Juego 01 · Narración", { exact: true })).toBeVisible();
    await expect(card.getByText("De Azul · Patrones", { exact: true })).toBeVisible();
    const resultsUrl = page.url();
    await page.goto(resultsUrl);
    await expect(page.getByText("Patrones", { exact: false }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Juego relacionado/ })).toHaveAttribute("href", "/game/852/juego-relacionado");
    await page.getByRole("link", { name: "Editar mezcla" }).click();
    await page.getByRole("button", { name: "Quitar Agrícola" }).click();
    await page.getByRole("button", { name: "Encontrar la mezcla" }).click();
    await expect(page.getByText("Combina 2 de 2 juegos")).toBeVisible();
  } finally {
    await browser.close();
    await server.close();
  }
});

test("the Explore switch opens the discovery hub and returns free-text results to the ordinary catalog", { timeout: 60000 }, async () => {
  const server = await startFixtureServer({ catalog: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const prompts = [];
    const synopsis = "Cuiden un bosque usando cartas.";
    const result = { id: 81, canonical_name: "Bosque para dos", short_description: synopsis, ...cardStats };
    const resultWithoutSynopsis = { id: 82, canonical_name: "Isla para dos", short_description: null, ...cardStats };
    await page.route("**/api/items/ludoscopio", route => {
      prompts.push(route.request().postDataJSON().prompt);
      return route.fulfill({ json: { data: [result, resultWithoutSynopsis], meta: { filters: {
        players: null, playtimes: [], durationMin: null, durationMax: null,
        complexityMin: null, complexityMax: null, categoryIds: [], mechanicIds: [],
        theme: null, exactTitle: null, query: null,
      } } } });
    });
    const sections = page.getByRole("navigation", { name: "Secciones de Explorar" });
    const contextBar = page.getByText("Encuentra tu próximo juego", { exact: true }).locator("..");
    const contextSections = contextBar.locator(sections);
    const homeCallout = page.getByRole("main").getByRole("link", { name: "Probar Ludo Radar", exact: true });
    await page.goto(origin);
    await expect(homeCallout).toHaveAttribute("href", "/search?tab=radar");
    await homeCallout.click();
    await expect(page).toHaveURL(`${origin}/search?tab=radar`);
    for (const tool of ["En tus palabras", "Si te gustó…", "La Mezcladora", "Partida a la medida"]) {
      await expect(page.getByRole("main").getByRole("link", { name: tool })).toBeVisible();
    }
    await page.goBack();
    await page.getByRole("button", { name: "Cerrar sugerencia de Ludo Radar" }).click();
    await page.reload();
    await expect(homeCallout).toHaveCount(0);

    await page.goto(`${origin}/search?ludoscopio=open`);
    await expect(page).toHaveURL(`${origin}/search?tab=radar`);
    await page.goBack();
    await expect(page).toHaveURL(`${origin}/`);

    await page.goto(origin + "/categoria/7/estrategia");
    await expect(page.getByPlaceholder("Nombre, temática, mecánica…")).toBeVisible();
    await expect(sections).toHaveCount(0);
    await page.getByRole("link", { name: "Explorar catálogo" }).click();
    await expect(contextSections.getByRole("link", { name: "Búsqueda manual", exact: true })).toHaveAttribute("aria-current", "page");
    await contextSections.getByRole("link", { name: "Ludo Radar" }).click();
    await expect(contextSections.getByRole("link", { name: "Ludo Radar" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: "Ludo Radar", exact: true })).toBeVisible();
    await page.getByRole("link", { name: /En tus palabras/ }).click();
    await page.getByLabel("Describe la experiencia").fill("Cooperativo para dos");
    await page.getByRole("button", { name: "Buscar juegos", exact: true }).click();
    const main = page.getByRole("main");
    await expect(main.locator("p").filter({ hasText: /^Ludo Radar$/ })).toBeVisible();
    await expect(main.getByText("Resultados para “Cooperativo para dos”")).toBeVisible();
    const card = main.getByRole("link", { name: "Bosque para dos", exact: true });
    await expect(card).toHaveAttribute("href", "/game/81/bosque-para-dos");
    await expectSearchCardDetails(card, synopsis);
    await expectSearchCardDetails(main.getByRole("link", { name: "Isla para dos", exact: true }));
    await page.goBack();
    await expect(page.getByLabel("Describe la experiencia")).toHaveValue("Cooperativo para dos");
    await page.goForward();
    await expect(contextSections.getByRole("link", { name: "Ludo Radar" })).toHaveAttribute("aria-current", "page");
    await page.reload();
    await expectSearchCardDetails(card, synopsis);
    assert.deepEqual(prompts, ["Cooperativo para dos"]);
    await contextSections.getByRole("link", { name: "Búsqueda manual", exact: true }).click();
    await expect(contextSections.getByRole("link", { name: "Búsqueda manual", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.locator('[aria-label="Resultados de juegos"] > a').first()).toBeVisible();
    await expect(page.getByText("Resultados para “Cooperativo para dos”")).toHaveCount(0);
    await expect(page).toHaveURL(origin + "/search");
  } finally {
    await browser.close();
    await server.close();
  }
});
