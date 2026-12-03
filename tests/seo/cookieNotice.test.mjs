import test from "node:test";
import { chromium, expect } from "@playwright/test";
import { startFixtureServer } from "./fixture-server.mjs";

test("cookie notice fits on mobile and remembers dismissal", { timeout: 60000 }, async () => {
  const server = await startFixtureServer();
  try {
    const browser = await chromium.launch({ channel: "chrome", headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
      await page.goto("http://127.0.0.1:5175/game/851/dixit");
      const notice = page.getByRole("region", { name: "Uso de cookies" });
      await expect(notice).toBeInViewport({ ratio: 1 });
      const noticeBounds = await notice.boundingBox();
      const feedbackBounds = await page.getByRole("button", { name: "Ayúdanos a mejorar" }).boundingBox();
      expect(noticeBounds.y + noticeBounds.height).toBeLessThan(feedbackBounds.y);
      await notice.getByRole("link", { name: "Consulta el aviso de privacidad" }).click();
      await page.waitForURL("**/privacidad");
      await expect(notice).toBeVisible();
      await notice.getByRole("button", { name: "Aceptar", exact: true }).click();
      await expect(notice).toHaveCount(0);
      await page.reload();
      await page.getByRole("button", { name: "Ayúdanos a mejorar" }).click();
      await expect(page.getByRole("dialog", { name: "Ayúdanos a mejorar" })).toBeVisible();
      await expect(notice).toHaveCount(0);
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
});
