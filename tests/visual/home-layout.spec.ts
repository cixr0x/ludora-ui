import { expect, test, type Page } from "@playwright/test";

const svgCover = (label: string, background: string, width = 320, height = 320) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect width="100%" height="100%" rx="12" fill="${background}" />
      <circle cx="${width * 0.75}" cy="${height * 0.25}" r="${Math.min(width, height) * 0.16}" fill="rgba(255,255,255,0.2)" />
      <text x="50%" y="54%" fill="white" font-family="Arial, sans-serif" font-size="${Math.min(width, height) * 0.13}" font-weight="700" text-anchor="middle">${label}</text>
    </svg>
  `)}`;

const game = (
  id: number,
  name: string,
  background: string,
  width = 320,
  height = 320,
) => ({
  id,
  canonical_name: name,
  image_url: svgCover(name, background, width, height),
});

const frontPageRows = [
  {
    id: 1,
    category_type: "category",
    category_id: 1,
    category_name: "Party Game",
    title: "Party Game",
    order: 1,
    products: [
      game(101, "Fiesta", "#a21caf", 240, 320),
      game(102, "Color", "#0f766e"),
      game(103, "Ritmo", "#c2410c", 360, 240),
      game(104, "Risas", "#1d4ed8"),
      game(105, "Mímica", "#7e22ce", 240, 320),
    ],
  },
  {
    id: 2,
    category_type: "category",
    category_id: 2,
    category_name: "Cooperative",
    category_name_es: "Cooperativos",
    title: "Cooperative",
    title_display: "Cooperativos",
    order: 2,
    products: [
      game(201, "Equipo", "#0369a1", 360, 240),
      game(202, "Rescate", "#be123c", 240, 320),
      game(203, "Misión", "#4d7c0f"),
      game(204, "Alianza", "#6d28d9", 360, 240),
      game(205, "Juntos", "#b45309"),
    ],
  },
  {
    id: 3,
    category_type: "category",
    category_id: 3,
    category_name: "Strategy",
    category_name_es: "Estrategia",
    title: "Strategy",
    title_display: "Estrategia",
    order: 3,
    products: [
      game(301, "Reinos", "#4338ca"),
      game(302, "Mercado", "#047857", 240, 320),
      game(303, "Imperio", "#b91c1c", 360, 240),
      game(304, "Ciudad", "#a16207"),
      game(305, "Conquista", "#475569"),
    ],
  },
];

async function mockCatalog(page: Page) {
  await page.route("https://ludora.s3.us-east-2.amazonaws.com/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" />',
    }),
  );
  await page.route("**/api/front-page", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        data: frontPageRows,
        meta: { catalog_product_count: 15247, tracked_store_count: 42 },
      }),
    }),
  );
  await page.route("**/api/events/banner", (route) =>
    route.fulfill({ json: { data: null } }),
  );
  await page.route("**/api/items/filter-options", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          categories: [
            { id: 1, name: "Party Game", name_es: "Fiesta" },
            { id: 2, name: "Cooperative", name_es: "Cooperativos" },
            { id: 3, name: "Strategy", name_es: "Estrategia" },
          ],
          mechanics: [],
        },
      }),
    }),
  );
}

test("home catalog keeps its responsive visual layout", async ({ page }) => {
  await mockCatalog(page);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("region", { name: "Uso de cookies" })
    .getByRole("button", { name: "Aceptar", exact: true }).click();

  const renderedRows = page.locator('[data-row-image-status="visible"]');
  await expect(renderedRows).toHaveCount(frontPageRows.length);

  for (let index = 0; index < frontPageRows.length; index += 1) {
    await expect(renderedRows.nth(index)).toHaveAttribute("data-row-pending-visible-count", "0");
  }

  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot("home-catalog.png", {
    animations: "disabled",
    caret: "hide",
    scale: "css",
  });
});

test("long shelves load the last game at enlarged text sizes", async ({ page }) => {
  await mockCatalog(page);
  const products = Array.from({ length: 150 }, (_, index) => game(index + 1, `Juego ${index + 1}`, "#4338ca"));
  await page.route("**/api/front-page", route => route.fulfill({
    json: { data: [{ ...frontPageRows[0], products }] },
  }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.addStyleTag({ content: "html { font-size: 24px; }" });
  const shelf = page.locator('[data-row-image-status="visible"]');
  await expect(shelf).toBeVisible();
  const next = page.getByRole("main").getByRole("button", { name: "Desplazar a la derecha" });
  if (page.viewportSize()!.width >= 768) {
    await next.press("Enter");
    await expect(page.getByRole("main").getByRole("button", { name: "Desplazar a la izquierda" })).toBeEnabled();
  }
  await shelf.evaluate(row => {
    const rail = row.parentElement!.parentElement!;
    rail.scrollLeft = rail.scrollWidth;
  });
  const last = shelf.getByRole("link", { name: "Juego 150" });
  await expect(last).toBeInViewport();
  await expect(last.getByRole("img")).toBeVisible();
  await expect(shelf).toHaveAttribute("data-row-pending-visible-count", "0");
});

test("the enlarged cover closes by pointer and keyboard and returns focus to the game", async ({ page }) => {
  await mockCatalog(page);
  await page.route("**/api/items/101", route => route.fulfill({ json: { data: frontPageRows[0].products[0] } }));
  await page.route("**/api/items/101/*", route => route.fulfill({ json: { data: [] } }));
  await page.goto("/game/101/fiesta");
  const cover = page.getByRole("button", { name: "Ver imagen ampliada de Fiesta" });
  const dialog = page.getByRole("dialog", { name: "Imagen ampliada de Fiesta" });
  await cover.click();
  await dialog.getByRole("button", { name: "Cerrar imagen ampliada" }).click();
  await expect(cover).toBeFocused();
  await cover.press("Enter");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("img", { name: "Fiesta" }).click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(8, 8);
  await expect(cover).toBeFocused();
  await cover.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(cover).toBeFocused();
});

test("filter selection survives closing the panel and resizing between layouts", async ({ page }) => {
  await mockCatalog(page);
  await page.route("**/api/items/search-results?*", route => route.fulfill({
    json: { data: frontPageRows[0].products },
  }));
  await page.goto("/search");
  const filters = page.getByRole("button", { name: "Filtros", exact: true });
  const players = page.locator("aside").getByRole("button", { name: "3", exact: true }).first();
  if (page.viewportSize()!.width < 1024) await filters.click();
  await players.click();
  await expect(page).toHaveURL(/players=3/);
  await expect(players).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  if (await filters.getAttribute("aria-expanded") === "true") await filters.click();
  await expect(filters).toHaveAccessibleDescription("1 filtro activo");
  await expect(players).toBeHidden();
  await expect(page.getByRole("link", { name: "Fiesta", exact: true })).toBeInViewport();
  await filters.press("Enter");
  await expect(players).toHaveAttribute("aria-pressed", "true");
  await filters.click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(filters).toBeHidden();
  await expect(players).toBeVisible();
  await expect(players).toHaveAttribute("aria-pressed", "true");
});
