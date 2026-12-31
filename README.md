# バク転・バク宙 | Back Handspring & Backflip

指1本で、本物の動きの順番をたどるゲーム。反るバク転と、丸まるバク宙の違いが指で分かる。

遊ぶ: https://techgymjp.github.io/bakuten/

- 入っている技はブリッジ、バク転、バク宙と、難しい技7つ（倒立ブリッジ、ロンダート、伸身宙返り、1回ひねり、ロンダート→バク転、連続バク転、マカコ）です。難しい技の形と間は、計算で作った目安です。技を並べて30秒までの演技を作る「発表会」（バク転、バク宙、倒立ブリッジ、ロンダート、伸身宙返り、1回ひねり、マカコを並べられます）と、1日3回の「今日の1本」もあります。主人公は子ども、大人、70代から選べます。横、後ろ、本人の目線からお手本を見たり、目を閉じて声と音だけで間を取ったりもできます。一度開けば、通信がなくても遊べます。先生の補助が離れていく4段階、手本との見くらべ、「先生に言われたこと」の部分練習があります。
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
| `js/music.js` | 難易度ごとのBGM3曲（同じく計算で作る） |
| `js/main.js` | 画面、入力、言語、シェア |
| `lang/` | 20言語の文章 |
| `sw.js`、`manifest.webmanifest` | オフライン対応と、ホーム画面への追加 |
| `privacy.html` | データの扱い |
| `js/guide.js` | はじめて遊ぶ技での、指の動きの案内 |
| `js/ads.js` | 広告（アプリだけ） |
| `android/`、`capacitor.config.json` | Android アプリ（Capacitor） |
| `scripts/build-web.js` | アプリに入れるファイルを `www/` にまとめる |
| `docs/` | Google Play の掲載文と画像（20言語）、APK の QR コード |
| `tools/figure.py` | `assets/` の作り直し（MakeHuman の CC0 のデータが要る） |
| `tools/images.mjs` | 共有用の画像とアイコンの作り直し |

組み立ての作業は要りません。`python3 -m http.server 8123` を実行し、http://localhost:8123/ を開くと動きます。
`main` に送った内容が、GitHub Pages でそのまま公開されます。

内容を変えたら、`index.html` と `js/` の中の `?v=15` と、`sw.js` の `V` の数字を、すべて同じ数だけ上げます。古いファイルとの混在を防ぐためです。

## Android アプリ

[Capacitor](https://capacitorjs.com/) 8 で、ゲームのファイルをアプリの中に入れています。通信がなくても遊べます。パッケージ名は `jp.techgym.bakuten` です（Google Play に一度出すと変えられません）。

確認用の APK（デバッグ署名、テスト広告）は、`main` に送るたびに GitHub Actions が作ります。

- リリース画面: https://github.com/techgymjp/bakuten/releases/tag/android-latest
- APK を直接: https://github.com/techgymjp/bakuten/releases/latest/download/bakuten.apk

<img src="docs/apk-qr.png" alt="リリース画面の QR コード" width="180">

手元で組み立てる時は、Node.js 22、JDK 21、Android SDK 36 を使います。

```bash
npm ci
npm run android:sync
cd android && ./gradlew assembleDebug
```

### 広告（Google AdMob、アプリだけ）

| 広告 | 出す場面 |
|---|---|
| バナー | タイトル、あそびかた、結果の画面の下 |
| 全画面 | 遊び始める時、「もう1回」、タイトルに戻る時、あそびかたを閉じた時 |
| 見ると得をする広告 | つなげる技と発表会で転んだ時、その技からやり直せる（1回の演技で5回まで。回数は結果に出す） |

- ウェブ版には出しません。アプリでも、「先生に言われたこと」「目を閉じて」「お手本」「見くらべ」の復習の画面には出しません。
- 小さな子も遊ぶので、子ども向けの扱い、だれが見てもよい内容、好みに合わせない広告だけを頼みます。
- 広告ユニットの ID は `js/ads.js` の `production`、AdMob のアプリ ID は `android/app/src/main/res/values/strings.xml` に入れます。本番の ID が空の種類は、本番の組み立てでは出ません。
- Google Play に出す AAB は、GitHub の Secrets に `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` がある時だけ、本番の広告で作ります。鍵とパスワードはリポジトリに入れません。
- `index.html` と `js/main.js` の `@web-only` の部分は、アプリに入れる時に取り除きます。

掲載文、画像、申告の答え、出し方は [docs/store/listing.md](docs/store/listing.md) にあります。

## ライセンス

著作権はテックジム株式会社にあります。許可なく複製、改変、再配布、公開、販売はできません。受講生が学習のために使うことは認めます。くわしくは [LICENSE](LICENSE) をご覧ください。同梱の部品は、それぞれの権利に従います。

素材の出どころは [CREDITS.md](CREDITS.md) にあります。
