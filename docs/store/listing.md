# バク転・バク宙　Google Play の掲載文と手順

**出すのは、教室の先生が内容を確認した後にしてください。** 先生の監修が済むまで、「復習に使える」「上達する」とは書けません。下の文にも入れていません。

## 掲載文

### 日本語
- アプリ名：バク転・バク宙
- 短い説明：押す、離す、なぞる。指1本で、バク転とバク宙の動きの順番をたどるゲーム。
- 詳しい説明：

振り込み、踏み切り、アーチ、支え、突き放し、着地。バク転を作る動きを、指1本の「押す、離す、なぞる、はじく」に置きかえたゲームです。

・ブリッジ、バク転、バク宙
・倒立ブリッジ、ロンダート、伸身宙返り、1回ひねり、マカコ、連続バク転などの難しい技
・技を並べて30秒までの演技を作る「発表会」
・補助なし、本当の速さで1日3回だけ挑戦する「今日の1本」
・6分の1の速さから、本当の速さまで
・主人公は子ども、大人、70代
・通信なしでも遊べます

実際の練習は、必ず指導者とマットのある教室で行ってください。ひとりで試さないでください。このゲームは練習の代わりにはなりません。技の並びは遊ぶための順番で、練習してよい順番ではありません。このゲームの内容は、まだ体操の指導者の監修を受けていません。（監修が済んだら、最後の1文を直す）

### English
- Title: Back Handspring & Backflip
- Short: Press, release, trace. Follow the moves of a back handspring with one finger.
- Full:

Swing, takeoff, arch, support, push-off, landing. This game turns the moves of a back handspring into one-finger actions: press, release, trace and flick.

- Bridge, back handspring and backflip
- Harder skills: round-off, layout, full twist and handspring series
- Showcase: line up skills into a routine of up to 30 seconds
- Today's Skill: three tries a day at real speed with no support
- From one-sixth speed up to real speed
- Play as a child, an adult or someone in their 70s
- Playable offline

Real practice belongs in a gym with a coach and mats. Do not try this alone. This game does not replace training. The order of the skills is for play only. This game has not yet been reviewed by a gymnastics coach.

### 한국어
- 제목: 백핸드스프링 덤블링
- 짧은 설명: 누르고, 떼고, 따라 그리기. 손가락 하나로 덤블링 동작의 순서를 따라가는 게임.
- 자세한 설명:

휘두르기, 도약, 아치, 지지, 밀어내기, 착지. 덤블링을 이루는 동작을 손가락 하나의 누르기, 떼기, 따라 그리기, 튕기기로 바꾼 게임입니다.

- 브리지, 백핸드스프링, 백플립
- 론다트, 몸 펴 뒤로 돌기, 한 바퀴 비틀기, 연속 핸드스프링
- 기술을 이어 30초까지의 연기를 만드는 발표회
- 하루 3번, 실제 속도로 도전하는 오늘의 한 판
- 인터넷 없이도 즐길 수 있습니다

실제 연습은 반드시 지도자와 매트가 있는 체육관에서 하세요. 혼자 시도하지 마세요. 이 게임은 연습을 대신하지 않습니다. 아직 체조 지도자의 감수를 받지 않았습니다.

## 画像
- アイコン：icon-512.png
- フィーチャー画像：feature-1024x500.png
- スマホの画面：phone-1.png〜phone-7.png（1080×1920）

## 申告の答え（アプリの作りに基づく）
| 項目 | 答え |
|---|---|
| プライバシーポリシー | https://techgym.jp/privacy-policy/ |
| アプリへのアクセス | 制限なし（ログインなし） |
| 広告 | 含む |
| 広告 ID | 使用する（広告またはマーケティング、アナリティクス） |
| データの収集、共有 | アプリ自体は集めない。AdMob が、広告 ID とアプリの操作を、広告とアナリティクスのために集めて共有する。通信は暗号化 |
| コンテンツの評価 | 暴力、性的な内容、賭け事、利用者どうしのやりとりは、すべてなし |
| 対象年齢 | 13歳以上（13歳未満を含めると、広告と子ども向けの追加の決まりがかかる） |
| 分類 | ゲーム → スポーツ |

申告の画面や決まりは変わることがあります。出す日の画面の文を読んで答えてください。

## 出す手順
1. Release（android-latest）の APK をスマホに入れて、遊べることを確かめる（テスト広告が出る版で、ストアには出せない）
2. AdMob でアプリと広告ユニット3つ（バナー、インタースティシャル、リワード）を作り、ID を `android/app/src/main/res/values/strings.xml` と `js/ads.js` に入れる
3. GitHub の Settings → Secrets and variables → Actions に、`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` を登録する
4. Actions の「Android build」を動かし、Artifacts の `bakuten-release-aab` を取り出す
5. Play Console の「製品版」で新しいリリースを作り、AAB を出す
