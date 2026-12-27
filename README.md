# もようがえ

自分の手で部屋を模様替えして、光まで自由に決められる、無料のお部屋づくりキットです。
ブラウザで開くだけで動きます。登録もインストールもいりません。

[![もようがえの紹介動画](media/reel.webp)](https://github.com/matsuni-kk/moyougae/releases/latest/download/moyougae_reel.mp4)

**[いますぐ触る](https://matsuni-kk.github.io/moyougae/)** ／ **[ダウンロードする](https://github.com/matsuni-kk/moyougae/releases/latest)** ／ **[音つきの動画を見る](https://github.com/matsuni-kk/moyougae/releases/latest/download/moyougae_reel.mp4)**

## できること

- **家具と小物124種**を、引っぱって置く、回す、重ねる。「別の形」を押すたびに、新しい形をその場で作ります。
- **木・布・革・金属・石**などの質感と、しま・格子・花などの模様、好きな色を、部分ごとに選べます。
- **壁・床・窓・外の景色**も変えられます。左右の壁を別々にもできます。
- **光のレシピ**を1つ押すと、朝の光、夕日、夜の灯りへ変わります。いまの時刻に合わせ続けることもできます。
- **写真、1日の動画、触れるHTML、3Dデータ（GLB）** で書き出せます。

![お手本の部屋](media/rooms.jpg)

![同じ部屋の朝・昼・夕・夜](media/day.jpg)

## ダウンロードできる物

| ファイル | 中身 |
|---|---|
| `moyougae.zip` | 本体のHTML、お手本の部屋8つ、光だけを使う部品、説明書 |
| `moyougae_furniture_glb.zip` | 家具と小物124点の3Dデータ（GLB、単位はメートル）と一覧ページ |
| `moyougae_reel.mp4` | 紹介動画（64秒、2160×2160、音つき、文字なし） |

## 使ってよい範囲

- 3Dデータ、お手本の部屋、作った部屋・写真・動画は **CC0** です。仕事でも、売り物でも、作り変えても、許可や名前の表示なしで使えます。
- プログラムは **MIT License** です。くわしくは [LICENSE.txt](LICENSE.txt) をご覧ください。

## 動く環境

- パソコンの Chrome・Edge・Safari の新しい版。スマートフォンの画面幅と指の操作にも対応しています。古い機種では重くなることがあります。
- 動画の書き出しは、パソコンの Chrome か Edge で使えます。
- 個人が作った無料の道具です。Meta や Muse とは関係がありません。

## 自分で組み立てる

```bash
npm install
```

```bash
npm run build
```

`dist/もようがえ.html` ができます。家具は `src/items/`、質感は `src/mat.js` と `src/tex.js`、光は `src/light.js` と `src/gi.js` にあります。家具を足すときは、`src/items/` の近い物をまねて書き、`node tools/check.mjs 12 1 種類の名前` で形を検査します。`tools/` の確認用の道具は、Google Chrome が入った Mac で動かす前提です。

## In English

Moyougae is a free room-decorating toy that runs in your browser: 124 kinds of procedural furniture, swappable materials, patterns and colours, and light that follows the time of day. Everything you make, and all bundled 3D data, is CC0. The code is MIT.
