# バク転・バク宙 | Back Handspring & Backflip

指1本で、本物の動きの順番をたどるゲーム。反るバク転と、丸まるバク宙の違いが指で分かる。

遊ぶ: https://techgymjp.github.io/bakuten/

- 入っている技はブリッジ、バク転、バク宙と、難しい技7つ（倒立ブリッジ、ロンダート、伸身宙返り、1回ひねり、ロンダート→バク転、連続バク転、マカコ）です。難しい技の形と間は、計算で作った目安です。技を並べて30秒までの演技を作る「発表会」（全部の技を並べられます）と、1日3回の「今日の1本」もあります。主人公は子ども、大人、70代から選べます。横、後ろ、本人の目線からお手本を見たり、目を閉じて声と音だけで間を取ったりもできます。一度開けば、通信がなくても遊べます。先生の補助が離れていく4段階、手本との見くらべ、「先生に言われたこと」の部分練習があります。
- 内容は、まだ体操の指導者の監修を受けていません。技の並びは遊ぶための順番で、実際に練習してよい順番ではありません。
- 本当の練習は、指導者とマットのある場所で。一人で試さないでください。

## 中身

| 場所 | 内容 |
|---|---|
| `js/config.js` | 時間の遅さ、離す時の幅、線の許す幅、はじく時の幅など、調整する値のすべて |
| `js/replay.js` | お手本とよくある動きの自動操作、見くらべの再生 |
| `js/game.js` | 進行と判定 |
| `js/body.js` | 体の骨組みと、場面ごとの形 |
| `js/more.js` | 倒立ブリッジとマカコの形 |
| `js/scene.js` | 教室、鏡、床、目印の描画 |
| `js/figure.js`、`assets/` | 人物。人体のデータを骨組みに合わせて動かす |
| `js/eyes.js` | 「目を閉じて」。声と音の拍子と、押す・離すの判定 |
| `js/sound.js` | 音（すべて計算で作る） |
| `js/music.js` | BGM（同じく計算で作る） |
| `js/main.js` | 画面、入力、言語、シェア |
| `lang/` | 20言語の文章 |
| `sw.js`、`manifest.webmanifest` | オフライン対応と、ホーム画面への追加 |
| `privacy.html` | データの扱い |
| `android/` | Android アプリ |
| `tools/figure.py` | `assets/` の作り直し（MakeHuman の CC0 のデータが要る） |
| `tools/images.mjs` | 共有用の画像とアイコンの作り直し |

組み立ての作業は要りません。`python3 -m http.server 8123` を実行し、http://localhost:8123/ を開くと動きます。
`main` に送った内容が、GitHub Pages でそのまま公開されます。

内容を変えたら、`index.html` と `js/` の中の `?v=10` と、`sw.js` の `V` の数字を、すべて同じ数だけ上げます。古いファイルとの混在を防ぐためです。

## Android アプリ

ウェブ版をそのまま中に入れたアプリです。通信の権限は持ちません。JDK 17 以上、Gradle 8.13 以上、Android SDK 36 で組み立てます。

```
cd android
gradle assembleDebug    # 手元で試す APK
gradle bundleRelease    # Google Play に出す AAB
```

AAB の署名には、環境変数 `BAKUTEN_KEYSTORE`、`BAKUTEN_STORE_PASSWORD`、`BAKUTEN_KEY_ALIAS`、`BAKUTEN_KEY_PASSWORD` を渡します。渡さない時は、署名のない AAB ができます。鍵はリポジトリに入れません。

素材の出どころは [CREDITS.md](CREDITS.md) にあります。
