# 怪物大戦 ONLINE — 接続試作 v0.1
既存ゲームとは別のサーバー。通常クエスト・ランキング・公開版には変更なし。現時点は招待制ルームと開始通知のみで、3D戦闘は未実装。

Render Web Service の設定:
- Repository: mattya189/tarunru-hunt
- Branch: online-pvp-prototype
- Root Directory: online-server
- Region: Singapore
- Instance Type: Free
- Build Command: npm install --omit=optional --ignore-scripts && npm run check
- Start Command: npm start
- Health Check Path: /health
- Environment Variable: FRIEND_ACCESS_KEY (16文字以上のランダムな共通キー、公開禁止)
- Auto Deploy: Off

公開URLを2端末で開いて同じキーで接続し、一方で作成したルームコードをもう一方で入力。双方が準備完了後、ホストが同期テスト開始を押す。最大4人。応答速度測定も可能。

WebSocket: /ws。最初に auth、その後 create/join/leave/ready/test-start/ping。認証なしのルーム操作不可。試作中は最大8ルーム、32接続、サーバー再起動でルーム消失。開始通知は実戦用の厳密な時刻同期ではない。

ローカル: npm install && FRIEND_ACCESS_KEY='ローカル専用の16文字以上のランダムキー' npm start
ブラウザ http://localhost:10000 で接続する。
GitHub Pages のクライアント統合時は ALLOWED_ORIGINS に正確なオリジンを設定する。共通キーはブラウザのコードに埋め込まない。
