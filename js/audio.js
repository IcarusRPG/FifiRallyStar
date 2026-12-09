// Áudio: músicas em loop com troca suave e efeitos gerados com Web Audio (não há arquivos de efeito).
let ac = null;
let musicBus = null, sfxBus = null, master = null;
let noiseBuf = null;
const tracks = {};       // nome -> { el, gain }
let current = null;
let vol = { music: 0.7, sfx: 0.8 };
let unlocked = false;

export function setVolumes(music, sfx) {
  vol = { music, sfx };
  if (musicBus) musicBus.gain.value = music;
  if (sfxBus) sfxBus.gain.value = sfx;
}

/** Precisa ser chamado num toque/clique (regra dos navegadores). */
export function unlockAudio() {
  if (unlocked) { if (ac && ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
  } catch { return; }
  master = ac.createGain(); master.connect(ac.destination);
  musicBus = ac.createGain(); musicBus.gain.value = vol.music; musicBus.connect(master);
  sfxBus = ac.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  unlocked = true;
  if (pendingMusic) { const p = pendingMusic; pendingMusic = null; playMusic(p); }
}
export const audioReady = () => unlocked;

export function suspendAudio(s) {
  if (!ac) return;
  if (s) ac.suspend(); else ac.resume();
  if (current && tracks[current]) { if (s) tracks[current].el.pause(); else tracks[current].el.play().catch(() => {}); }
}

// ---------------------------------------------------------------- músicas
let pendingMusic = null;
function getTrack(name) {
  if (tracks[name]) return tracks[name];
  const el = new Audio(`assets/music/${name}.mp3`);
  el.loop = true;
  el.preload = 'auto';
  el.crossOrigin = 'anonymous';
  const src = ac.createMediaElementSource(el);
  const gain = ac.createGain();
  gain.gain.value = 0;
  src.connect(gain); gain.connect(musicBus);
  tracks[name] = { el, gain };
  return tracks[name];
}

export function playMusic(name, fade = 0.8) {
  if (!unlocked) { pendingMusic = name; return; }
  if (current === name) return;
  const t = ac.currentTime;
  if (current && tracks[current]) {
    const oldName = current;
    const old = tracks[oldName];
    old.gain.gain.cancelScheduledValues(t);
    old.gain.gain.setValueAtTime(old.gain.gain.value, t);
    old.gain.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => { if (current !== oldName) old.el.pause(); }, fade * 1000 + 50);
  }
  current = name;
  if (!name) return;
  const tr = getTrack(name);
  tr.el.currentTime = 0;
  tr.el.play().catch(() => {});
  tr.gain.gain.cancelScheduledValues(t);
  tr.gain.gain.setValueAtTime(0, t);
  tr.gain.gain.linearRampToValueAtTime(1, t + fade);
}

// ---------------------------------------------------------------- efeitos
function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function osc(type, f, t, dur, peak, f2) {
  if (!unlocked) return;
  const o = ac.createOscillator(); const g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  env(g, t, 0.005, peak, dur);
  o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + 0.05);
}
function noise(t, dur, peak, type, f, f2, q = 1) {
  if (!unlocked) return;
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ac.createGain(); env(g, t, 0.01, peak, dur);
  s.connect(fl); fl.connect(g); g.connect(sfxBus);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
}

export const sfx = {
  click() { if (unlocked) osc('square', 880, ac.currentTime, 0.05, 0.12); },
  back() { if (unlocked) osc('square', 440, ac.currentTime, 0.06, 0.1, 300); },
  beep(hi) { if (unlocked) osc('square', hi ? 1046 : 523, ac.currentTime, hi ? 0.5 : 0.22, 0.22); },
  crash() {
    if (!unlocked) return; const t = ac.currentTime;
    noise(t, 0.35, 0.9, 'lowpass', 900, 120);
    osc('sine', 110, t, 0.35, 0.8, 38);
  },
  jump() { if (unlocked) { const t = ac.currentTime; noise(t, 0.25, 0.25, 'bandpass', 600, 2000, 0.8); } },
  land(hard) {
    if (!unlocked) return; const t = ac.currentTime;
    osc('sine', hard ? 90 : 120, t, 0.22, hard ? 0.8 : 0.5, 45);
    noise(t, 0.18, hard ? 0.5 : 0.3, 'lowpass', 700, 150);
  },
  turbo() { if (unlocked) { const t = ac.currentTime; noise(t, 1.2, 0.5, 'bandpass', 300, 3200, 2.5); osc('sawtooth', 160, t, 0.9, 0.12, 640); } },
  overtake() { if (unlocked) { const t = ac.currentTime; noise(t, 0.6, 0.35, 'bandpass', 2400, 500, 1.5); osc('square', 660, t + 0.05, 0.08, 0.1); osc('square', 990, t + 0.14, 0.12, 0.1); } },
  star() {
    if (!unlocked) return; const t = ac.currentTime;
    [988, 1319, 1568, 1976].forEach((f, i) => osc('square', f, t + i * 0.06, 0.12, 0.12));
  },
  finish() {
    if (!unlocked) return; const t = ac.currentTime;
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => osc('square', f, t + i * 0.12, 0.2, 0.14));
  },
  // Pantanal: entrada no vau (espirro de água), tábua da ponte, respingo de lama
  splash() {
    if (!unlocked) return; const t = ac.currentTime;
    noise(t, 0.5, 0.6, 'bandpass', 1800, 500, 0.9);
    noise(t + 0.05, 0.35, 0.3, 'highpass', 3000, 1500, 0.7);
  },
  plank() {
    if (!unlocked) return; const t = ac.currentTime;
    osc('triangle', 150 + Math.random() * 25, t, 0.07, 0.16, 95);
    noise(t, 0.05, 0.12, 'bandpass', 700, 400, 2);
  },
  mud() { if (unlocked) { const t = ac.currentTime; noise(t, 0.18, 0.25, 'lowpass', 500, 160, 1.2); } },
  record() {
    if (!unlocked) return; const t = ac.currentTime;
    [784, 988, 1175, 1568].forEach((f, i) => osc('triangle', f, t + i * 0.1, 0.3, 0.2));
  },
};

