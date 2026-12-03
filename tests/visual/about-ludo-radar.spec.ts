import { expect, test } from "@playwright/test";

test("the footer opens the Ludo Radar About page and its catalog and discovery links work", async ({ page }) => {
  await page.route("**/api/front-page", route => route.fulfill({
    json: { data: [], meta: { catalog_product_count: 12345, tracked_store_count: 92 } },
  }));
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
  const comparison = page.getByRole("region", { name: "Compara y encuentra" });
  await expect(comparison.getByText("92", { exact: true })).toBeVisible();
  await expect(comparison.getByText("Tiendas de México en seguimiento", { exact: true })).toBeVisible();
  await expect(comparison.getByText("12,345", { exact: true })).toBeVisible();

  const response = await page.reload();
  expect(response?.ok()).toBe(true);
  const content = page.getByRole("main");
  await expect(content.getByRole("heading", { level: 1, name: "¿Qué es Ludo Radar?" })).toBeVisible();
  await content.getByRole("link", { name: "Explorar catálogo" }).click({ timeout: 5000 });
  await expect(page).toHaveURL(/\/search$/);
  await expect(content.getByText("Jugadores", { exact: true })).toBeVisible();
  await page.goBack();

  await content.getByRole("link", { name: "Probar el descubridor" }).click();
  await expect(page.getByRole("dialog", { name: "Ludo Radar" })
    .getByRole("textbox", { name: "Describe la experiencia" })).toBeVisible();
});

test("the About page shows approximate coverage if the catalog feed is unavailable", async ({ page }) => {
  await page.route("**/api/front-page", route => route.fulfill({ status: 503 }));
  const frontPageResponse = page.waitForResponse(response => new URL(response.url()).pathname === "/api/front-page");
  await page.goto("/que-es-ludo-radar");
  expect((await frontPageResponse).status()).toBe(503);

  const comparison = page.getByRole("region", { name: "Compara y encuentra" });
  await expect(comparison.getByText("80+", { exact: true })).toBeVisible();
  await expect(comparison.getByText("Tiendas activas registradas en México", { exact: true })).toBeVisible();
  await expect(comparison.getByText("≈11,000", { exact: true })).toBeVisible();
});
