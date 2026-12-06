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