// ---------------------------------------------------------------- motor contínuo
let eng = null;
export function engineStart() {
  if (!unlocked || eng) return;
  const t = ac.currentTime;
  const o1 = ac.createOscillator(); o1.type = 'sawtooth';
  const o2 = ac.createOscillator(); o2.type = 'square';
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 3;
  const g = ac.createGain(); g.gain.value = 0;
  o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(sfxBus);
  // ruído de cascalho/areia e derrapagem
  const ns = ac.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true;
  const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.7;
  const ng = ac.createGain(); ng.gain.value = 0;
  ns.connect(nf); nf.connect(ng); ng.connect(sfxBus);
  const sk = ac.createBufferSource(); sk.buffer = noiseBuf; sk.loop = true;
  const sf = ac.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 2200; sf.Q.value = 4;
  const sg = ac.createGain(); sg.gain.value = 0;
  sk.connect(sf); sf.connect(sg); sg.connect(sfxBus);
  // água correndo (vau) e chuva contínua
  const ws = ac.createBufferSource(); ws.buffer = noiseBuf; ws.loop = true;
  const wf = ac.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 1400; wf.Q.value = 0.6;
  const wg = ac.createGain(); wg.gain.value = 0;
  ws.connect(wf); wf.connect(wg); wg.connect(sfxBus);
  const rs = ac.createBufferSource(); rs.buffer = noiseBuf; rs.loop = true;
  const rf = ac.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2500; rf.Q.value = 0.3;
  const rg = ac.createGain(); rg.gain.value = 0;
  rs.connect(rf); rf.connect(rg); rg.connect(sfxBus);
  o1.start(t); o2.start(t); ns.start(t); sk.start(t); ws.start(t, 0.3); rs.start(t, 0.7);
  eng = { o1, o2, lp, g, ns, ng, nf, sk, sg, ws, wg, wf, rs, rg };
}
export function engineUpdate(rpm, speedPct, opts) {
  if (!eng) return;
  const t = ac.currentTime;
  const f = 38 + rpm * 120 + speedPct * 20;
  eng.o1.frequency.setTargetAtTime(f, t, 0.05);
  eng.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
  eng.lp.frequency.setTargetAtTime(400 + rpm * 1400 + (opts.turbo ? 900 : 0), t, 0.08);
  eng.g.gain.setTargetAtTime(0.09 + rpm * 0.07, t, 0.05);
  eng.ng.gain.setTargetAtTime(Math.min(0.3, speedPct * (opts.surfaceNoise || 0.08) + (opts.offroad ? 0.15 : 0)), t, 0.1);
  // lama: ruído abafado (filtro mais grave); areia: médio; resto: aberto
  eng.nf.frequency.setTargetAtTime(opts.mud ? 260 : opts.sand ? 500 : 1100, t, 0.2);
  eng.wg.gain.setTargetAtTime(opts.water ? 0.12 + speedPct * 0.25 : 0, t, 0.12);
  eng.wf.frequency.setTargetAtTime(900 + speedPct * 1200, t, 0.2);
  eng.rg.gain.setTargetAtTime(opts.rain ? 0.07 : 0, t, 0.5);
  eng.sg.gain.setTargetAtTime(opts.drift ? 0.18 : 0, t, 0.05);
}
export function engineStop() {
  if (!eng) return;
  const t = ac.currentTime;
  for (const g of [eng.g, eng.ng, eng.sg, eng.wg, eng.rg]) g.gain.setTargetAtTime(0, t, 0.08);
  const e = eng; eng = null;
  setTimeout(() => { try { e.o1.stop(); e.o2.stop(); e.ns.stop(); e.sk.stop(); e.ws.stop(); e.rs.stop(); } catch { /* já parado */ } }, 400);
}

// ---------------------------------------------------------------- voz do navegador
let voicePt = null;
let voiceChecked = false;
function findVoice() {
  if (voiceChecked && voicePt) return voicePt;
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  voicePt = vs.find((v) => /pt[-_]BR/i.test(v.lang)) || vs.find((v) => /^pt/i.test(v.lang)) || null;
  voiceChecked = vs.length > 0;
  return voicePt;
}
if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => { voiceChecked = false; findVoice(); };
export function hasVoice() { return !!findVoice(); }
export function say(text) {
  const v = findVoice();
  if (!v) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v; u.lang = v.lang; u.rate = 1.25; u.pitch = 1.05; u.volume = Math.min(1, vol.sfx + 0.2);
    speechSynthesis.speak(u);
  } catch { /* sem voz */ }
}
