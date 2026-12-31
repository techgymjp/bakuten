// ウェブ版とアプリに使うファイルを www/ にまとめる。アプリ用は --app を付ける
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'www'), app = process.argv.includes('--app');
fs.rmSync(out, { recursive: true, force: true });
const items = ['index.html', 'style.css', 'js', 'lang', 'assets', 'vendor', 'img/icon.svg', 'CREDITS.md', ...(app ? [] : ['img', 'privacy.html', 'manifest.webmanifest', 'sw.js', 'sitemap.xml'])];
for (const f of items) fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true });
// Google Play 用の組み立てでは、本番の広告を使う
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test';
const version = `v${process.env.VERSION_NAME || require('../package.json').version}${process.env.VERSION_CODE ? ` (build ${process.env.VERSION_CODE})` : ' (dev)'}`;
if (app) {
  fs.writeFileSync(path.join(out, 'js', 'ads-config.js'), `// 組み立ての時に作る\nwindow.AD_MODE = '${mode}';\n`);
  fs.writeFileSync(path.join(out, 'js', 'build-info.js'), `// 組み立ての時に作る\nwindow.APP_VERSION = '${version}';\n`);
  // ウェブ版だけの部分（@web-only { から } まで、または @web-only の付いた行）は、アプリに入れない
  const edit = (f, g) => { const p = path.join(out, f); fs.writeFileSync(p, g(fs.readFileSync(p, 'utf8'))); };
  const strip = f => edit(f, s => { const r = s.replace(/^.*@web-only \{[\s\S]*?^.*@web-only \}.*\n/gm, '').split('\n').filter(l => !l.includes('@web-only')).join('\n'); if (r === s) throw new Error(`@web-only not found in ${f}`); return r; });
  strip('index.html'); strip('js/main.js');
  edit('index.html', s => { const m = '<script type="module" src="js/main.js'; if (!s.includes(m)) throw new Error('main.js not found'); return s.replace(m, `<script src="js/ads-config.js"></script><script src="js/build-info.js"></script>\n${m}`); });
}
console.log(`www/ を作りました（${app ? 'アプリ' : 'ウェブ'}、広告：${app ? mode : 'なし'}、${version}）`);
