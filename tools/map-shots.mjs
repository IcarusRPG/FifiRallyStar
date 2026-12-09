// Capturas de um mapa em pontos-chave (largada, vau, ponte, bichos, curva fechada, chegada, resultado)
// no PC 1920x1080 e no celular 844x390 e 915x412.
// Uso: node tools/map-shots.mjs [mapa] [URL]   → test-shots/mapa-<mapa>-<aparelho>-<ponto>.png
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'test-shots');
mkdirSync(OUT, { recursive: true });
const MAP = process.argv[2] || 'pantanal';
let BASE = process.argv[3];
let server = null;
if (!BASE) {
  BASE = 'http://127.0.0.1:8796/';
  server = spawn('python', ['-m', 'http.server', '8796', '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1500));
}
const DEVICES = [
  { name: 'pc', viewport: { width: 1920, height: 1080 }, dpr: 1, touch: false },
  { name: 'cel844', viewport: { width: 844, height: 390 }, dpr: 3, touch: true },
  { name: 'cel915', viewport: { width: 915, height: 412 }, dpr: 2.6, touch: true },
];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
for (const d of DEVICES) {
  const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, hasTouch: d.touch, isMobile: d.touch });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${d.name}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${d.name}: ${m.text()}`); });
  await page.goto(`${BASE}?tela=corrida&mapa=${MAP}`);
  await page.waitForFunction(() => window.__app?.screenName === 'corrida' && window.__app.screen.race, null, { timeout: 30000 });
  // pontos do traçado a partir das notas do navegador
  const points = await page.evaluate(() => {
    const t = window.__app.screen.race.track;
    const n = (f) => t.notes.find(f)?.seg;
    const vaus = t.notes.filter((x) => x.alerta === 'vau').map((x) => x.seg);
    return {
      largada: t.startSeg - 18,
      vau: vaus[0] + 6,
      ponte: n((x) => x.alerta === 'ponte') + 20,
      vau2: vaus[1] + 30,
      bichos: n((x) => x.alerta === 'cuidado') + 40,
      curva: n((x) => x.kind === 'curva' && x.n === 2) + 12,
      chegada: t.finishSeg - 30,
    };
  });
  for (const [nome, seg] of Object.entries(points)) {
    if (!Number.isFinite(seg)) continue;
    await page.evaluate((seg) => {
      const app = window.__app; const r = app.screen.race;
      app.autopilot = 1;
      r.state = 'racing'; r.cd = -1; r.goBanner = 0; r.time = 60;
      // recua o equivalente aos 0,7 s que o piloto automático anda antes da captura
      r.player.z = seg * 200 - 922 - 1200 - 120 * 60 * 0.7; r.player.x = 0; r.player.speed = 120 * 60; r.player.air = null;
      r.particles = []; r.drops = []; r.messages = []; r.note = null;
      for (const rv of r.rivals) rv.passed = rv.z < r.player.worldZ;
      r.announced = new Set(r.track.notes.filter((n) => n.seg < seg - 30));
    }, seg);
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(OUT, `mapa-${MAP}-${d.name}-${nome}.png`) });
  }
  // bicho fugindo: tuiuiú e jacaré atingidos (sem dano, só fogem)
  if (points.bichos) {
    await page.evaluate((seg) => {
      const app = window.__app; const r = app.screen.race;
      app.autopilot = 0;
      r.state = 'racing'; r.player.speed = 0; r.player.z = seg * 200 - 922;
      const near = [];
      for (let i = seg + 3; i < seg + 40; i++) for (const sp of r.track.segs[i].sprites) if (sp.animal) near.push(sp);
      for (const sp of near.slice(0, 4)) { sp.flee0 = r.clock; sp.hit = 0; }
      window.__frozen = app.screen.update; app.screen.update = () => {};
      // o relógio da corrida precisa andar para a animação de fuga
      const t0 = performance.now();
      window.__tick = setInterval(() => { r.clock += 0.016; }, 16);
    }, points.bichos);
    await page.waitForTimeout(450);
    await page.screenshot({ path: join(OUT, `mapa-${MAP}-${d.name}-bichos-fugindo.png`) });
    await page.evaluate(() => { clearInterval(window.__tick); window.__app.screen.update = window.__frozen; });
  }
  // resultado
  await page.evaluate(() => {
    const app = window.__app; const r = app.screen.race;
    app.autopilot = 0;
    r.finishTime = 151.3; r.state = 'finished';
    app.goto('resultado', { ...r.result(), recorde: true, prevBest: null, desbloqueou: null });
  });
  await page.waitForTimeout(1600);
  await page.screenshot({ path: join(OUT, `mapa-${MAP}-${d.name}-resultado.png`) });
  // seleção de mapa com o mapa escolhido
  await page.evaluate((MAP) => {
    const app = window.__app;
    app.goto('mapa');
  }, MAP);
  await page.waitForTimeout(900);
  await page.evaluate(async (MAP) => {
    const { TRACK_ORDER } = await import('./js/tracks.js');
    window.__app.screen.sel = TRACK_ORDER.indexOf(MAP);
  }, MAP);
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, `mapa-${MAP}-${d.name}-selecao.png`) });
  await ctx.close();
}
await browser.close();
if (server) server.kill();
console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'sem erros no console');
