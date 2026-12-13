# 火力バランスのローカル検証

この文書の計測はローカル検証。再計測するときは `game` ディレクトリから起動する。

```sh
npm ci
VITE_OFFLINE_HUNT=1 npm run dev -- --host 127.0.0.1 --port 5195
```

## 実戦の再計測

別ターミナルで Playwright をインストールし、同じ URL を使う。

```sh
npm install --no-save playwright
npx playwright install chromium
HUNT_URL=http://127.0.0.1:5195 node tools/balance-run.mjs --seeds=30 --jobs=5 --out=balance-results.jsonl
```

- 登録済みのクエストとストーリーから遭遇を列挙する。固定標的は `balance-fixed`。
- `--profiles=beginner,basic,core,full,expert` で操作方針を選べる。既定もこの5種類。
- `--encounters=monster001,ganmel`、`--hunters=greatsword,tachi` で範囲を絞れる。
- 同じ出力に続けるときは `--resume=1` を付ける。違うコードの結果を混ぜない。
- ゲーム実時間相当の150秒で打ち切る。短い確認は `--seeds=1`、`--trace=1` でイベントを見る。
- 計測経路は開発モード専用。ストーリー進行、ランキング、スキン解放を書き込まない。
- ブラウザにインストール済みの Chromium を使う場合は `HUNT_CHROMIUM` に絶対パスを指定できる。

## モバイル動作チェック

```sh
HUNT_URL=http://127.0.0.1:5195 node tools/test-balance-smoke.mjs
```

8キャラの戦闘開始、横持ちの追加ボタン、通常攻撃のタッチ操作を確認する。テスト用の解放データは一時ブラウザコンテキスト内だけで使う。

## 鳥Dの計測

上記のローカルサーバーで `/?balance-harness&test` を開き、開発者コンソールから次の式を実行すると、15技、全硬直、射撃の吸収・反射、覚醒、減速、ガード・回避、浄化、引き継ぎを検査できる。

```js
await import('/tools/test-bird-d.mjs').then(m=>m.verify())
```

```sh
HUNT_URL=http://127.0.0.1:5195 node tools/balance-run.mjs --encounters=bird-d --profiles=expert --seeds=20 --jobs=3 --lanes=3 --out=bird-d.jsonl
```

HP 5900。技の予兆と既知の硬直時間に合わせ、通常の操作入力で戦う。大剣は連撃をガードし、双翼薙ぎに反撃斬りを使う。射撃は反射の構えを避ける。60Hzの自動操作による討伐成功時の中央値で、ヒットストップを含む。150秒で打ち切る。端末の描画性能や人間の初見プレイの測定には使えない。

|操作キャラ|討伐成功|秒|
|---|---:|---:|
|大剣|20/20|76.1|
|死神|20/20|78.4|
|ミミック|20/20|68.2|
|太刀|20/20|64.2|
|フレア|20/20|103.4|
|玉|17/20|98.9|
|スケベなガキ|20/20|108.3|
|スナイパー|17/20|112.0|
