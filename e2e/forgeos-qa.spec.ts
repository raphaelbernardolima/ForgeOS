import { expect, test } from '@playwright/test';

test.describe('ForgeOS Real-Browser E2E QA', () => {
  test('boots cleanly, builds blocks in Place mode (E), toggles levels/moods, Ctrl+A/Delete/Undo & Client Mode with zero errors', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });

    await page.goto('/', { waitUntil: 'networkidle' });

    // Dismiss WelcomeQuickStart if visible
    const quickClose = page.locator('button[title="Fechar guia rápido"]');
    if (await quickClose.isVisible().catch(() => false)) {
      await quickClose.click();
    }

    // 1. Verify WebGL 3D Canvas is mounted and sized
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(600);
    expect(box!.height).toBeGreaterThan(400);

    // 2. Activate Minecraft-style Free Block Builder (E), switch to slot 4 (Madeira), place a block
    await page.keyboard.press('e');
    await expect(page.getByText(/Construtor Livre \(E\)/i).first()).toBeVisible();
    await page.keyboard.press('4');
    await page.mouse.move(box!.x + box!.width * 0.5, box!.y + box!.height * 0.55);
    await page.mouse.click(box!.x + box!.width * 0.5, box!.y + box!.height * 0.55);
    await page.keyboard.press('Escape');

    // 3. Switch Level / Workplane to 2º Andar 2.8m and back to Térreo 0m
    await page.locator('button[title*="Nível / Andar"]').click();
    await page.getByRole('button', { name: '2º Andar 2.8m' }).click();
    await expect(page.locator('button[title*="2.8"]').or(page.locator('button[title*="2800"]'))).toBeVisible();
    await page.getByRole('button', { name: 'Térreo 0m' }).click();

    // 4. Open Peças tab & verify Select All (Ctrl+A) + Delete + Undo (Ctrl+Z)
    await page.getByRole('button', { name: 'Peças' }).click();
    await expect(page.getByRole('button', { name: /Selecionar Tudo/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Limpar Tudo/i })).toBeVisible();

    await page.getByRole('button', { name: /Selecionar Tudo/i }).click();
    await expect(page.getByText(/peças selecionadas/i)).toBeVisible();
    await page.keyboard.press('Delete');
    await page.keyboard.press('Control+z');

    // 5. Test Lighting Mood toggle (Day -> Sunset -> Night -> Day)
    const moodBtn = page.locator('button[title*="Atmosfera:"]');
    await moodBtn.click();
    await moodBtn.click();
    await moodBtn.click();

    // 6. Test Client Presentation Mode via Exportar menu
    await page.getByRole('button', { name: 'Exportar' }).click();
    await page.getByRole('button', { name: /Pré-visualizar Modo Cliente/i }).click();
    await expect(page.getByRole('button', { name: /Ver Orçamento Detalhado/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Aprovar via WhatsApp/i })).toBeVisible();
    await page.getByRole('button', { name: /Abrir no Editor CAD/i }).click();

    expect(errors).toEqual([]);
  });
});
