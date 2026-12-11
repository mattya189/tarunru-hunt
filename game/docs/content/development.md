# メガネハントのコンテンツ追加手順

作業の起点は `game/`。公開サイトのルートはビルド先と別に管理している。開発ブランチで `npm ci`、`npm run dev` で起動できる。選択画面の「キャラクター検索」「スキン一覧」から追加内容を確認する。

## 動く最小例

[テンプレート](../templates/)に石浜の試験個体、試験剣士、クエスト、フィールド、青い武器のスキンを用意した。これらは開発資料にだけ含まれる。次の対応でファイルを置くと、同じ組み合わせで通常の選択・装備・出撃を試せる。

|元ディレクトリ|コピー先|役割|
|---|---|---|
|monster/|src/encounters/sample-shore-form/|ids.json が戦闘ID、card.json が一覧情報、data.ts が既存個体から継承した数値・技・部位、factory.ts が戦闘オブジェクトを生成する|
|abilities/|src/content/abilities/sample/|moves.ts が試験波の発生・判定・硬直・クールタイムを定義する|
|quest/|src/content/quests/sample-hunt/|一覧の登録・討伐対象と、選択時に読むクエスト定義を結ぶ|
|hunter/|src/hunters/sample-swordsman/|profile.ts は名前・操作説明・難易度・画像。actor.ts の prepare が選択した操作キャラを戦闘に接続する|
|skin/|content/skins/|shore-blue.json が対応ハンターと表示部分の色だけを指定する|
|field/|src/content/fields/FIELD_1001/|field.ts が出現位置、広さ、照明と景観を指定する。試験クエストの初期フィールドは既存の FIELD_001|

ID を変えたら参照側の ID とディレクトリ名をそろえる。追加・調整後に以下を実行する。

```sh
node tools/export-catalog.mjs --write
npm run build
```

`prebuild` が既存索引の再現性、ID、ゲーム上の参照、負のダメージ・クールタイム、スキンの定義を検査する。ブラウザ検証は Playwright と Chromium を使う。任意のインストール先は `HUNT_PLAYWRIGHT` と `HUNT_CHROMIUM` で指定できる。

```sh
npm run verify:expansion -- /path/to/baseline/game

# 個別に確認する場合
node tools/check-asset-origin.mjs
node tools/check-field-ability-scale.mjs
HUNT_SKIN_BATTLE=1 node tools/check-light-skin.mjs
node tools/check-story-relays.mjs
node tools/check-cosmetic-combat.mjs
node tools/check-content-templates.mjs
node tools/check-save-and-skins.mjs
node tools/check-investigation-sequential.mjs
node tools/check-investigation-specific-browser.mjs
node tools/check-all-quality-retry.mjs
node tools/check-ranking-fullscreen.mjs
node tools/check-combat-parity.mjs /path/to/baseline/game
```

## 個体・戦闘・クエスト

一覧には `Card` の名前、別名、難易度、系統、個体種別、アイコン、フィールド・クエスト・異変・アセットの ID を置く。新規モンスターは `ids.json` に、生成する戦闘定義が扱えるIDを並べる。派生個体は親のステータス、技、リグと部位表を共有できる。差がある配列・オブジェクトはコピーして上書きする。ロード後に共通定義を変更すると、別クエストにも影響する。

通常技・AI・形態変化・召喚を個体のディレクトリに置き、factory から読み込む。専用の Battle 派生クラスは既存の接触・ガード・回避・固定ステップを使える。追加エフェクトは専用 scene に所属させる。生成経路は既存の ganmel、複数体の生成は emperor-mr4-shore-trio が参考になる。onEncounterFrame、onEncounterQuality、onEncounterRelease で演出の更新・品質切替・終了処理を接続する。

操作キャラの prepare はリグの準備後に設定関数を返す。設定関数は連戦の次戦でも呼ばれる。追加技は moves.json で「パックID/技ID」を列挙する。同じパックを複数の操作キャラ・モンスターから参照できる。選択されたキャラの prepare または factory が受け取る moves から必要な技を取得する。AbilityTimeline は発生、命中イベント、終了、キャンセル、クールタイムを既存の戦闘時計で進める。新しい操作方式は installHunterBehavior の weapon、step、reset、dispose で実装する。step が true を返すフレームは固有処理がプレイヤーの更新を担当し、敵AIとフィールドは通常どおり進む。既存の入力バッファ・技ボタンを使う。profile には任意で thumbnail、aliases、assets、family、解放ヒントを返す unlock 関数を定義できる。共通の世界ランキングで扱う競技IDは既存の許可リスト・サーバー側の定義と対応する。

