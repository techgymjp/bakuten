# 素材の出どころ

| 素材 | 出どころ | 権利 |
|---|---|---|
| 蹴る音、手が着く音、着地の音、マットに沈む音、腕を振る音、合図の音、体育館の空気 | `js/sound.js` の計算で作成 | このゲームのために作成。録音や配布素材は不使用 |
| BGM | `js/music.js` の計算で作曲、演奏 | このゲームのために作成。録音や配布素材は不使用 |
| 人物の体、顔、髪、目、服、靴 `assets/` | [MakeHuman](https://github.com/makehumancommunity/makehuman) の人体、年齢、体型、骨の重みのデータと、公式の素材集 `makehuman_system_assets_cc0.zip`（young_asian_male と middleage_asian_male の肌、short01、short02、eyebrow001、eyelashes01、low-poly、male_casualsuit06、shoes05）。`tools/figure.py` で体型を混ぜ、服の色を塗り直し、使う所だけを残した | CC0 1.0（[公式の説明](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md)）。MakeHuman のプログラムは使っていない |
| 教室、鏡、マット、アイコン、共有用の画像 | このリポジトリのプログラムで作成 | このゲームのために作成 |
| 「目を閉じて」の声 | 遊ぶ端末やブラウザに入っている読み上げ機能 | 音声ファイルは入れていない |
| 3D描画の部品 `vendor/three.min.js` | [three.js](https://github.com/mrdoob/three.js) 0.180.0 から必要な部分だけを抜き出したもの | MIT（`vendor/three.LICENSE.txt`） |

空中、着手、突き放しの秒数の目安は、[ACST-BJ の解説](https://acst-bj.com/tricks/back-handspring/)にある実測値を参考にしました。1人の動画から測られた値で、誰でも同じ秒数になるという意味ではありません。図、文章、動画は使っていません。バク宙の秒数は、物理の計算に合わせて決めた目安で、実測値ではありません。
