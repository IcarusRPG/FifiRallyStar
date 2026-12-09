// Testes automatizados com Playwright: capturas em computador/celular, console sem erros
// e corridas completas com piloto automático nos 2 mapas.
// Uso: node tools/test-playwright.mjs [URL]   (sem URL, sobe um servidor local na porta 8798)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'test-shots');
mkdirSync(OUT, { recursive: true });

let server = null;
let BASE = process.argv[2];
if (!BASE) {
  BASE = 'http://127.0.0.1:8798/';
  server = spawn('python', ['-m', 'http.server', '8798', '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1200));
}

const DEVICES = [
  { name: 'pc-1920x1080', viewport: { width: 1920, height: 1080 }, dpr: 1, touch: false },
  { name: 'iphone-844x390', viewport: { width: 844, height: 390 }, dpr: 3, touch: true },
  { name: 'android-915x412', viewport: { width: 915, height: 412 }, dpr: 2.625, touch: true },
  { name: 'retrato-390x844', viewport: { width: 390, height: 844 }, dpr: 3, touch: true, portrait: true },
];

const report = { base: BASE, devices: {}, races: {}, errors: [] };
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function shot(page, name) {
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
}
const goto = (page, screen, params = {}) => page.evaluate(([s, p]) => window.__app.goto(s, p), [screen, params]);
const waitReady = (page) => page.waitForFunction(() => window.__app && window.__app.screenName && document.querySelector('#jogo') && window.__app.screen && (window.__app.screenName !== 'carregando' || window.__app.screen.ready), null, { timeout: 30000 });

for (const d of DEVICES) {
  const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, hasTouch: d.touch, isMobile: d.touch });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(String(e)));
  const t0 = Date.now();
  await page.goto(BASE);
  await waitReady(page);
  const loadMs = Date.now() - t0;
  const info = { loadMs };
  if (d.portrait) {
    await page.waitForTimeout(300);
    info.gireVisivel = await page.evaluate(() => getComputedStyle(document.getElementById('gire')).display !== 'none');
    await shot(page, `${d.name}-gire`);
    report.devices[d.name] = { ...info, errors: errs };
    await ctx.close();
    continue;
  }
  await shot(page, `${d.name}-01-carregando`);
  if (d.touch) await page.touchscreen.tap(d.viewport.width / 2, d.viewport.height / 2); else await page.mouse.click(d.viewport.width / 2, d.viewport.height / 2);
  await page.waitForTimeout(3600);
  await shot(page, `${d.name}-02-titulo`);
  await goto(page, 'menu'); await shot(page, `${d.name}-03-menu`);
  await goto(page, 'mapa'); await shot(page, `${d.name}-04-mapa`);
  await goto(page, 'prelargada', { map: 'goias' }); await shot(page, `${d.name}-05-prelargada`);
  await goto(page, 'opcoes', { from: 'menu' }); await shot(page, `${d.name}-06-opcoes`);
  await goto(page, 'ranking'); await shot(page, `${d.name}-07-ranking`);
  await goto(page, 'creditos'); await shot(page, `${d.name}-08-creditos`);

  for (const map of ['goias', 'jalapao']) {
    await goto(page, 'corrida', { map });
    await page.waitForTimeout(800);
    await shot(page, `${d.name}-10-${map}-largada`);
    // congela o loop e posiciona o carro em pontos de interesse
    const pos = await page.evaluate(async () => {
      const app = window.__app; const r = app.screen.race; const m = await import('./js/race.js');
      app.screen._orig = app.screen.update;
      app.screen.update = () => {};
      r.cd = -0.01; r.state = 'racing';
      const run = (s) => { for (let i = 0; i < s * 60; i++) r.update(1 / 60, m.autoInput(r, 1)); };
      run(12);
      return { kmh: Math.round(r.player.kmh) };
    });
    await shot(page, `${d.name}-11-${map}-reta`);
    await page.evaluate(async () => {
      const r = window.__app.screen.race; const m = await import('./js/race.js');
      const n = r.track.notes.find((x) => x.kind === 'curva' && x.n <= 4);
      r.player.z = (n.seg + 30) * 200 - 922; r.player.speed = 150 * 60;
      for (let i = 0; i < 20; i++) r.update(1 / 60, m.autoInput(r, 1));
    });
    await shot(page, `${d.name}-12-${map}-curva`);
    await page.evaluate(async () => {
      const r = window.__app.screen.race; const m = await import('./js/race.js');
      const j = [...r.track.jumps][0];
      r.player.z = (j - 25) * 200 - 922; r.player.speed = 185 * 60; r.player.jumpsDone.clear();
      for (let i = 0; i < 400 && !(r.player.air && r.player.air.t > 0.25); i++) r.update(1 / 60, m.autoInput(r, 1));
    });
    await shot(page, `${d.name}-13-${map}-salto`);
    await page.evaluate(async () => {
      const r = window.__app.screen.race; const m = await import('./js/race.js');
      r.player.z += 300 * 200; r.player.speed = 160 * 60;
      const rv = r.rivals.find((x) => !x.passed) || r.rivals[0];
      rv.z = r.player.worldZ + 1800; rv.passed = false; rv.x = 0.15;
      for (let i = 0; i < 30; i++) r.update(1 / 60, m.autoInput(r, 1));
    });
    await shot(page, `${d.name}-14-${map}-rival`);
    // termina a corrida e vai para o resultado
    await page.evaluate(async () => {
      const app = window.__app; const r = app.screen.race; const m = await import('./js/race.js');
      r.player.z = r.track.finishZ - 922 - 40 * 200; r.player.speed = 170 * 60;
      for (let i = 0; i < 60 * 8 && !r.done; i++) r.update(1 / 60, m.autoInput(r, 1));
    });
    // devolve o update original da tela para fechar a corrida
    await page.evaluate(() => { const s = window.__app.screen; s.update = s._orig; });
    await page.waitForTimeout(1200);
    await shot(page, `${d.name}-15-${map}-resultado`);
    info[map] = pos;
  }
  info.fps = await page.evaluate(() => ({ fps: window.__app.fps, workMs: window.__app.workMs, drawDist: window.__app.perf.drawDist }));
  report.devices[d.name] = { ...info, errors: errs };
  await ctx.close();
}

// corridas completas automatizadas (ritmo bom e ritmo médio)
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(BASE);
  await waitReady(page);
  report.races = await page.evaluate(async () => {
    const m = await import('./js/race.js');
    const { TRACK_ORDER } = await import('./js/tracks.js');
    const out = {};
    for (const id of TRACK_ORDER) {
      out[id] = { bom: m.simulateRace(id, 1), medio: m.simulateRace(id, 0.75) };
    }
    return out;
  });
  report.races.errors = errs;
  await ctx.close();
}

await browser.close();
if (server) server.kill();
writeFileSync(join(OUT, 'relatorio.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
