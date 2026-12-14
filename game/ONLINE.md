# メガネハント　オンライン討伐

2026年12月14日版。 [メガネハント](https://mattya189.github.io/tarunru-hunt/) のタイトルから「オンライン討伐」を選択。部屋管理と接続情報の交換には既存の Supabase を使い、直接接続が難しい場合は Cloudflare TURN で中継する。中継用の一時認証情報は部屋の参加者にだけ発行する。

## 本番サービスの試験

- [2人の招待リンク試験](https://github.com/mattya189/tarunru-hunt/actions/runs/49201016726) では、実際の部屋管理と発行関数を使った。Chrome の選択済み候補ペアの両端が relay、events と state の両経路が open であることを確認。試験個体を32.63秒で討伐し、与ダメージ928と1,067の合計が1,995に一致した。途中で各プレイヤーが1回ずつ倒れた。両者の戦績は一致した。開発ビルドで描画を省く設定を使用した。
- [3人の招待・再接続試験](https://github.com/mattya189/tarunru-hunt/actions/runs/49201357868) では本番中継を強制し、1人のゲストの接続を意図的に切断。新しい接続で同じ戦闘に復帰し32秒で討伐。3人の保存結果が一致した。2人の試験と同じく、開発ビルドで描画を省いた。
- [4人の自動マッチング試験](https://github.com/mattya189/tarunru-hunt/actions/runs/49201286187) では、2台の独立したGitHub Actions実行マシンで各2人が参加し、4人とも発行成功。公開用ビルドで描画を有効にした。全接続で両端 relay、2経路の開通を確認。パーティーが3回倒れて15.97秒で討伐失敗。与ダメージ650、605、653、667と4画面の戦績データ全体が一致した。
- [4人用の試験コード](tools/test-online-distributed.py) は実際のビルドに対して、公開参加者と混ざらないようテスト用の識別子を追加し、テスト側だけで中継を強制。通常のゲームでは使用可能な経路を WebRTC が選択する。
- 試験は指定の回線と自動入力による結果。ゲームが公開されても、実機や全技で確認できていない範囲は末尾の「残件」を参照。

## 戦闘画面とリザルトの例

同じPC上の独立したChromiumブラウザコンテキストで、大剣同士の2人プレイを実行。Supabaseの実際の部屋に招待リンクで参加し、events と state の両方を開いた。ブラウザからの部屋APIは試験環境のネットワーク制約に合わせてHTTPを転送し、STUNはローカルの試験用を指定。試験個体のHP1,995に対して984と1,011ダメージで討伐した。WebGLの描画を有効にした記録。

![味方の名前・HP・通信状況を示す戦闘画面](docs/online/hunt.png)

![共鳴獣・双環を2人で討伐した結果](docs/online/result.png)

## 遊び方

タイトルの「オンライン討伐」からモード、表示名、解放済みキャラクター、危険度を選ぶ。「全国自動マッチング」は同じビルド、同じモード、同じ危険度で、共通の討伐候補を持つ部屋を探す。「部屋を作る」で非公開の部屋を作り、「リンク共有」で友達を招待できる。表示名は12文字まで。リンクを持つ人は準備中の部屋に入れる。P2Pで相手にIPアドレスが伝わる場合がある。

- 2〜4人で全員が準備完了するとホストが出発できる。開始後は同じ接続情報を持つゲストの再接続に限定する。
- ランダム強化討伐は全員の候補の共通部分から単体を抽選。物語の進行、クエストの解放、個別の特別条件を参照する。複数体連戦やイベント限定の一部は対象外。
- 専用討伐は「共鳴獣・双環（試験個体）」のみ。既存モデルを使い、検証用の基礎HPを1,050に設定。HP70%と35%で生存者に核が付き、自分の攻撃で各85ダメージを与えると破壊できる。全員の核を11秒以内に破壊すると障壁が消える。密集すると分散攻撃の範囲が拡大し、時間経過で間隔が縮まる。
- 力尽きた合計が3回で失敗。最初の2回は観戦後8秒でHP全快、薬の残数を維持。復活後の無敵は3秒、攻撃開始で解除。ホストが完全離脱すると中断。
- 戦績は端末に直近50件保存。履歴の「部位」は試験個体の核へのダメージ。「異常」は玉の劇毒フィールドの初回命中とミミックの新規毒付与を集計する。全国記録の送信や物語のクリア処理を通らない。P2Pのホストは結果を変更できるため競技用の証明には使えない。

## 仕組みと変更箇所

| ファイル | 役割 |
| --- | --- |
| [src/main.ts](src/main.ts) | タイトルからの遅延読み込み、既存フィールド・戦闘クラスの取得、各人のモデル・スキン・音声の準備、ムービー、終了時の解放、協力戦中の解像度制御 |
| [src/online/catalog.ts](src/online/catalog.ts) | 既存クエストと集会場からの抽選候補、専用モンスター定義、人数補正 |
| [src/online/lobby.ts](src/online/lobby.ts) | 公開募集・招待、準備完了、全員の読み込み待ち、同時開始、HUD、戦績、受信確認・再送 |
| [src/online/network.ts](src/online/network.ts) | ルームとの通信、SDPとICE候補の一括交換、WebRTCの2経路、時刻差・RTT・欠落推定、世代別の再接続 |
| [src/online/hunt.ts](src/online/hunt.ts) | ホスト側の戦闘時計、ヘイトと対象固定、参加者・戦闘不能・ギミック管理、入力と状態の同期 |
| [src/online/visuals.ts](src/online/visuals.ts) | 姿勢や効果の再生、位置補間、予告円と投射物の再利用、遠い味方の姿勢更新間引き |
| [src/battle.ts](src/battle.ts) と [src/input.ts](src/input.ts) | 既存のキャラ操作、200ms先行入力、当たり判定、ジャストガード・回避、敵固有の被ダメージ処理を共有 |
| [SQL](supabase/migrations/20261214000000_hunt_coop.sql) と [発行関数](supabase/functions/hunt-turn/index.ts) | 部屋の排他制御、権限、期限、シグナリング、TURN発行。既存ランキングと別スキーマ |

既存の単体戦・連戦で使う Battle を利用する。ホストにモンスターの戦闘インスタンスを1つ、各人の操作用インスタンスを1つずつ設けた。各人の攻撃を共通の敵に渡し、敵のAIとHP更新はホストに集約。各ゲストは操作情報だけを上りに送り、移動を短時間予測する。仲間は攻撃・移動衝突の対象に含めない。

戦闘は30Hz固定。通常15Hzで差分を送り、遅延や欠落が多い場合は10Hzに下げる。毎秒の基準状態を信頼性のある経路で共有し、差分同士には依存させない。HP・戦闘不能・形態・結果は順序保証付きの events、位置と移動は順序保証なし・再送なしの state へ分離。ゲストの操作時刻はホストとの時計差とRTTから補正し、最大90msに制限。防御開始のタイミング補正であり、確定済みのダメージを巻き戻す仕様はない。

| 人数 | HP | 攻撃力 | 共通怯み耐性 | 継続ダメージ耐性 | 敵の行動時計 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2 | 1.90 | 1.00 | 1.50 | 1.30 | 1.05 |
| 3 | 2.70 | 1.05 | 2.00 | 1.60 | 1.10 |
| 4 | 3.50 | 1.10 | 2.50 | 1.90 | 1.15 |

開始人数を固定し、離脱でHPを再計算しない。攻撃頻度の暫定実装は敵時計を進めるため、予備動作の実時間にも影響する。耐性は対応済みの毒などの継続ダメージで近似。専用の蓄積、固定値の部位耐久、専用時計や召喚物には個別検証が必要。

## 本番設定

1. 既存の Supabase プロジェクト shiosai-hunt-rankings に上記のSQLと hunt-turn は適用済み。適用済みの作成SQLを再実行しない。部屋と参加者は45秒、接続情報は30秒有効。期限切れは参照時に無効にし、古い行は後続の参加処理などで掃除する。
2. 既存プロジェクトでは設定済み。再設定が必要な場合は [Cloudflare Realtime TURN の手順](https://developers.cloudflare.com/realtime/turn/generate-credentials/) でTURNキーを作る。付与された uid と secret をそれぞれ TURN_KEY_ID と TURN_KEY_API_TOKEN として [Supabase の Secrets](https://supabase.com/dashboard/project/rncgojznjoreexjcpgwq/functions/secrets) に登録。管理用の値をクライアント、VITE_ 変数、Git、チャットに入れない。
3. 発行関数は参加用トークンを RPC で確認し、2人以上の部屋に最長30分の一時資格情報を返す。JWTの事前検証は無効にし、関数内で参加者を照合する。有効な参加者からの要求でも、鍵が未設定または形式不正ならHTTP 503、発行元の拒否などは502となる。認証情報が取得できない場合はSTUN経由の直接接続を試す。
4. 異なる実回線の試験部屋で招待・自動募集の双方を確認。WebRTCの統計から選択された候補ペアの candidateType を確認し、relay を強制した検証用ビルドでも成功・失敗・復帰を試す。iPhone SafariとPC間、Wi-Fiと携帯回線の変更、アプリ切り替え、連戦、メモリと発熱を確認する。
5. 更新時は game/dist の内容を Pages の公開ルートに配置。旧ビルドのキャッシュが残る場合は参加者全員がページを再読み込みする。

[Cloudflare 料金](https://developers.cloudflare.com/realtime/sfu/platform/pricing/) はSFUとTURN合算で毎月の最初の1,000GBまで無料、以降は送信1GBあたり0.05米ドル。例として合算1,200GBなら超過分は10米ドル。[Supabase の転送枠](https://supabase.com/kb/faqs/platform/egress-cost) はFreeで通常の送信が月5GB。既存ランキングとプロジェクト枠を共有する。料金プランは変更していない。大量接続前に招待乱用、発行回数、転送量、DB負荷を監視する。

## 検証の再現

game ディレクトリで Node.js 22 以降、Python Playwright、Chromium を使用。ループバックの一時DBとTURNはテスト専用。公開サービスにしない。各コマンドは1回ずつ実行する。

```sh
npm ci
npm run build
npm install --no-save --package-lock=false @electric-sql/pglite@0.6.3 node-turn@0.0.6
python -m pip install playwright
python -m playwright install chromium
export CHROMIUM=$(python -c 'from playwright.sync_api import sync_playwright; p=sync_playwright().start(); print(p.chromium.executable_path); p.stop()')
bash tools/test-online.sh rpc
TURN=1 STUN=1 SYNC=1 bash tools/test-online.sh tools/test-online-catalog.py
TURN=1 STUN=1 INVITE=1 HUNTER=greatsword bash tools/test-online.sh tools/test-online.py 2
TURN=1 RECONNECT=1 bash tools/test-online.sh tools/test-online.py 2
TURN=1 HUNTER=greatsword DEFENSE=1 bash tools/test-online.sh tools/test-online.py 2
TURN=1 HEADLESS_FAST=1 bash tools/test-online.sh tools/test-online.py 3
TURN=1 HEADLESS_FAST=1 MODE=random HUNTER=greatsword bash tools/test-online.sh tools/test-online.py 4
TURN=1 HEADLESS_FAST=1 IMPAIR=1 INVITE=1 HUNTER=greatsword bash tools/test-online.sh tools/test-online.py 4
TURN=1 HEADLESS_FAST=1 HUNTER=greatsword,reaper,prankster,mimic bash tools/test-online.sh tools/test-online.py 4
TURN=1 HEADLESS_FAST=1 HUNTER=tachi,flare,sniper,naganotama bash tools/test-online.sh tools/test-online.py 4
```

HEADLESS_FAST はモデルのロード後にWebGL描画を省いてCPU負荷を抑える。実際の WebRTC、戦闘処理、DOM、結果保存を実行する。IMPAIR は送信時に片道45ms遅延させ、高頻度パケットの8通に1通を破棄する。DEFENSE はジャストガードと回避の判定時刻を固定するため、試験用にホストで攻撃を発生させる。混成チーム試験に限り、隔離されたブラウザで解放済みのテスト進行を作成する。既存ユーザーのセーブにはアクセスしない。

## 確認結果

いずれもこの開発中の試験記録。自動操作の討伐時間は難易度の推奨値には使えない。

| 試験 | 確認したこと |
| --- | --- |
| 本番SupabaseのRPC | 参加上限、共通候補、別部屋との隔離、Offer・Answer、全員準備、開始後の入室拒否、ホスト退出後の閉鎖 |
| 2人の直接通信 | 公開用ビルドで30.03秒の成功、開発ビルドでも成功・失敗を確認 |
| 3人のローカルTURN | リレー経由で30.73秒の失敗、全員の終了時刻と保存結果が一致 |
| 4人の直接通信 | 全員大剣で19.37秒の討伐。938、902、823、1,012の合計が3,675HPと一致 |
| 4人のローカルTURN | 自動募集でオチメガネと戦い29.27秒で失敗。試験個体では混成チーム2組で8キャラ全員の与ダメージとソロ進行の保持を確認 |
| 遅延・欠落 | 初期試験で結果が届かないケースがあり受信確認と再送を追加。4人、片道45ms、移動・位置データ12.5%破棄の再試験で結果一致 |
| 切断・復帰 | ゲストのPeerConnectionを切り、新しい接続へ張り直して結果一致。ホストのタブ強制終了による中断と、未完了試合の履歴非登録を確認 |
| 防御・復活 | 実通信でゲストのジャストガードと回避を発生させた。2人同時に倒れ、8秒後に復活、薬2個を保持、無敵中の被弾拒否と攻撃開始による解除を確認。3回目の失敗後、同じ画面から再募集して2戦目開始 |
| 通常候補30体の同期 | SYNC=1 でホストとゲストの独立した2画面を実際のDataChannelで接続。30体とキャラ別8ケース、計38件について各390ステップ（戦闘時間13秒）を高速実行。各ケースで2人への対象切替、差分の受信、最終再同期時の敵HP・AIの行動状態・参加者HP・戦闘時計の一致を確認。全フェーズの討伐試験は未実施 |
| ソロ | 既存の test-balance-smoke.mjs で8キャラのタッチHUDと入力が通過。オンライン試験中に従来のランキング用RPCへの送信を検出せず |
| ビルド | TypeScript検査、Viteの本番ビルド成功。メインのJavaScriptにサイズ警告あり。テスト用TURN資格情報と開発者用の操作窓口は本番のJSに含めていない |

## 残件

- iPhone Safari とPCの実機間、家庭回線と携帯回線の組合せ、Wi-Fi切替、長時間バックグラウンド、端末の60FPS・発熱・消費メモリは未確認。
- 全技・派生・スキン・ボイス・ボス固有の演出と当たり判定に対する網羅試験は未完。独自AIの一部は主対象中心で、召喚物ごとの別対象選択、個別の状態保持、複数部位やバリア耐久の共通補正は追加対応が必要。ゲストで予告・投射物・特殊ゲージの一部を簡略表示している。
- 専用モンスターは試験用の1体。正式モデルや個別アニメーション・ボイス等の自動読み込みは未対応。将来のレイド、連戦、怪物異変調査、報酬、ホスト移行は未実装。
- 参加後のRTT・欠落を計測して警告・送信頻度を調整。接続前の品質による最適な部屋の割当や全国規模の負荷試験は未実施。資格情報の有効期限・発行頻度の制限だけでは大量利用による転送費のリスクが残る。
- 端末を閉じたりページ自体を再読み込みしたゲストはセッションを失う。自動再接続は同じタブ内の一時切断向け。結果送信時にホストがすぐページを閉じた場合も再送できない。
