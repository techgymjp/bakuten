# バク転・バク宙 | Back Handspring & Backflip

指1本で、本物の動きの順番をたどるゲーム。反るバク転と、丸まるバク宙の違いが指で分かる。

遊ぶ: https://techgymjp.github.io/bakuten/

- いまは段階2の試作で、入っている技はバク転とバク宙です。
- 本当の練習は、指導者とマットのある場所で。一人で試さないでください。

## 中身

| 場所 | 内容 |
|---|---|
| `js/config.js` | 時間の遅さ、離す時の幅、線の許す幅、はじく時の幅など、調整する値のすべて |
| `js/game.js` | 進行と判定 |
| `js/body.js` | 体の骨組みと、場面ごとの形 |
| `js/scene.js`、`js/mesher.js` | 体育館と人物の描画 |
| `js/sound.js` | 音（すべて計算で作る） |
| `js/music.js` | BGM（同じく計算で作る） |
| `js/main.js` | 画面、入力、言語、シェア |
| `lang/` | 20言語の文章 |
| `tools/images.mjs` | 共有用の画像とアイコンの作り直し |

組み立ての作業は要りません。`python3 -m http.server 8123` を実行し、http://localhost:8123/ を開くと動きます。
`main` に送った内容が、GitHub Pages でそのまま公開されます。

内容を変えたら、`index.html` と `js/` の中の `?v=4` の数字を、すべて同じ数だけ上げます。古いファイルとの混在を防ぐためです。

素材の出どころは [CREDITS.md](CREDITS.md) にあります。
