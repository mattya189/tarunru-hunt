# 拡張前調査と移行順序

対象は GitHub Pages 本体 main の 345e8b9。配信用ルートには触れず、game/ のソースとローカル生成物で比較する。

|領域|現状と移行対象|
|---|---|
|モンスターとAI|個別ディレクトリの config、Battle 派生、視覚効果を main.ts の loadBattle が直接選択。静的 import と instanceof がタイトル時の依存を増やす。単体と召喚・複数体の生成コードは同じ分岐にある。|
|ハンターと入力|hunter-selection の選択肢、rankings の HunterId、battle の selectHunter と各 combat が連携。共通の固定ステップと固有の先行入力、特殊受付を維持する。|
|当たり・技|Battle、player-contact、個別 AI が部位・距離・硬直・攻撃窓を決める。外見からこれらを書き換える入口を作らない。|
|モデル・アニメーション・効果|MonsterModel と専用パック、Arena、AnimationMixer、Effects、個別の警告表現。既存の品質分岐を維持。releaseRenderTrees と trimHuntCache が戦闘終了後の多くの専用資源を回収する。|
|音源と動画|BattleAudio は既存 WAV/MP3 とロスレスなバイトパックを使う。PremierePlayer は出撃タップ内で再生準備し、共通ロード後に表示。操作タイミング依存。|
|クエスト・ランキング|quests と guild の定義に単体・混成・連戦・エクストラを混在。討伐対象IDとストーリークエストIDは別。rankings、clear-times、guild のキーを保持する。|
|怪物異変調査|main に地形効果と関連コメントはあるが、調査入口・進行モジュール一式は存在しない。別ブランチ codex/investigation-progression に rules と storage がある。|
|スキン・セーブ|2件のJSONを静的 import。quest ID とイベントクリア集合を照合。装備キーは大剣のみ接尾辞なし。HunterModel はロード済み衣装を無制限に保持。|
|配信|Vite が全 public をコピーし、build/battle-assets が圧縮モデルと音源パックを追加。遅延ロードで通信を削減しても配信総容量は減らない。|

1. 現行版を個別ビルドし、同一場面のブラウザ基準値を保存。
2. ID索引と個別の戦闘生成モジュールを導入。
3. 生成、表示、破棄を戦闘タイミングから独立させる。
4. 選択時・連戦時の先読みと同一URLの共有を確認。
5. 衣装切替、音源・動画の失敗と再試行、既存の破棄経路を確認。
6. 横画面UI、外見カタログ、配信先解決を組み込む。
7. 定義検査、追加テンプレート、旧保存形式テストを実行。
8. 仮想カタログと実アセットを別計測し、回帰の実行範囲と残課題を記録。
