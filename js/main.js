import { CFG, URL_GAME } from './config.js?v=4';
import { Game } from './game.js?v=4';
import { Stage } from './scene.js?v=4';
import * as snd from './sound.js?v=4';

const LANGS = { ja: '日本語', en: 'English', es: 'Español', pt: 'Português', de: 'Deutsch', fr: 'Français', it: 'Italiano', ko: '한국어', 'zh-TW': '繁體中文', id: 'Bahasa Indonesia', ru: 'Русский', vi: 'Tiếng Việt', tr: 'Türkçe', th: 'ไทย', ar: 'العربية', hi: 'हिन्दी', bn: 'বাংলা', ur: 'اردو', sw: 'Kiswahili', ta: 'தமிழ்' };
const RTL = ['ar', 'ur'], $ = id => document.getElementById(id), body = document.body;
const store = { get: (k, d) => { try { return localStorage.getItem('bakuten.' + k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('bakuten.' + k, v); } catch { } } };
const light = matchMedia('(pointer:coarse)').matches, pc = matchMedia('(hover:hover) and (pointer:fine)').matches;
const debug = location.hash === '#debug';

let tx = {}, lang = 'ja', last = { n: 0 }, vib = store.get('vib', '1') === '1', ready = false;
const ui = { title: true, snap: true, t: 0, sheet: 0 };

// ---- 言語
function guess() {
  for (const l of [store.get('lang', ''), ...(navigator.languages || [navigator.language || 'en'])]) {
    if (!l) continue; if (LANGS[l]) return l; const s = l.toLowerCase().split('-')[0];
    if (s === 'zh') return 'zh-TW'; if (s === 'in') return 'id'; if (LANGS[s]) return s;
  }
  return 'en';
}
const speedName = i => CFG.speeds[i].id === 'real' ? tx.real : CFG.speeds[i].id;
const ICONS = ['<circle cx="12" cy="9" r="4"/><path d="M12 13v8M5 9a7 7 0 0 1 14 0"/>', '<circle cx="12" cy="17" r="3"/><path d="M12 11V3M8 6.500l4-4 4 4"/>', '<path d="M20 19C20 4 5 2 4 19M1 16l3 3 3-3"/>', '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>', '<path d="M12 16V3M6 9l6-6 6 6M4 20h16"/>', '<circle cx="12" cy="12" r="2.500"/><circle cx="12" cy="12" r="8" stroke-dasharray="3 4"/>'];
const ICONS2 = [ICONS[0], ICONS[1], '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', '<circle cx="12" cy="12" r="4"/><path d="M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5M18 3v4h-4M6 21v-4h4"/>', '<path d="M12 9V3M12 21v-6M9 6l3-3 3 3M9 18l3 3 3-3M4 12h16"/>', ICONS[5]];
const NAMES = { hand: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'], tuck: ['m1', 'm2', 't3', 't4', 't5', 'm6'] };
async function setLang(l) {
  let d; try { const r = await fetch(`lang/${l}.json?v=4`); if (!r.ok) throw 0; d = await r.json(); } catch { if (l !== 'ja' && !tx.title) return setLang('ja'); $('lang').value = lang; return; }
  tx = d; lang = l; document.documentElement.lang = l; document.documentElement.dir = RTL.includes(l) ? 'rtl' : 'ltr'; document.title = tx.title;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = tx[e.dataset.t];
  const h = $('name'); h.textContent = '';
  if (l === 'ja') for (const w of [tx.k1, tx.k2]) { const d = document.createElement('div'); [...w].forEach((c, i) => { const s = document.createElement('span'); s.textContent = c; s.style.transform = ['rotate(9deg) translateY(.07em)', 'translateY(-.05em)', 'rotate(-13deg) translateY(.07em)'][i]; d.append(s); }); h.append(d); }
  else h.textContent = tx.title;
  for (const [id, ic, mv, tl] of [['steps', ICONS, NAMES.hand, ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']], ['steps2', ICONS2, NAMES.tuck, ['h1', 'g2', 'g3', 'g4', 'g5', 'h6']]]) {
    $(id).innerHTML = ic.map(p => `<li><svg viewBox="0 0 24 24">${p}</svg><b></b><span></span></li>`).join('');
    [...$(id).children].forEach((e, i) => { e.children[1].textContent = tx[mv[i]]; e.children[2].textContent = tx[tl[i]]; });
  }
  $('home').ariaLabel = tx.home; $('lang').value = l; labels();
  $('speeds').textContent = '';
  CFG.speeds.forEach((s, i) => { const b = document.createElement('label'), n = document.createElement('input'), t = document.createElement('span'); n.type = 'radio'; n.name = 'speed'; n.value = i; n.checked = i === game.speed; t.textContent = speedName(i); b.append(n, t); $('speeds').append(b); });
  $('pace').textContent = speedName(game.speed); $('pace').ariaLabel = tx.speed + ' ' + speedName(game.speed);
  cueKey = null;
}

const labels = () => { $('start').textContent = ready ? tx.k1 : tx.loading; $('start2').textContent = tx.k2; $('start2').hidden = !ready; };

// ---- 遊びの出来事
const buzz = p => { if (vib && navigator.vibrate) try { navigator.vibrate(p); } catch { } };
const EV = {
  state: s => { if (s === 'takeoff' || s === 'up') snd.play('swing', .8); if (s === 'up') setTimeout(() => snd.play('kick', .8), 130); snd.distant(s === 'air' || s === 'flip'); },
  kick: () => { snd.play('kick', 1, 1, true); buzz(18); },
  hands: () => { snd.play('hands'); buzz(28); },
  push: () => { snd.play('kick', .55, 1.5); buzz(14); },
  tuck: () => { snd.play('swing', .7, 1.4, true); buzz(12); },
  open: () => { snd.play('swing', .6, 1.1, true); },
  feet: () => { snd.play('feet'); buzz(24); },
  soft: () => { snd.play('soft', 1.1); buzz(40); },
  judge: (k, ok) => { const e = $('dots').children[game.moves.indexOf(k)]; e.className = ok ? 'y' : 'n'; if (ok) snd.play('ok', .6, 1 + Object.keys(game.res).length * .09, true); },
  done: r => {
    last = r; const all = r.n === 6; if (all) snd.play('all');
    $('score').textContent = all ? tx.a_all : tx.res.replace('{n}', r.n); $('tip').textContent = all ? '' : tx[r.tip]; $('tip').hidden = all;
    $('moves').textContent = ''; r.oks.forEach((v, i) => { const e = document.createElement('li'); e.className = v ? 'y' : ''; const nm = tx[NAMES[game.skill][i]]; e.textContent = nm; e.ariaLabel = `${nm} ${v ? '○' : '–'}`; $('moves').append(e); });
    $('result').hidden = false; ui.sheet = stage.w / stage.h < .8 ? ($('result').offsetHeight + 12) / stage.h : 0; doneAt = performance.now();
  },
};
const game = new Game((k, ...a) => EV[k]?.(...a));
game.speed = Math.min(3, Math.max(0, +store.get('speed', '0') || 0));
let doneAt = 0, cueKey = null, stage;

function fresh() { game.reset(); for (const e of $('dots').children) e.className = ''; $('result').hidden = true; ui.snap = true; snd.distant(false); }
function toTitle() { fresh(); ui.title = true; body.classList.add('title'); }

function cue() {
  const g = game, st = g.st, easy = g.sp.cue; let k = '', now = false;
  if (ui.title) return;
  if (g.skill === 'tuck') {
    if (st === 'ready' || st === 'hold') { k = 'p1'; if (st === 'hold' && easy && g.inZone()) { k = 'p2'; now = true; } }
    else if (st === 'takeoff') k = 'c3';
    else if (st === 'flip' && !g.pressed) { k = 'c3'; if (easy && g.fl.t > CFG.tuck.waitFrom + .02) { k = 'c4'; now = true; } }
    else if (st === 'flip' && !g.opened) { k = 'p4'; if (easy && g.openNow()) { k = 'c5'; now = true; } }
    else if (easy && ((st === 'flip' && CFG.tuck.flight - g.fl.t < g.sp.landBefore * .8 / g.sp.slow) || (st === 'land' && g.pt < .2 && !g.res.land))) { k = 'p6'; now = true; }
  }
  else if (st === 'ready') k = 'p1';
  else if (st === 'hold') { k = 'p1'; if (easy && g.inZone()) { k = 'p2'; now = true; } }
  else if ((st === 'takeoff' || st === 'air') && !g.arrived) k = 'p3';
  else if (st === 'air' || (st === 'support' && !g.carry)) { k = 'p4'; if (easy && g.qh >= CFG.flick.from + .03) { k = 'p5'; now = true; } }
  else if (easy && st === 'push' && g.pt > CFG.push * g.sp.slow - g.sp.landBefore * .8 || easy && st === 'land' && g.pt < .2 && !g.res.land) { k = 'p6'; now = true; }
  if (k !== cueKey) { cueKey = k; $('cue').textContent = k ? tx[k] : ''; $('cue').className = now ? 'now' : ''; }
}

// ---- 入力（1本の指だけを追う）
const view = $('view'); let pid = null;
const at = e => { const [x, y] = stage.world(e.clientX, e.clientY); return [x, y, e.clientY / stage.h]; };
view.addEventListener('pointerdown', e => {
  if (ui.title || pid !== null || e.button > 0) return; e.preventDefault();
  if (game.st === 'done') { if (performance.now() - doneAt < 350) return; fresh(); frame(0); }
  snd.unlock(); pid = e.pointerId; try { view.setPointerCapture(pid); } catch { } game.press(...at(e));
});
view.addEventListener('pointermove', e => { if (e.pointerId === pid) game.move(...at(e)); });
view.addEventListener('pointerup', e => { if (e.pointerId === pid) { pid = null; game.move(...at(e)); game.release(); } });
view.addEventListener('pointercancel', e => { if (e.pointerId === pid) { pid = null; game.cancel(); } });
view.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
for (const n of ['contextmenu', 'gesturestart', 'dblclick']) addEventListener(n, e => e.preventDefault());

// ---- 画面のボタン
const open = d => { if (!ui.title && game.st !== 'done') fresh(); $(d).showModal(); $(d).scrollTop = 0; };
for (const b of document.querySelectorAll('button')) b.addEventListener('click', () => { snd.unlock(); snd.play('tap', .7, 1, true); });
for (const b of document.querySelectorAll('[data-a=close]')) b.onclick = () => b.closest('dialog').close();
const pick = s => { game.skill = s; $('notice').showModal(); };
$('start').onclick = () => pick('hand'); $('start2').onclick = () => pick('tuck');
$('ok').onclick = () => { $('notice').close(); ui.title = false; body.classList.remove('title'); fresh(); };
$('home').onclick = toTitle; $('howBtn').onclick = () => open('how'); $('setBtn').onclick = $('pace').onclick = () => open('settings');
$('again').onclick = fresh;
$('speeds').onchange = e => { game.speed = +e.target.value; store.set('speed', game.speed); $('pace').textContent = speedName(game.speed); if (!ui.title) fresh(); };
$('sound').onchange = e => { snd.setSound(e.target.checked); store.set('sound', e.target.checked ? 1 : 0); };
$('bgm').onchange = e => { snd.setMusic(e.target.checked); store.set('bgm', e.target.checked ? 1 : 0); };
$('vib').onchange = e => { vib = e.target.checked; store.set('vib', vib ? 1 : 0); buzz(20); };
$('lang').onchange = e => { store.set('lang', e.target.value); setLang(e.target.value); };
$('share').onclick = async () => {
  const text = `${(game.skill === 'tuck' ? tx.stext2 : tx.stext).replace('{n}', last.n)} #techgym`;
  if (light && navigator.share) { try { await navigator.share({ text, url: URL_GAME }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const t = encodeURIComponent(text), u = encodeURIComponent(URL_GAME);
  $('stext').textContent = `${text} ${URL_GAME}`; $('copy').textContent = tx.copy;
  $('sx').href = `https://twitter.com/intent/tweet?text=${t}&url=${u}`; $('sl').href = `https://line.me/R/msg/text/?${t}%20${u}`; $('sf').href = `https://www.facebook.com/sharer/sharer.php?u=${u}`;
  $('sharing').showModal();
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('stext').textContent); $('copy').textContent = tx.copied; }
  catch { const r = document.createRange(); $('stext').style.userSelect = $('stext').style.webkitUserSelect = 'text'; r.selectNodeContents($('stext')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
};

// ---- 毎回の描画
function frame(dt) {
  ui.t += dt; if (dt && !document.querySelector('dialog[open]')) { let d = Math.min(dt, .1); while (d > 0) { const s = Math.min(d, 1 / 60); game.update(s); d -= s; } }
  cue(); stage.draw(game, dt, ui); ui.snap = false;
}
let prev = 0, busy = false;
function loop(now) {
  requestAnimationFrame(loop); if (document.hidden || busy) return;
  const still = ui.title || (game.st === 'done' && game.pt > 1.2), dt = (now - prev) / 1000;
  if (still && dt < .03) return; // 止まっている画面は、描く回数を半分にする
  if (light && dt < .0125) return; // 120Hzの端末でも60回まで
  prev = now; frame(Math.min(dt, .1)); if (!still) stage.pace(dt);
}
document.addEventListener('visibilitychange', () => { snd.sleep(document.hidden); if (document.hidden) { pid = null; if (!ui.title && game.st !== 'done') fresh(); } prev = performance.now(); });
addEventListener('resize', () => { if (stage) { stage.resize(); ui.snap = true; } });

// ---- 準備。音も絵も作り終えてから「はじめる」を押せるようにする
(async () => {
  for (const [k, v] of Object.entries(LANGS)) $('lang').add(new Option(v, k));
  $('sound').checked = store.get('sound', '1') === '1'; $('vib').checked = vib; $('vibLine').hidden = !navigator.vibrate || !light; $('pc').hidden = !pc;
  $('bgm').checked = store.get('bgm', '1') === '1'; snd.setSound($('sound').checked); snd.setMusic($('bgm').checked);
  const bar = v => { $('load').firstElementChild.style.transform = `scaleX(${v})`; };
  const L = setLang(guess()); bar(.15);
  await new Promise(r => setTimeout(r)); stage = new Stage(view, light); frame(0); bar(.4);
  await Promise.all([L, snd.loadSound(v => bar(.4 + .6 * v))]);
  ready = true; $('start').disabled = false; labels(); $('load').style.visibility = 'hidden';
  if (debug) window.bk = { game, stage, ui, frame, fresh, setLang, stop: v => { busy = v; } };
  prev = performance.now(); requestAnimationFrame(loop);
})();
