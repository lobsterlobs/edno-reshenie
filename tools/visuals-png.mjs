#!/usr/bin/env node
// PNG 1080x1350 (за социалните мрежи) от SVG визуализациите в public/img/visuals/.
//   node tools/visuals-png.mjs              всички
//   node tools/visuals-png.mjs v-13         само една
//   --check                                 не записва, а сравнява с наличните PNG (пикселна разлика)
// Нужен е Chromium: `npx playwright install chromium` или CHROME=<път до Chrome>.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const only = argv.filter((a) => !a.startsWith('--'));
const check = argv.includes('--check');
const dir = path.resolve('public/img/visuals');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.svg') && (!only.length || only.some((o) => f.startsWith(o))));
let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('playwright-core')); }
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
let worst = 0;
for (const f of files) {
  const svg = path.join(dir, f);
  // SVG-ът се отваря директно (като <img> вградените шрифтове не винаги се зареждат).
  await page.goto(pathToFileURL(svg).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  const buf = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1080, height: 1350 } });
  const png = path.join(dir, 'png', f.replace(/\.svg$/, '.png'));
  if (check) {
    await page.goto('about:blank');
    const diff = await page.evaluate(async ([a, b]) => {
      const load = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = s; });
      const [x, y] = await Promise.all([load(a), load(b)]);
      const c = (im) => { const k = document.createElement('canvas'); k.width = 1080; k.height = 1350; const g = k.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, 1080, 1350).data; };
      const p = c(x), q = c(y); let n = 0;
      for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 30) n++;
      return n / (p.length / 4);
    }, ['data:image/png;base64,' + buf.toString('base64'), 'data:image/png;base64,' + fs.readFileSync(png).toString('base64')]);
    worst = Math.max(worst, diff);
    console.log(`${f}: ${(diff * 100).toFixed(2)}% различни пиксела`);
  } else {
    fs.writeFileSync(png, buf);
    console.log('[png] ' + path.relative(process.cwd(), png));
  }
}
await browser.close();
if (check) console.log(`Най-голяма разлика: ${(worst * 100).toFixed(2)}%`);
