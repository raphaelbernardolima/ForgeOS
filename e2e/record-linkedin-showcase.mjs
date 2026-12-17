/**
 * ForgeOS — Automated LinkedIn Showcase Video Recorder (Playwright + Chromium WebGL)
 * Opens the live app, builds a multi-part scene interactively (Command Palette Mansion,
 * Minecraft-style Face-Snap blocks, 2nd Floor Workplane, Day -> Sunset -> Night lights,
 * Cinema 360° orbit & Client Presentation Mode) and exports a clean .webm video.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const TARGET_URL = process.env.E2E_BASE_URL || 'https://forgeos-rosy.vercel.app';
const OUT_DIR = path.resolve('showcase');
const ARTIFACT_VIDEO =
  'C:\\Users\\clayt\\.gemini\\antigravity\\brain\\2dc17d41-446f-40cb-9733-7eeb41908526\\forgeos_linkedin_showcase.webm';

async function smoothOrbit(page, cx, cy, dx, dy, steps = 12) {
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(cx + (dx * i) / steps, cy + (dy * i) / steps);
    await page.waitForTimeout(45);
  }
  await page.mouse.up();
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--enable-webgl',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader',
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
    recordVideo: {
      dir: OUT_DIR,
      size: { width: 1280, height: 720 },
    },
  });

  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const consoleErrors = [];
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });

  console.log('1/6 Loading ForgeOS...');
  await page.goto(TARGET_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  // Dismiss Welcome card cleanly
  const quickClose = page.locator('button[title="Fechar guia rápido"]');
  if (await quickClose.isVisible().catch(() => false)) {
    await quickClose.click();
    await page.waitForTimeout(250);
  }

  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.52;

  // 1. Open Ctrl+K Command Palette and spawn "mansão 12x8m concreto"
  console.log('2/6 Spawning Mansion via Ctrl+K...');
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(500);
  await page.keyboard.type('mansão 12x8m concreto', { delay: 35 });
  await page.waitForTimeout(350);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1400);

  // 2. Smooth architectural orbit around the Mansion
  console.log('3/6 Orbiting Mansion...');
  await smoothOrbit(page, cx, cy, -180, -35, 14);
  await page.waitForTimeout(500);

  // 3. Minecraft-style Free Block Builder (E): place Wood Deck (4) & Glass (5) & LED Spot (9)
  console.log('4/6 Building blocks in Place mode (E)...');
  await page.keyboard.press('e');
  await page.waitForTimeout(500);
  await page.keyboard.press('4');
  await page.mouse.move(cx - 110, cy + 80, { steps: 8 });
  await page.mouse.click(cx - 110, cy + 80);
  await page.waitForTimeout(450);

  await page.keyboard.press('5');
  await page.keyboard.press(' '); // rotate 90°
  await page.mouse.move(cx + 80, cy + 40, { steps: 8 });
  await page.mouse.click(cx + 80, cy + 40);
  await page.waitForTimeout(450);

  await page.keyboard.press('9');
  await page.mouse.move(cx, cy - 20, { steps: 6 });
  await page.mouse.click(cx, cy - 20);
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');

  // 4. Show 2º Andar 2.8m Workplane briefly
  console.log('5/6 Toggling 2nd Floor & Day/Sunset/Night...');
  await page.locator('button[title*="Nível / Andar"]').click();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: '2º Andar 2.8m' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Térreo 0m' }).click();
  await page.locator('button[title*="Nível / Andar"]').click();
  await page.waitForTimeout(300);

  // 5. Atmosphere Showcase: Day -> Sunset -> Night (interior lights glow!) -> Day
  const moodBtn = page.locator('button[title*="Atmosfera:"]');
  await moodBtn.click(); // Sunset
  await page.waitForTimeout(1200);
  await moodBtn.click(); // Night
  await smoothOrbit(page, cx, cy, 130, -20, 12);
  await page.waitForTimeout(1200);
  await moodBtn.click(); // Back to Day
  await page.waitForTimeout(700);

  // 6. Client Presentation Mode
  console.log('6/6 Client Presentation Mode...');
  await page.getByRole('button', { name: 'Exportar' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /Pré-visualizar Modo Cliente/i }).click();
  await page.waitForTimeout(1400);
  await smoothOrbit(page, cx, cy, -150, 15, 14);
  await page.waitForTimeout(900);

  const videoPath = await page.video().path();
  await context.close();
  await browser.close();

  const localFinal = path.join(OUT_DIR, 'forgeos_linkedin_showcase.webm');
  fs.copyFileSync(videoPath, localFinal);
  fs.copyFileSync(videoPath, ARTIFACT_VIDEO);
  if (videoPath !== localFinal) {
    fs.unlinkSync(videoPath);
  }

  console.log(`VIDEO_SAVED=${localFinal}`);
  console.log(`ARTIFACT_VIDEO=${ARTIFACT_VIDEO}`);
  console.log(`CONSOLE_ERRORS=${JSON.stringify(consoleErrors)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
