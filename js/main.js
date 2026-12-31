import { CFG, URL_GAME } from './config.js?v=15';
import { Game } from './game.js?v=15';
import { load } from './figure.js?v=15';
import { Stage } from './scene.js?v=15';
import { pilot, snap, film, Compare } from './replay.js?v=15';
import { Eyes } from './eyes.js?v=15';
import { step as guideStep, hold as guideHold, TAUGHT } from './guide.js?v=15';
import { songFor } from './music.js?v=15';
import { Ads } from './ads.js?v=15';
import * as snd from './sound.js?v=15';

const LANGS = { ja: '日本語', en: 'English', es: 'Español', pt: 'Português', de: 'Deutsch', fr: 'Français', it: 'Italiano', ko: '한국어', 'zh-TW': '繁體中文', id: 'Bahasa Indonesia', ru: 'Русский', vi: 'Tiếng Việt', tr: 'Türkçe', th: 'ไทย', ar: 'العربية', hi: 'हिन्दी', bn: 'বাংলা', ur: 'اردو', sw: 'Kiswahili', ta: 'தமிழ்' };
const RTL = ['ar', 'ur'], $ = id => document.getElementById(id), body = document.body;
const store = { get: (k, d) => { try { return localStorage.getItem('bakuten.' + k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('bakuten.' + k, v); } catch { } } };
// アプリの「戻る」。閉じる物がなければ false を返し、アプリを終える
window.bakutenBack = () => { const d = document.querySelector('dialog[open]'); if (d) { d.close(); return true; } if (eyes) { endEyes(); return true; } if (!ui.title) { goHome(); return true; } return false; };
const light = matchMedia('(pointer:coarse)').matches, pc = matchMedia('(hover:hover) and (pointer:fine)').matches;
const WHO = ['kid', 'me', 'old'];
// アプリの中か。声とシェアは、端末の機能を使う
const CAP = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins : null, APP = CAP && {
  say: (text, lang, rate) => CAP.Bakuten?.say({ text, lang, rate }), hush: () => CAP.Bakuten?.hush(),
  async share(text, data) { let files; if (data) try { files = [(await CAP.Bakuten.picture({ data })).uri]; } catch { } try { await CAP.Share.share({ text, files }); } catch { } },
};
 let who = WHO.includes(store.get('who', '')) ? store.get('who', '') : 'me';
const figs = Promise.all([load(who).catch(() => { who = 'me'; return load('me'); }), load('coach')]); figs.catch(() => { });
const debug = location.hash === '#debug'; // @web-only

let tx = {}, lang = 'ja', last = { n: 0 }, vib = store.get('vib', '1') === '1', ready = false;
const ui = { title: true, snap: true, look: 'side', calm: store.get('blink', '1') !== '1', t: 0, sheet: 0 };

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
const ICONS0 = ['<path d="M12 20V5M6 11l6-6 6 6"/>', ICONS[2], '<circle cx="12" cy="12" r="9"/><path d="M10 8v8M14 8v8"/>', '<path d="M12 4v15M6 13l6 6 6-6"/>'];
const NAMES = { bridge: ['q1', 'm3', 'q3', 'q4'], hand: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'], tuck: ['m1', 'm2', 't3', 't4', 't5', 'm6'], round: ['n1', 'n2', 'm4', 'm5', 'm6'], layout: ['m1', 'm2', 'n3', 'n4', 'n5', 'm6'], twist: ['m1', 'm2', 'n3', 'n4', 'n6', 'm6'], kick: ['v1', 'v2', 'v3', 'v4'], macaco: ['o1', 'o2', 'o3', 'n2', 'm6'] };
const HARD = { kick: 'ka', round: 'k3', layout: 'k4', twist: 'k5', rohand: 'k6', series: 'k7', macaco: 'kb' }, KN = { bridge: 'k0', hand: 'k1', tuck: 'k2', ...HARD, show: 'd0' }, LK = k => HARD[k] || k === 'show' ? 'hard' : k; // 難しい技は、補助の段階をひとつにまとめる（手を添える、なし）
async function setLang(l) {
  let d; try { const r = await fetch(`lang/${l}.json?v=15`); if (!r.ok) throw 0; d = await r.json(); } catch { if (l !== 'ja' && !tx.title) return setLang('ja'); $('lang').value = lang; return; }
  tx = d; lang = l; document.documentElement.lang = l; document.documentElement.dir = RTL.includes(l) ? 'rtl' : 'ltr'; document.title = tx.title;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = tx[e.dataset.t];
  const h = $('name'); h.textContent = '';
  if (l === 'ja') for (const w of [tx.k1, tx.k2]) { const d = document.createElement('div'); [...w].forEach((c, i) => { const s = document.createElement('span'); s.textContent = c; s.style.transform = ['rotate(9deg) translateY(.07em)', 'translateY(-.05em)', 'rotate(-13deg) translateY(.07em)'][i]; d.append(s); }); h.append(d); }
  else h.textContent = tx.title;
  for (const [id, ic, mv, tl] of [['steps0', ICONS0, NAMES.bridge, ['u1', 'u2', 'u3', 'u4']], ['steps', ICONS, NAMES.hand, ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']], ['steps2', ICONS2, NAMES.tuck, ['h1', 'g2', 'g3', 'g4', 'g5', 'h6']]]) {
    $(id).innerHTML = ic.map(p => `<li><svg viewBox="0 0 24 24">${p}</svg><b></b><span></span></li>`).join('');
    [...$(id).children].forEach((e, i) => { e.children[1].textContent = tx[mv[i]]; e.children[2].textContent = tx[tl[i]]; });
  }
  for (const [id, sk] of [['lvHand', 'hand'], ['lvTuck', 'tuck']]) { $(id).textContent = ''; for (let i = 0; i < 4; i++) $(id).add(new Option(tx['l' + (i + 1)], i)); $(id).value = lvl[sk]; }
  $('lvHard').textContent = ''; for (const i of [0, 3]) $('lvHard').add(new Option(tx['l' + (i + 1)], i)); $('lvHard').value = lvl.hard; $('lvHardT').textContent = `${tx.level}: ${tx.k9}`;
  for (const id of ['more', 'moreModel']) { $(id).textContent = ''; for (const [k, t] of Object.entries(HARD)) { const b = document.createElement('button'); b.textContent = tx[t]; b.dataset.k = k; $(id).append(b); } }
  $('who').textContent = ''; WHO.forEach((w, i) => $('who').add(new Option(tx['y' + (6 + i)], w))); $('who').value = who; viewName();
  $('lvHandT').textContent = `${tx.level}: ${tx.k1}`; $('lvTuckT').textContent = `${tx.level}: ${tx.k2}`;
  [...$('faults').children].forEach((b, i) => { b.textContent = tx['f' + (i + 1)]; });
  $('home').ariaLabel = tx.home; $('lang').value = l; if (CAP) $('priv').href = `https://techgym.jp/privacy-policy${l === 'ja' ? '' : '-en'}/`; labels();
  $('speeds').textContent = '';
  CFG.speeds.forEach((s, i) => { const b = document.createElement('label'), n = document.createElement('input'), t = document.createElement('span'); n.type = 'radio'; n.name = 'speed'; n.value = i; n.checked = i === game.speed; t.textContent = speedName(i); b.append(n, t); $('speeds').append(b); });
  $('pace').textContent = speedName(game.speed); $('pace').ariaLabel = tx.speed + ' ' + speedName(game.speed);
  cueKey = null;
}

const LOOK = ['side', 'back', 'own'], viewName = () => { $('viewBtn').textContent = tx['y' + (1 + LOOK.indexOf(ui.look))]; };
const labels = () => { $('start').textContent = ready ? tx.k0 : tx.loading; $('start1').textContent = tx.k1; $('start2').textContent = tx.k2; $('revBtn').textContent = tx.rev; $('moreBtn').textContent = tx.k9.replace('もっと', 'もっと\u200b'); $('showBtn').textContent = tx.d0; $('dayBtn').textContent = tx.d1; for (const e of document.querySelectorAll('.later')) e.hidden = !ready; $('cut').hidden = !ready; $('revBtn').disabled = !ready; };

// ---- 遊びの出来事
const buzz = p => { if (vib && navigator.vibrate) try { navigator.vibrate(p); } catch { } };
const EV = {
  state: s => { if (s === 'takeoff' || s === 'up') snd.play('swing', .8); if (s === 'up') setTimeout(() => snd.play('kick', .8), 130); snd.distant(s === 'air' || s === 'flip' || s === 'mair'); },
  kick: () => { snd.play('kick', 1, 1, true); buzz(18); },
  hands: () => { snd.play('hands'); buzz(28); },
  push: () => { snd.play('kick', .55, 1.5); buzz(14); },
  tuck: () => { snd.play('swing', .7, 1.4, true); buzz(12); },
  open: () => { snd.play('swing', .6, 1.1, true); },
  feet: () => { snd.play('feet'); buzz(24); },
  up2: () => { snd.play('ok', .6, 1.3, true); buzz(14); },
  lower: () => { snd.play('swing', .4, .8, true); buzz(14); },
  soft2: () => { snd.play('soft', .5); buzz(16); },
  soft: () => { snd.play('soft', 1.1); buzz(40); },
  element: i => { dots(i); },
  judge: (k, ok, e0) => {
    marks[e0 + k] = rec.length; if (game.part) { if (k === game.part.k) { if (ok) snd.play('ok', .6, 1.2, true); $('dots').children[streak].className = ok ? 'y' : 'n'; } return; }
    const e = $('dots').children[game.moves.indexOf(k)]; e.className = ok ? 'y' : 'n'; if (ok) snd.play('ok', .6, 1 + Object.keys(game.res).length * .09, true); },
  done: r => {
    if (learn) { store.set('learn', [...taught(), game.skill]); guided = true; learn = false; body.classList.remove('learn'); }
    if (game.part) { partDone(); return; }
    if (canRedo()) { askRedo(r); return; } result(r);
  },
};
function result(r) {
    banner(true); last = r; const br = game.skill === 'bridge', all = r.n === r.of, up = br ? (all ? tx.next.replace('{x}', tx.k1) : '') : daily ? dayDone(r) : game.skill === 'show' ? '' : guided ? tx.j5 : advance(r); if (all) snd.play('all');
    $('score').textContent = all ? tx.a_all : r.of > 9 ? `${r.n} / ${r.of}` : tx.res.replace('6', r.of).replace('৬', bn(r.of)).replace('{n}', r.n); $('tip').textContent = up || (all ? '' : tx[r.tip]); const go = !!nextUp || (br && all); $('again').textContent = go ? up : tx.again; $('same').hidden = !(br && all); $('result').classList.toggle('go', go); toHand = br && all; $('tip').hidden = go || (!up && all); $('tip').className = up ? 'up' : ''; $('cmp').hidden = !r.at || !(r.at in marks); $('prog').hidden = br || (game.skill === 'show' && !daily); if (daily && dayLeft() < 1) $('again').textContent = tx.home;
    $('moves').classList.toggle('long', r.els.length > 4); $('moves').textContent = ''; if (r.els.length > 1) for (const { el, oks } of r.els) { const e = document.createElement('li'), n = oks.filter(Boolean).length; e.className = n === oks.length ? 'y' : ''; e.textContent = `${tx[KN[el]]} ${n}/${oks.length}`; $('moves').append(e); } else r.oks.forEach((v, i) => { const e = document.createElement('li'); e.className = v ? 'y' : ''; const nm = tx[NAMES[game.el][i]]; e.textContent = nm; e.ariaLabel = `${nm} ${v ? '○' : '–'}`; $('moves').append(e); });
    body.classList.add('over'); $('result').hidden = false; if (redos) { $('prog').hidden = false; $('prog').textContent = tx.j3.replace('{n}', redos); } ui.sheet = stage.w / stage.h < .8 ? ($('result').offsetHeight + 12 + gap()) / stage.h : 0; doneAt = performance.now();
}
// ---- 広告（アプリだけ）。復習の画面では出さない
let review = false, turning = false, redos = 0, asking = null;
const gap = () => parseFloat(document.documentElement.style.getPropertyValue('--bh')) || 0;
const banner = v => { if (!Ads.on) return; const d = document.querySelector('dialog[open]'); Ads.banner(!review && !turning && !asking && (ui.title ? !d || d.id === 'how' : (v || !$('result').hidden) && !d)); };
const withAd = async f => { if (!Ads.on || review) { f(); return; } if (turning) return; turning = true; banner(); await Ads.full(); turning = false; f(); };
// つなげる技で転んだ時、広告を見ると、その技からやり直せる
const canRedo = () => Ads.canReward && game.seq.length > 1 && !daily && !review && redos < CFG.redo.max && ['sit', 'catch'].includes(game.lastFall);
function askRedo(r) { const X = CFG.redo; asking = { r, id: setTimeout(() => { $('redoOf').textContent = `${tx[KN[game.el]]}  ${redos}/${X.max}`; $('redo').hidden = false; body.classList.add('over'); asking.id = setTimeout(() => endAsk(false), X.show * 1000); }, X.wait * 1000) }; }
function endAsk(ok) { if (!asking) return; clearTimeout(asking.id); const { r } = asking; asking = null; $('redo').hidden = true; if (!ok) { result(r); return; } redos++; body.classList.remove('over'); rec = rec.filter(s => s.ei < game.ei); for (const k in marks) if (parseInt(k) >= game.ei) delete marks[k]; $('cue').textContent = ''; cueKey = '!'; ui.snap = true; game.redo(); }
$('redoNo').onclick = () => endAsk(false);
$('redoAd').onclick = async () => { if (!asking || Ads.showing) return; clearTimeout(asking.id); $('redo').hidden = true; endAsk(await Ads.reward()); };
const lvl = { hand: +store.get('lv.hand', '0') & 3, tuck: +store.get('lv.tuck', '0') & 3, hard: store.get('lv.hard', '0') === '3' ? 3 : 0 }, cnt = { hand: +store.get('n.hand', '0') || 0, tuck: +store.get('n.tuck', '0') || 0 }; for (const k in HARD) cnt[k] = +store.get('n.' + k, '0') || 0;
const bn = n => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
// 上の丸。つなげる技では、いまの動きの分だけを出す
function dots(i) { const n = game.seq.length; $('dots').dataset.n = n > 1 ? `${i + 1}/${n}` : ''; [...$('dots').children].forEach((e, i) => { e.className = game.part && i < streak ? 'y' : ''; e.hidden = i >= (game.part ? CFG.streak : game.moves.length); }); }
let rec = [], marks = {}, streak = 0, partAt = 0, fresher = '', cmp = null, pend = null, fault = 0;
const game = new Game((k, ...a) => EV[k]?.(...a));
// 補助を減らすか決める。減る時は、次に来るものの名前を返す
function setSpeed(i) { game.speed = pace = i; store.set('speed', i); $('pace').textContent = speedName(i); $('pace').ariaLabel = tx.speed + ' ' + speedName(i); const e = $('speeds').children[i]; if (e) e.firstChild.checked = true; }
function advance({ n, of }) {
  const k = game.skill, q = LK(k), up = q === 'hard' ? 3 : 1, P = CFG.pass, was = [lvl[q], game.speed]; let msg = '';
  if (n >= of - Math.ceil(of * (1 - P.moves / 6))) {
    if (k === 'kick' && was[0] === 3) msg = ''; // 速さのない技
    else if (was[0] === 3 && was[1] === 3) msg = tx.real1;
    else if (++cnt[k] >= P.times) {
      cnt[k] = 0;
      if (was[0] < 3) { nextUp = () => { lvl[q] += up; store.set('lv.' + q, lvl[q]); $(LV[q]).value = lvl[q]; fresher = tx.letgo; }; msg = tx.next.replace('{x}', tx['l' + (was[0] + 1 + up)]); }
      else { nextUp = () => { setSpeed(was[1] + 1); fresher = msg; }; msg = tx.next.replace('{x}', speedName(was[1] + 1)); }
    }
    store.set('n.' + k, cnt[k]);
  }
  $('prog').textContent = tx['l' + (was[0] + 1)]; const s = document.createElement('i'), full = nextUp || msg === tx.real1; s.textContent = [0, 1].map(i => full || i < cnt[k] ? '●' : '○').join(''); $('prog').append(' ', s);
  return msg;
}
const LV = { hand: 'lvHand', tuck: 'lvTuck', hard: 'lvHard' };
// 今日の1本：日付で決まる技を、補助なし、本当の速さで。1日3回まで
const DAY = ['hand', 'tuck', 'round', 'rohand', 'layout', 'series', 'twist', 'macaco'], today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const dayOf = () => { const [d, n, b] = store.get('day', '').split(':'); return d === today() ? { n: +n || 0, b: +b || 0 } : { n: 0, b: 0 }; }, dayLeft = () => CFG.day - dayOf().n;
const daySkill = () => { const d = new Date(); return DAY[Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) % DAY.length]; };
function dayDone(r) { const o = dayOf(), n = o.n + 1; store.set('day', `${today()}:${n}:${Math.max(o.b, r.n)}`); $('prog').textContent = `${tx.d1} ${n}/${CFG.day}`; return n >= CFG.day ? tx.d5 : ''; }
let daily = false, pace = 0;
let nextUp = null, toHand = false; // 赤いボタンで次へ進む時に使う
// ここだけ練習：1回ごとの後始末。3回つづけて合ったら終わり
function partDone() {
  const r = game.res[game.part.k], ok = r?.ok; streak = ok ? streak + 1 : 0; partAt = ui.t + (ok ? .9 : 1.7);
  if (streak >= CFG.streak) { snd.play('all'); lab(tx.done3, true); partAt = 1e9; }
  else { cueKey = '!'; $('cue').textContent = ok ? tx.okk : tx['x' + fault]; $('cue').className = ok ? 'now' : ''; }
}
game.speed = Math.min(3, Math.max(0, +store.get('speed', '0') || 0));
pace = game.speed; let doneAt = 0, cueKey = null, stage;

// はじめての技では、時間を止めながら、指の動きを1つずつ案内する
const taught = () => store.get('learn', '').split(',').filter(k => TAUGHT.includes(k)), LEARN = .75; let learn = false, guided = false;
function fresh() {
  guided = false; learn = !game.part && !daily && !review && !ui.title && TAUGHT.includes(game.skill) && !taught().includes(game.skill);
  if (asking) { clearTimeout(asking.id); asking = null; } $('redo').hidden = true; redos = 0; if (nextUp) { nextUp(); nextUp = null; } const br = game.skill === 'bridge'; game.level = game.part ? 0 : br || daily ? 3 : lvl[LK(game.skill)]; body.classList.toggle('learn', learn); game.speed = daily ? 3 : learn ? 0 : pace; body.classList.toggle('daily', daily); body.classList.toggle('bridge', br || game.skill === 'kick'); cmp = null; ui.ghost = null; ui.sheet = 0; ui.look = 'side'; $('lab').hidden = $('legend').hidden = true; body.classList.remove('watch', 'over'); rec = []; marks = {};
  $('lvl').textContent = game.part ? tx.only : br ? tx.k0 : tx['l' + (game.level + 1)];
  game.reset(); dots(0); $('result').hidden = true; ui.snap = true; snd.distant(false); }
function toTitle() { game.part = null; daily = false; nextUp?.(); nextUp = null; fresher = ''; fresh(); game.skill = 'hand'; game.level = 3; game.reset(); ui.title = true; review = false; body.classList.add('title'); }

// ---- 見くらべ
function lab(text, over) { $('labText').textContent = text; $('lab').hidden = false; $('only').hidden = !!over; ui.sheet = stage.w / stage.h < .8 ? ($('lab').offsetHeight + 12) / stage.h : 0; }
function watch(mine, model, stop, tip, names, kind) {
  ui.look = 'side'; viewName(); $('viewBtn').hidden = false; cmp = new Compare(mine, model, stop); cmp.tip = tip; cmp.kind = kind; cmp.wait = 0; body.classList.add('watch'); body.classList.remove('over'); $('result').hidden = true; $('legend').hidden = kind === 'model';
  $('legend').children[0].textContent = names[0]; $('legend').children[1].textContent = names[1]; cueKey = '!'; $('cue').textContent = ''; ui.snap = true; ui.sheet = 0;
}
function compare() {
  const k = last.at; watch({ A: rec, marks, g: game, stroke: game.stroke }, film(game.skill, game.speed, game.level, null, game.list), Math.max(0, marks[k] - 1), tx[last.tip], [tx.me, tx.model], 'mine');
}
const FAULT = ['up', 'knee', 'arm', 'push'], PART = [{ k: 'release', from: 'ready' }, { k: 'release', from: 'ready' }, { k: 'hold', from: 'support' }, { k: 'flick', from: 'support' }];
function showFault() {
  game.skill = 'hand'; game.part = null; streak = 0; fresh(); ui.title = false; body.classList.remove('title');
  const f = film('hand', 0, 3, FAULT[fault - 1]), end = k => f.A.reduce((m, s, i) => s.st === k ? i : m, 0), sup = f.A.findIndex(s => s.st === 'support' && s.qh >= .3);
  watch(f, film('hand', 0, 3), [end('up') - 45, end('hold'), sup, end('support')][fault - 1], tx['x' + fault], [tx.bad, tx.good], 'fault'); lab(tx['f' + fault]);
}
// お手本だけを、くり返し見る。向きを変えられる
function showModel(k) {
  game.skill = k; game.part = null; fresh(); ui.title = false; body.classList.remove('title'); const f = film(k, game.speed, 3); watch(f, f, 1e9, '', ['', ''], 'model'); $('lvl').hidden = false; $('lvl').textContent = tx[KN[k]];
}
function endWatch() { ui.look = 'side'; cmp = null; ui.ghost = null; $('legend').hidden = true; body.classList.remove('watch'); body.classList.add('over'); cueKey = '!'; $('cue').textContent = ''; $('result').hidden = false; ui.sheet = stage.w / stage.h < .8 ? ($('result').offsetHeight + 12) / stage.h : 0; ui.snap = true; doneAt = performance.now(); }
function stepWatch(dt) {
  const c = cmp, mine = c.kind === 'mine'; if (c.kind === 'model') { c.step(dt, 1); if (c.done && (c.wait += dt) > 1) { c.i = 0; c.done = false; c.wait = 0; ui.snap = true; } return c.mine; }
  if (c.step(dt, mine ? Math.max(.3, game.sp.slow / 5) : 1)) { $('cue').textContent = c.tip; $('cue').className = 'now'; $('lvl').textContent = mine ? tx.go : ''; c.wait = 2.2; }
  if (c.held && !mine && (c.wait -= dt) <= 0) { c.held = false; $('cue').textContent = ''; }
  if (c.done && (c.wait += dt) > (mine ? 1.4 : 1)) { if (mine) { endWatch(); return game; } c.i = 0; c.done = false; c.wait = 0; ui.snap = true; }
  if (!c.held && mine) $('lvl').textContent = '';
  ui.ghost = c.model; return c.mine;
}

function cue() {
  if (cmp || (game.part && game.st === 'done')) return; $('lvl').hidden = !['ready', 'wait'].includes(game.st) || game.ei > 0;
  const g = game, st = g.st, easy = g.sp.cue; let k = '', now = false;
  if (ui.title) return;
  if (learn) { const [w, stop] = guideStep(g); k = w; now = stop; $('lvl').hidden = true; if (k + now !== cueKey) { cueKey = k + now; $('cue').textContent = k ? tx[k] : ''; $('cue').className = (now ? 'now ' : '') + 'guide'; } return; }
  if (g.auto) k = '';
  else if (st === 'ready' && fresher) { if (cueKey !== fresher) { cueKey = fresher; $('cue').textContent = fresher; $('cue').className = 'now'; } return; }
  else if (st === 'wait') k = 'p4';
  else if (g.el === 'kick') { k = { ready: 'ca', kick: 'p4', stand: 'p4', over: g.carry ? '' : 'cb', stay: 'e2' }[st] || ''; now = ['stand', 'stay'].includes(st); }
  else if (g.el === 'macaco' && st !== 'land') { k = { ready: 'p1', msq: 'p1', mair: g.res.low ? '' : 'p3' }[st] || ''; if (st === 'msq' && easy && g.pt / g.sp.hold >= CFG.macaco.squat * .95) { k = 'p2'; now = true; } }
  else if (g.el === 'round' && (st === 'ready' || st === 'rin')) { k = st === 'ready' ? 'c6' : g.res.two ? 'p4' : 'c7'; now = st === 'rin' && easy && !g.res.two && g.p >= CFG.round.two; }
  else if (g.more && ((easy && st === 'push' && g.pt > CFG.push * g.sp.slow - g.sp.landBefore * .8) || st === 'land')) { k = 'c0'; now = true; }
  else if (HARD[g.el] && g.up2 && (st === 'takeoff' || st === 'flip')) {
    const t = st === 'flip' ? g.fl.t : 0; if (!g.res.reach && !g.res.spin) { k = 'c8'; now = easy && !g.lead && t > .06; if (g.el === 'twist' && g.lead && g.lead.s > CFG.layout.half * .8) { k = 'c9'; now = easy; } }
    else if (easy && CFG.layout.flight - t < g.sp.landBefore * .8 / g.sp.slow) { k = 'p6'; now = true; }
  }
  else if (g.el === 'bridge') { k = { ready: 'e1', lift: 'e1', still: 'e2', down: g.carry ? '' : 'e3' }[st] || ''; now = st === 'still'; }
  else if (g.up2) {
    if (st === 'ready' || st === 'hold') { k = 'p1'; if (st === 'hold' && easy && g.inZone()) { k = 'p2'; now = true; } }
    else if (st === 'takeoff') k = 'c3';
    else if (st === 'flip' && !g.pressed) { k = 'c3'; if (easy && g.fl.t > CFG.tuck.waitFrom + .02) { k = 'c4'; now = true; } }
    else if (st === 'flip' && !g.opened) { k = 'p4'; if (easy && g.openNow()) { k = 'c5'; now = true; } }
    else if (easy && ((st === 'flip' && CFG.tuck.flight - g.fl.t < g.sp.landBefore * .8 / g.sp.slow) || (st === 'land' && g.pt < .2 && !g.res.land))) { k = 'p6'; now = true; }
  }
  else if (st === 'ready') k = 'p1';
  else if (st === 'hold') { k = 'p1'; if (easy && g.inZone()) { k = 'p2'; now = true; } }
  else if ((st === 'takeoff' || st === 'air') && !g.arrived) k = 'p3';
  else if (st === 'air' || (st === 'support' && !g.carry)) { k = 'p4'; if (easy && g.qh >= g.flickFrom + .05) { k = 'p5'; now = true; } }
  else if (easy && st === 'push' && g.pt > CFG.push * g.sp.slow - g.sp.landBefore * .8 || easy && st === 'land' && g.pt < .2 && !g.res.land) { k = 'p6'; now = true; }
  if (k !== cueKey) { cueKey = k; $('cue').textContent = k ? tx[k] : ''; $('cue').className = now ? 'now' : ''; }
}

// ---- 入力（1本の指だけを追う）
const view = $('view'); let pid = null;
const at = e => { const [x, y] = stage.world(flip ? stage.w - e.clientX : e.clientX, e.clientY); return [x, y, e.clientY / stage.h]; };
view.addEventListener('pointerdown', e => {
  if (ui.title || pid !== null || e.button > 0) return; e.preventDefault();
  if (cmp) { if (cmp.held) { cmp.held = false; $('cue').textContent = ''; } else if (cmp.kind === 'mine') endWatch(); return; }
  if (game.auto && game.st !== 'done') return;
  fresher = ''; if (game.part && streak >= CFG.streak) return;
  if (game.st === 'done') { if (performance.now() - doneAt < 350) return; if (asking) return; if (Ads.on || toHand || (daily && dayLeft() < 1)) { again(); return; } fresh(); frame(0); }
  snd.unlock(); pid = e.pointerId; try { view.setPointerCapture(pid); } catch { } if (learn && guideHold(game, 'press')) { pid = null; return; } game.press(...at(e));
});
view.addEventListener('pointermove', e => { if (e.pointerId === pid && !game.auto && !(learn && guideHold(game, 'move'))) game.move(...at(e)); });
view.addEventListener('pointerup', e => { if (e.pointerId === pid) { pid = null; if (game.auto) return; if (learn && guideHold(game, 'release')) { game.down = false; if (game.st === 'hold') game.reset(); return; } game.move(...at(e)); game.release(); } });
view.addEventListener('pointercancel', e => { if (e.pointerId === pid) { pid = null; if (!game.auto) game.cancel(); } });
view.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
for (const n of ['contextmenu', 'gesturestart', 'dblclick']) addEventListener(n, e => e.preventDefault());

// ---- 目を閉じて
let eyes = null, lock = null;
const voice = () => { try { return speechSynthesis.getVoices().find(v => v.lang.replace('_', '-').toLowerCase().startsWith(lang === 'zh-TW' ? 'zh' : lang)); } catch { } };
function say(text, rate = 1) {
  if (!$('sound').checked) return; if (APP?.say) { APP.say(text, lang, rate); return; }
  try { const v = voice(); if (!v) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = rate; speechSynthesis.speak(u); } catch { }
}
function showEyes(k) {
  game.skill = k; game.part = null; fresh(); ui.title = false; body.classList.remove('title'); $('eyes').hidden = false; $('eyesWord').textContent = tx.z2; $('eyesNum').textContent = ''; $('eyesHelp').hidden = false; snd.setMusic(false);
  eyes = new Eyes(k, game.speed, {
    play: (n, v, r) => snd.play(n, v, r, true), buzz, say: (w, r) => say(tx[w], r), show: w => { $('eyesWord').textContent = tx[w]; $('eyesWord').className = w === 'z2' ? '' : 'on'; if (w !== 'z2') $('eyesNum').textContent = ''; },
    result: n => { const s = n === 4 ? tx.a_all : tx.res.replace('6', 4).replace('৬', '৪').replace('{n}', n); $('eyesWord').className = ''; $('eyesWord').textContent = ''; $('eyesNum').textContent = s; $('eyesHelp').hidden = true; if (n === 4) snd.play('all', .7, 1, true); say(s); },
  });
  navigator.wakeLock?.request('screen').then(l => { if (eyes) lock = l; else l.release(); }).catch(() => { });
}
function endEyes() { if (!eyes) return; eyes = null; lock?.release().catch(() => { }); lock = null; $('eyes').hidden = true; try { APP?.hush ? APP.hush() : speechSynthesis.cancel(); } catch { } snd.setMusic($('bgm').checked); toTitle(); }
let eid = null; const hitEyes = v => { if (eyes?.tap(v)) snd.play('ok', .45, v ? 1.2 : 1.5, true); };
$('eyes').addEventListener('pointerdown', e => { if (e.target.closest('button') || eid !== null) return; e.preventDefault(); snd.unlock(); eid = e.pointerId; try { $('eyes').setPointerCapture(eid); } catch { } hitEyes(true); });
for (const n of ['pointerup', 'pointercancel']) $('eyes').addEventListener(n, e => { if (e.pointerId === eid) { eid = null; if (n === 'pointerup') hitEyes(false); } });
$('eyesEnd').onclick = endEyes;

// ---- 画面のボタン
let flip = store.get('mirror', '0') === '1'; const setFlip = v => { flip = v; body.classList.toggle('mirror', v); }; setFlip(flip);
$('viewBtn').onclick = () => { ui.look = LOOK[(LOOK.indexOf(ui.look) + 1) % 3]; viewName(); ui.snap = true; };
for (const [id, f] of [['eyesOf', showEyes], ['modelOf', showModel], ['moreModel', showModel]]) $(id).addEventListener('click', e => { const k = e.target.dataset.k; if (!k) return; $('rev').close(); pend = () => f(k); care(k); });
$('more').addEventListener('click', e => { const k = e.target.dataset.k; if (k) { $('hard').close(); pick(k); } }); $('moreBtn').onclick = () => open('hard');
// ---- 発表会：技を並べて、30秒までの演技を作る
const SHOW = ['kick', 'round', 'hand', 'tuck', 'layout', 'twist', 'macaco'], saved = store.get('show', '').split(',').filter((k, i) => SHOW.includes(k) && (k !== 'round' || !i)).slice(0, CFG.show.max); let act = saved.length ? saved : ['round', 'hand', 'tuck'];
const fits = l => { if (!l.length) return true; if (l.length > CFG.show.max || l.lastIndexOf('round') > 0) return false; const f = film('show', pace, 3, null, l); return f.g.st === 'done' && f.A.length / 60 <= CFG.show.sec && f.g.lx - CFG.step + f.g.ox >= CFG.show.end; };
function program() {
  while (act.length > 1 && !fits(act)) act.pop(); // 遅い速さに変えた時は、30秒に収まる所まで
  $('act').textContent = ''; for (const k of act) { const e = document.createElement('li'); e.textContent = tx[KN[k]]; $('act').append(e); }
  $('sec').textContent = act.length ? `${Math.round(film('show', pace, 3, null, act).A.length / 60)} / ${CFG.show.sec} s` : '';
  $('parts').textContent = ''; for (const k of SHOW) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = tx[KN[k]]; b.disabled = !fits([...act, k]); $('parts').append(b); }
  $('actGo').disabled = !act.length; $('actDel').disabled = !act.length;
}
$('showBtn').onclick = () => { program(); open('show'); };
$('parts').addEventListener('click', e => { const k = e.target.dataset.k; if (k && !e.target.disabled) { act.push(k); program(); } }); $('actDel').onclick = () => { act.pop(); program(); };
$('actGo').onclick = () => { $('show').close(); store.set('show', act); game.list = act.slice(); pick('show'); };
$('dayBtn').onclick = () => { const k = daySkill(), n = dayLeft(); $('dayName').textContent = tx[KN[k]]; $('dayLeft').textContent = `${CFG.day - n}/${CFG.day}`; $('dayEnd').hidden = n > 0; $('dayGo').hidden = n < 1; open('day'); };
$('dayGo').onclick = () => { $('day').close(); pick(daySkill(), true); };
$('mirror').onchange = e => { store.set('mirror', e.target.checked ? 1 : 0); setFlip(e.target.checked); };
$('blink').onchange = e => { store.set('blink', e.target.checked ? 1 : 0); ui.calm = !e.target.checked; };
$('who').onchange = async e => { const w = e.target.value; e.target.disabled = true; try { stage.setMe(await load(w)); who = w; store.set('who', w); } catch { e.target.value = who; } e.target.disabled = false; ui.snap = true; };
const open = d => { if (!ui.title && !cmp && game.st !== 'done') fresh(); $(d).showModal(); $(d).scrollTop = 0; };
document.addEventListener('click', e => { if (!e.target.closest('button')) return; snd.unlock(); snd.play('tap', .7, 1, true); });
for (const b of document.querySelectorAll('[data-a=close]')) b.onclick = () => b.closest('dialog').close();
const care = k => { $('w7').hidden = !(HARD[k] || k === 'show'); const first = store.get('safe', '') !== '1'; $('safe').hidden = !first; $('notice').showModal(); $('notice').scrollTop = 0; }; // 最初の1回だけ、くわしい注意も見せる
const pick = (s, d = false) => { chosen = s; wantDay = d; pend = null; care(s); }; let chosen = 'hand', wantDay = false;
$('start').onclick = () => pick('bridge'); $('start1').onclick = () => pick('hand'); $('start2').onclick = () => pick('tuck');
$('ok').onclick = () => { $('notice').close(); store.set('safe', '1'); review = !!pend; withAd(() => { daily = !pend && wantDay; if (!pend) game.skill = chosen; ui.title = false; body.classList.remove('title'); fresh(); if (pend) { pend(); pend = null; } }); };
const goHome = () => { if (cmp) review = true; withAd(toTitle); }; $('home').onclick = goHome; $('howBtn').onclick = () => open('how'); $('setBtn').onclick = $('pace').onclick = () => { $('adSet').hidden = !Ads.privacy; open('settings'); }; $('adSet').onclick = Ads.options; $('relearn').onclick = () => { store.set('learn', ''); $('how').close(); }; $('how').addEventListener('close', () => { if (ui.title) withAd(() => { }); });
const again = () => { if (daily && dayLeft() < 1) goHome(); else if (toHand) pick('hand'); else withAd(fresh); }; $('again').onclick = again; $('same').onclick = () => withAd(fresh); $('cmp').onclick = compare;
$('revBtn').onclick = () => open('rev');
[...$('faults').children].forEach((b, i) => { b.addEventListener('click', () => { fault = i + 1; $('rev').close(); pend = showFault; care(); }); });
$('only').onclick = () => { game.part = PART[fault - 1]; streak = 0; fresh(); };
$('full').onclick = () => { game.part = null; streak = 0; fresh(); };
for (const [id, k] of [['lvHand', 'hand'], ['lvTuck', 'tuck'], ['lvHard', 'hard']]) $(id).onchange = e => { lvl[k] = +e.target.value; nextUp = null; store.set('lv.' + k, lvl[k]); for (const c of k === 'hard' ? Object.keys(HARD) : [k]) { cnt[c] = 0; store.set('n.' + c, 0); } if (!ui.title && !cmp) fresh(); };
$('speeds').onchange = e => { nextUp = null; setSpeed(+e.target.value); if (!ui.title && !cmp) fresh(); };
$('sound').onchange = e => { snd.setSound(e.target.checked); store.set('sound', e.target.checked ? 1 : 0); };
$('bgm').onchange = e => { snd.setMusic(e.target.checked); store.set('bgm', e.target.checked ? 1 : 0); };
$('vib').onchange = e => { vib = e.target.checked; store.set('vib', vib ? 1 : 0); buzz(20); };
$('lang').onchange = e => { store.set('lang', e.target.value); setLang(e.target.value); };
// 指で描いた線と、その瞬間の体を1枚の絵にする
let purl = '';
async function picture() {
  if (!rec.length) return null; const pick = game.skill === 'tuck' ? rec.reduce((m, s, i) => s.st === 'flip' && s.fl && s.fl.c > (rec[m].fl?.c ?? 0) ? i : m, 0) : game.skill === 'bridge' ? rec.reduce((m, s, i) => s.bu > rec[m].bu ? i : m, 0) : HARD[game.skill] || game.skill === 'show' ? rec.reduce((m, s, i) => s.hip[1] + (s.split || 0) / 50 > rec[m].hip[1] + (rec[m].split || 0) / 50 ? i : m, 0) : Math.max(0, rec.reduce((m, s, i) => s.st === 'air' ? i : m, 0));
  const c = new Compare({ A: rec, marks, g: game, stroke: game.stroke }, { A: rec, marks, g: game, stroke: game.stroke }, 1e9), v = c.view(c.m, pick), st = stage, keep = [ui.snap, ui.sheet, ui.ghost]; Object.assign(ui, { snap: true, sheet: 0, ghost: null }); st.draw(v, 0, ui); st.line.mesh.material.opacity = 1; st.draw(v, 0, ui);
  const e = st.card((g, shot, W, H) => { g.save(); if (flip) { g.translate(W, 0); g.scale(-1, 1); } shot(); g.restore(); g.fillStyle = 'rgba(28,42,61,.86)'; g.fillRect(0, H - 150, W, 150); g.textAlign = 'center'; g.textBaseline = 'middle'; const f = (t, y, s, c) => { g.fillStyle = c; do g.font = `900 ${s}px system-ui,"Hiragino Sans","Noto Sans JP",sans-serif`; while (g.measureText(t).width > W - 60 && --s > 18); g.fillText(t, W / 2, y); }; f($('score').textContent, H - 98, 56, '#ffd35c'); f(`${tx.title}  #techgym`, H - 38, 34, '#fff6e4'); });
  [ui.snap, ui.sheet, ui.ghost] = [true, keep[1], keep[2]]; frame(0); return new Promise(r => e.toBlob(r, 'image/jpeg', .88));
}
$('share').onclick = async () => {
  let pic = null; try { pic = await picture(); } catch { }
  const text = `${HARD[game.skill] || game.skill === 'show' ? tx.stext4.replace('{x}', tx[KN[game.skill]]).replace('{of}', last.of).replace('{n}', last.n) : ({ bridge: tx.stext3, tuck: tx.stext2 }[game.skill] || tx.stext).replace('{n}', last.n)} #techgym`;
  if (APP?.share) { const r = new FileReader(); r.onload = () => APP.share(`${text} ${URL_GAME}`, String(r.result).split(',')[1] || ''); if (pic) r.readAsDataURL(pic); else APP.share(`${text} ${URL_GAME}`, ''); return; }
  // @web-only {
  if (light && navigator.share) { const files = pic ? [new File([pic], 'bakuten.jpg', { type: 'image/jpeg' })] : [], d = files.length && navigator.canShare?.({ files }) ? { files, text: `${text} ${URL_GAME}` } : { text, url: URL_GAME }; try { await navigator.share(d); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const t = encodeURIComponent(text), u = encodeURIComponent(URL_GAME);
  $('stext').textContent = `${text} ${URL_GAME}`; $('copy').textContent = tx.copy;
  $('sx').href = `https://twitter.com/intent/tweet?text=${t}&url=${u}`; $('sl').href = `https://line.me/R/msg/text/?${t}%20${u}`; $('sf').href = `https://www.facebook.com/sharer/sharer.php?u=${u}`;
  if (pic) { if (purl) URL.revokeObjectURL(purl); purl = URL.createObjectURL(pic); $('simg').src = $('ssave').href = purl; } $('simg').hidden = $('ssave').hidden = !pic;
  $('sharing').showModal();
  // @web-only }
};
// @web-only {
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('stext').textContent); $('copy').textContent = tx.copied; }
  catch { const r = document.createRange(); $('stext').style.userSelect = $('stext').style.webkitUserSelect = 'text'; r.selectNodeContents($('stext')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
};
// @web-only }

// ---- 毎回の描画
function frame(dt) { snd.setTune(ui.title ? 'light' : songFor(game.skill));
  banner();
  ui.t += dt; if (dt && !document.querySelector('dialog[open]')) { let d = Math.min(dt, .1); while (d > 0) { const s = Math.min(d, 1 / 60); if (learn && !cmp && guideStep(game)[1]) break; if (!cmp) { if (game.auto) pilot(game); if (!ui.title && !['ready', 'wait', 'done'].includes(game.st)) rec.push(snap(game)); game.update(learn ? s * LEARN : s); } d -= s; } if (game.part && game.st === 'done' && ui.t > partAt) fresh(); }
  if (eyes) { eyes.step(dt); return; }
  const g = cmp ? stepWatch(document.querySelector('dialog[open]') ? 0 : dt) : game; cue(); stage.draw(g, dt, ui); ui.snap = false;
}
let prev = 0, busy = false;
function loop(now) {
  requestAnimationFrame(loop); if (document.hidden || busy) return;
  const still = ui.title || (!cmp && game.st === 'done' && game.pt > 1.2), dt = (now - prev) / 1000;
  if (still && dt < .03) return; // 止まっている画面は、描く回数を半分にする
  if (light && dt < .0125) return; // 120Hzの端末でも60回まで
  prev = now; frame(Math.min(dt, .1)); if (!still) stage.pace(dt);
}
document.addEventListener('visibilitychange', () => { snd.sleep(document.hidden || Ads.showing); if (document.hidden && !Ads.showing) { pid = null; endEyes(); if (!ui.title && !cmp && game.st !== 'done') fresh(); } prev = performance.now(); });
addEventListener('resize', () => { if (stage) { stage.resize(); ui.snap = true; } });

// ---- 準備。音も絵も作り終えてから「はじめる」を押せるようにする
(async () => {
  for (const [k, v] of Object.entries(LANGS)) $('lang').add(new Option(v, k));
  $('sound').checked = store.get('sound', '1') === '1'; $('vib').checked = vib; $('vibLine').hidden = !navigator.vibrate || !light; $('pc').hidden = !pc;
  $('blink').checked = !ui.calm; $('mirror').checked = flip; try { speechSynthesis.getVoices(); } catch { }
  $('bgm').checked = store.get('bgm', '1') === '1'; snd.setSound($('sound').checked); snd.setMusic($('bgm').checked);
  const bar = v => { $('load').firstElementChild.style.transform = `scaleX(${v})`; };
  const L = setLang(guess()); bar(.15);
  await new Promise(r => setTimeout(r)); stage = new Stage(view, light, await figs); frame(0); bar(.4);
  await Promise.all([L, snd.loadSound(v => bar(.4 + .6 * v))]);
  ready = true; $('start').disabled = false; labels(); $('load').style.visibility = 'hidden';
  // @web-only {
  if (debug) window.bk = { get cmp() { return cmp; }, get eyes() { return eyes; }, picture, lvl, game, stage, ui, frame, fresh, setLang, stop: v => { busy = v; } };
  // @web-only }
  // アプリだけ：戻るボタン、データの扱い、広告
  if (CAP) { CAP.App?.addListener('backButton', () => { if (!Ads.showing && !turning && !bakutenBack()) CAP.App.exitApp(); }); $('ver').textContent = window.APP_VERSION || ''; $('ver').hidden = false; Ads.start(v => snd.sleep(v)); }
  prev = performance.now(); requestAnimationFrame(loop);
  // @web-only {
  if (!APP && 'serviceWorker' in navigator && location.protocol === 'https:' || location.hash === '#sw') navigator.serviceWorker.register('sw.js').catch(() => { });
  // @web-only }
})();
