import { expect, test } from "@playwright/test";

test("the footer opens the Ludo Radar About page and its catalog and discovery links work", async ({ page }) => {
  await page.route("**/api/items/filter-options", route => route.fulfill({
    json: { data: { categories: [], mechanics: [] } },
  }));
  await page.route("**/api/items/search-results?*", route => route.fulfill({ json: { data: [] } }));
  await page.goto("/privacidad");

  await page.getByRole("navigation", { name: "Pie de página" })
    .getByRole("link", { name: "¿Qué es Ludo Radar?" }).press("Enter", { timeout: 5000 });
  await expect(page).toHaveURL(/\/que-es-ludo-radar$/);
  await expect(page.getByRole("heading", { level: 1, name: "¿Qué es Ludo Radar?" })).toBeFocused();
  await expect(page).toHaveTitle("¿Qué es Ludo Radar? | Comparador de precios de juegos de mesa");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content",
    "Descubre juegos de mesa y compara precios en más de 80 tiendas de México. Encuentra disponibilidad, ofertas y dónde comprar tus juegos favoritos con Ludo Radar.");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/que-es-ludo-radar$/);

  const response = await page.reload();
  expect(response?.ok()).toBe(true);
  const content = page.getByRole("main");
  await expect(content.getByRole("heading", { level: 1, name: "¿Qué es Ludo Radar?" })).toBeVisible();
  await expect(content.getByText("De «Busco algo para jugar» a «¡Lo quiero ya!»", { exact: true })).toHaveCount(0);
  await expect(content.getByText("Ludo Radar. Tu próxima gran aventura comienza alrededor de una mesa.", { exact: true })).toHaveCount(0);

  const hero = content.getByRole("region", { name: "¿Qué es Ludo Radar?" });
  const toolSummary = hero.getByRole("region", { name: "Herramientas para descubrir juegos" });
  const tools = [
    { name: "En tus palabras", slug: "palabras" },
    { name: "Si te gustó…", slug: "similares" },
    { name: "La Mezcladora", slug: "mezcla" },
    { name: "Partida a la medida", slug: "brujula" },
  ];
  const synopsis = "Guiamos tu búsqueda a través de algunas preguntas.";
  await expect(toolSummary.getByRole("link")).toHaveCount(tools.length);
  await expect(toolSummary.getByText(synopsis, { exact: true })).toBeVisible();
  for (const { name, slug } of tools) {
    const toolLink = toolSummary.getByRole("link", { name: new RegExp(`^${name}`) });
    const path = `/search?tab=radar&tool=${slug}`;
    await expect(toolLink).toHaveAttribute("href", path);
    await toolLink.press("Enter");
    await expect(page).toHaveURL(path);
    await expect(content.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    await page.goBack();
  }

  const catalogLink = hero.getByRole("link", { name: "Explorar catálogo" });
  const discoveryLink = hero.getByRole("link", { name: "Probar el descubridor" });
  const [introBounds, toolBounds, catalogBounds, discoveryBounds] = await Promise.all([
    hero.getByText("Ludo Radar reúne una base de datos", { exact: false }).boundingBox(),
    toolSummary.boundingBox(),
    catalogLink.boundingBox(),
    discoveryLink.boundingBox(),
  ]);
  if (!introBounds || !toolBounds || !catalogBounds || !discoveryBounds) throw new Error("Expected the hero content and both links to render");
  expect(Math.min(catalogBounds.y, discoveryBounds.y))
    .toBeGreaterThanOrEqual(Math.max(introBounds.y + introBounds.height, toolBounds.y + toolBounds.height));

  await catalogLink.click({ timeout: 5000 });
  await expect(page).toHaveURL(/\/search$/);
  const filters = page.getByRole("button", { name: "Filtros", exact: true });
  if (page.viewportSize()!.width < 1024) {
    await expect(filters).toHaveAttribute("aria-expanded", "false");
    await filters.press("Enter");
    await expect(filters).toHaveAttribute("aria-expanded", "true");
  }
  await expect(content.getByText("Jugadores", { exact: true })).toBeVisible();
  await page.goBack();

  await expect(discoveryLink).toHaveAttribute("href", "/search?tab=radar");
  await discoveryLink.click();
  await expect(page).toHaveURL(/\/search\?tab=radar$/);
  await expect(page.getByRole("link", { name: /^En tus palabras/ })).toBeVisible();
  await expect(content.getByText(synopsis, { exact: true })).toBeVisible();
});

test("the About page shows fixed coverage figures without requesting the homepage feed", async ({ page }) => {
  const frontPageRequests: string[] = [];
  await page.route("**/api/front-page", route => {
    frontPageRequests.push(route.request().url());
    return route.fulfill({ json: { data: [], meta: { catalog_product_count: 12345, tracked_store_count: 92 } } });
  });
  await page.goto("/que-es-ludo-radar");

  const comparison = page.getByRole("region", { name: "Compara y encuentra" });
  await expect(comparison.getByText("80+", { exact: true })).toBeVisible();
  await expect(comparison.getByText("Tiendas activas registradas en México", { exact: true })).toBeVisible();
  await expect(comparison.getByText("≈11,000", { exact: true })).toBeVisible();
  expect(frontPageRequests).toEqual([]);
});
