import { test, expect } from "@playwright/test";
import sharp from "sharp";
test("busca, salvos, cadastro, edição e exclusão", async ({ page }) => {
  await page.route(/^https:\/\//, (r) => r.abort());
  await page.goto("/");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await expect(page.locator("article")).toHaveCount(8);
  await page.locator("#term").fill("sertao");
  await expect(page.locator("article")).toHaveCount(1);
  await button("Salvar local").click();
  await button("Salvos").click();
  await expect(page.locator("article")).toHaveCount(1);
  await button("Adicionar local").click();
  await page.locator("[name=name]").fill("Cantina da Praça");
  await page.locator("[name=address]").fill("Rua do Mercado, 10");
  await page.locator("[name=photo]").setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 40, height: 40, channels: 3, background: "#fc0" },
    })
      .png()
      .toBuffer(),
  });
  await page.locator("#mini").click({ position: { x: 60, y: 90 } });
  await page.locator("dialog button[type=submit]").click();
  await page.getByText("Cantina da Praça", { exact: true }).click();
  await button("Editar").click();
  await page.locator("[name=name]").fill("Cantina Nova");
  await page.locator("dialog button[type=submit]").click();
  await page.reload();
  await button("Meus locais").click();
  await page.getByText("Cantina Nova", { exact: true }).click();
  await button("Excluir").click();
  await button("Confirmar exclusão").click();
  await expect(page.locator("article")).toHaveCount(0);
});
