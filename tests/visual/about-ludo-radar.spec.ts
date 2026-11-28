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
  await expect(page).toHaveTitle("¿Qué es Ludo Radar?");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/que-es-ludo-radar$/);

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