追加クエストの route は extension。キャラクター検索の「対応クエスト」から選んで出撃できる。既存のストーリーの昇格や緊急・エクストラ抽選に加える場合は、そのストーリーの解放条件と報酬経路も設定する。新規フィールドは FIELD_数字 で追加する。調査の旧シードを再現するフィールド順を変えず、新規フィールドの適性と歩行範囲は実際の地形で確認する。

## 異変

src/investigation/extensions/各リビジョン/ に definition.json、effect.ts を置く。定義は Anomaly に release と name、必要に応じ description・symbol を加える。effect.ts は attach(battle, applied) を export し、step と dispose を持つオブジェクトを返す。強度、対象スロット、解放レベル、禁止組み合わせ、コストは抽選とランタイムで一致させる。新リリースで旧リビジョンを残すと、保存済みの依頼は元の版で再開できる。定義のみの専用異変には対応する戦闘処理を登録するまで抽選資格がない。

## スキン

新規スキンだけを加える場合は content/skins/ に JSON 一つと必要な差分素材を追加する。owner は hunter/キャラID。monster/個体ID のカタログ生成も可能で、モンスター装備画面・装備イベントは将来の接続先になる。スキンの id は所有者をまたいで一意とし、一度配った ID は保持する。

|appearance.layers の slot|入力・適用先|
|---|---|
|palette / material|color を #RRGGBB で指定。選択した部位の標準マテリアルをインスタンスごとに複製して適用する|
|texture|path の画像を選択した部位のカラー用テクスチャに使用する|
|model / outfit / weapon|GLB の表示モデルを取り付ける。target に torso、head、weapon または標準モデル上の名前を指定できる|
|motion|GLB の clip と event を指定する。装備した表示リグ、または標準リグの表示用コピーを既存の戦闘時計で再生する|
|effect / intro / victory|GLB を該当イベント中に描画する。専用モーション・音と組み合わせられる|
|voice / sound|元品質の音源の path と再生イベントを設定する。ボリュームは効果音設定に従い、標準キャラのボイス経路は独立している|

layers の順番はモデル、表面の差分、アニメーションの順が基本。未指定部位はキャラクターの標準外見を使う。攻撃発生、無敵、当たり判定といった数値はスキンの入力に含まれない。イベント名は実際の戦闘状態（swing、charge、dodge など）、intro、victory。別リグのクリップはボーン名と階層の対応を確認する。追加演出は実際のカメラと敵の大技予兆を同時表示して確認する。

キャラ独自の表示リグは src/hunters/キャラID/preview.ts の preparePreview に置く。表示後の解放処理を返せる。装備とプレビューで同じ色テクスチャを使用すると、最後の利用者が外した時に解放する。

一覧は所有者ごとに128件ずつ配信し、検索時は4096件単位の索引を Worker が読み込む。画面には4枚と選択中の3Dプレビューだけを置く。スキンの版は一覧と外見定義の内容から算出する。モデルのパスを据え置いてバイナリを更新した場合は、アセット配信の版も更新する。

unlock.type が default のスキンは初期利用可。既存のクリア条件には questId を使い、他の報酬は確定した時点で grantSkin(owner,id) を呼ぶ。通常、緊急、エクストラ、イベント、調査、実績、特殊条件、交換、ガチャ、期間限定の報酬元は共通の付与APIを使える。今回、抽選や販売を追加した箇所はない。所持・お気に入り・初回入手日時は IndexedDB で管理する。旧セーブで日時の記録がないものは不明のまま表示する。既存装備は従来の localStorage キーを読む。

## 配信と再計測

公開素材に対する参照には assetUrl(論理パス) を使う。VITE_ASSET_BASE_URL 未指定時は従来の相対URLを使う。将来分離するときは、同じディレクトリ構造（モデルの外部 .bin、音声パック、動画と生成済み skin-data を含む）を版付きパスで配信し、CORS・動画の Range に対応する。新しい版を揃えてからゲーム側の URL を切り替える。進行中のセッションや旧HTML用に旧版も一定期間保持する。

tools/scale-build.mjs の引数は、一時出力先、スキン数、モンスター数、ハンター数。tools/scale-browser.py は生成物の実画面を Chromium で計測する。フィクスチャは本番の src / public に書き込まない。

```sh
out=$(mktemp -d /tmp/megane-scale-XXXXXX)
node tools/scale-build.mjs "$out" 100000 0 0
python tools/scale-browser.py "$out" 100000 0
```

指定の12段階を一括で再計測する場合は、Python の Playwright も導入して `python tools/scale-matrix.py /tmp/megane-results` を実行する。全件所持時の保存量は `node tools/check-skin-save-scale.mjs` で別途測定できる。
