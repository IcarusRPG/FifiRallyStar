// Capturas em zoom do CR7 (reta, curvas leves/fortes, salto) no PC e no celular 844x390.
// Uso: node tools/car-shots.mjs ROTULO [URL]   → test-shots/carro-ROTULO-*.png e um painel único
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'test-shots');
mkdirSync(OUT, { recursive: true });
const label = process.argv[2] || 'atual';
let BASE = process.argv[3];
let server = null;
if (!BASE) {
  BASE = 'http://127.0.0.1:8799/';
  server = spawn('python', ['-m', 'http.server', '8799', '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1200));
}

const DEVICES = [
  { name: 'pc', viewport: { width: 1920, height: 1080 }, dpr: 1, touch: false },
  { name: 'cel844', viewport: { width: 844, height: 390 }, dpr: 3, touch: true },
];
// turn: valor do ângulo pedido (-7..7); o jogo pode limitar
const CASES = [
  { id: 'reta', turn: 0 },
  { id: 'curva-leve-esq', turn: -2 },
  { id: 'curva-leve-dir', turn: 2 },
  { id: 'curva-forte-esq', turn: -7 },
  { id: 'curva-forte-dir', turn: 7 },
  { id: 'salto', turn: 0, air: true },
];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
for (const d of DEVICES) {
  const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, hasTouch: d.touch, isMobile: d.touch });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(`${BASE}?tela=corrida&mapa=goias`);
  await page.waitForFunction(() => window.__app?.screenName === 'corrida' && window.__app.screen.race, null, { timeout: 30000 });
  // reta plana logo depois da largada, parado no lugar, loop de update congelado
  await page.evaluate(() => {
    const s = window.__app.screen; const r = s.race;
    s.update = () => {};
    r.state = 'racing'; r.cd = -1; r.goBanner = 0;
    r.player.z = (r.track.startSeg + 40) * 200 - 922;
    r.player.speed = 0; r.particles = [];
  });
  for (const c of CASES) {
    await page.evaluate((c) => {
      const p = window.__app.screen.race.player;
      p.turn = c.turn; p.drift = 0; p.bounce = 0; p.shake = 0;
      if (c.air) { p.air = { t: 0.3, dur: 0.6, peak: 170 }; p.lift = 150; } else { p.air = null; p.lift = 0; }
    }, c);
    await page.waitForTimeout(250);
    const clip = await page.evaluate(() => {
      const app = window.__app; const r = document.getElementById('jogo').getBoundingClientRect();
      const k = r.width / app.W;
      return { x: r.left + (app.W / 2 - 120) * k, y: r.top + 200 * k, width: 240 * k, height: 160 * k };
    });
    await page.screenshot({ path: join(OUT, `carro-${label}-${d.name}-${c.id}.png`), clip });
  }
  await page.screenshot({ path: join(OUT, `carro-${label}-${d.name}-tela.png`) });
  if (errs.length) console.log(d.name, 'ERROS:', errs);
  await ctx.close();
}
await browser.close();
if (server) server.kill();
console.log('ok', label);
