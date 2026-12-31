// 共有用の画像とアイコンを、ゲームの画面から作り直す。
// 使い方: リポジトリの直下を http://localhost:8123 で開いてから node tools/images.mjs
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, locale: 'ja-JP' });
await p.goto('http://localhost:8123/#debug'); await p.waitForFunction(() => window.bk);
await p.evaluate(async () => {
  const { guidePoint } = await import('/js/game.js?v=11'), { game: g, stage: s, ui, frame } = bk; bk.stop(true);
  const F = n => { for (let i = 0; i < n; i++) frame(1 / 60); };
  ui.title = false; document.body.classList.remove('title'); F(3); g.press(0, 1, .5); while (!g.inZone()) F(1); F(14); g.release(); F(26);
  g.press(...guidePoint(0), .5); for (let i = 1; i <= 46; i++) { g.move(...guidePoint(i / 60), .5); F(1); }
  for (const q of ['hud', 'say']) document.getElementById(q).style.display = 'none';
  s.guide.mesh.material.opacity = .5;
  s.vh = 2.35; s.cam.fov = 2 * Math.atan(s.vh / 2 / 8.5) * 180 / Math.PI; s.cam.updateProjectionMatrix();
  s.place = () => { s.cx = .35; s.cam.position.set(.35, 1.95, 8.5); s.cam.lookAt(.35, .83, 0); s.cam.updateMatrixWorld(); }; frame(0);
  const d = document.createElement('div'); d.style.cssText = 'position:fixed;right:56px;top:62px;text-align:center;color:#fff6e4;font-weight:900;text-shadow:0 3px 0 #1c2a3d,0 8px 0 rgba(28,42,61,.4);-webkit-text-stroke:14px #1c2a3d;paint-order:stroke fill;stroke-linejoin:round';
  const word = w => '<div>' + [...w].map((c, i) => `<span style="display:inline-block;transform:${['rotate(9deg) translateY(.07em)', 'translateY(-.05em)', 'rotate(-13deg) translateY(.07em)'][i]}">${c}</span>`).join('') + '</div>';
  d.innerHTML = `<div style="font-size:150px;line-height:1.1;letter-spacing:-.02em">${word('バク転')}${word('バク宙')}</div><div style="font-size:40px;margin-top:16px">Back Handspring &amp; Backflip</div>`;
  document.body.append(d);
});
await p.screenshot({ path: 'img/ogp4.jpg', type: 'jpeg', quality: 86 });
// アイコン。mask は、丸や角丸に切り抜かれても絵が残るよう、内側に寄せて四角いまま描く
const svg = readFileSync('img/icon.svg', 'utf8'), art = svg.replace(/^<svg[^>]*>|<\/svg>$/g, ''), sq = art.replace(/ rx="14"/, '').replace(/<path d="M0 48[^>]*>/, '');
const mask = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#f3a052"/><path d="M0 44h64v20H0z" fill="#20476b"/><g transform="translate(10.500 11) scale(.68)">${sq.replace(/<rect[^>]*>/, '')}</g></svg>`;
for (const [f, n, m] of [['img/icon-180.png', 180, 0], ['img/icon-192.png', 192, 0], ['img/icon-512.png', 512, 0], ['img/icon-mask-512.png', 512, 1], ['android/app/src/main/res/drawable-nodpi/icon_art.png', 432, 1]]) {
  await p.setViewportSize({ width: n, height: n }); await p.setContent(`<style>body{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${m ? mask : svg}`); await p.screenshot({ path: f, omitBackground: !m });
}
await b.close();
