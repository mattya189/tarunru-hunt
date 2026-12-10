# 怪物異変調査の進行と保存

## 接続

クエスト生成側で対象個体と条件を確定し、受注できるかどうかは現在のプロフィールと `unlockedAt(level)` で判定する。対象は必須討伐個体を1体1要素で渡す。同種が2体なら同じIDを2件含める。戦闘側には `difficultyLevel(quest.level)` の値（1〜1000）を渡す。表示・記録用の調査レベルには元の値を使う。

```ts
import { difficultyLevel, evaluateReward, requiredXp, unlockedAt } from './rules'
import { getInvestigationProfile, settleInvestigation } from './storage'
import type { InvestigationQuest } from './rules'

const profile = await getInvestigationProfile()
const quest: InvestigationQuest = {
  level: profile.level,
  targets: [{ monsterId: 'mascute', stars: 2 }],
  commonDanger: 0, commonCost: 0, monsterAnomaly: 0, fieldAnomaly: 0,
  timePressure: 0, timeLimitMs: 100_000,
}
const enemyLevel = difficultyLevel(quest.level)
const nextLevelCost = requiredXp(profile.level)
const features = unlockedAt(profile.level)
const preview = evaluateReward(quest, profile.level, 'clear', 80_000)

// 出発時に1回だけ生成し、呼び出し元の挑戦記録に保持する。
const runId = crypto.randomUUID()
// 挑戦終了時。保存失敗・通知再送では同じ入力を再利用し、別の挑戦には新しいIDを発行する。
const receipt = await settleInvestigation({
  runId, quest, hunterId: 'greatsword', outcome: 'clear', elapsedMs: 80_000,
})
```

経過時間・制限時間はミリ秒の整数。精算時点のプロフィールを読み直してレベル差補正を決める。成否・評価・獲得XP・前後のLv・繰り越しXP・今回の解放IDが受領記録に入る。同一IDへの再通知は保存済みの同じ記録を返す。死亡・時間切れ時は `defeatedOnFailure` に、その時点で倒していた必須対象のIDを個体数分だけ指定できる。失敗回数と実際の討伐数のみを更新する。

## 計算と調整

係数・評価表・解放表は `rules.ts` に集約。実効レベル D = min(L, 1000)、基礎XP = 99 + D。次のLvに必要なXPは基礎XP × 下表の回数を四捨五入した値。表の端点間を線形補間する。

| Lv | 1 | 50 | 100 | 300 | 500 | 700以上 |
|---|---:|---:|---:|---:|---:|---:|
| 標準勝利数 | 1 | 2 | 2 | 3 | 3 | 4 |

標準条件は同じ実効レベル、★2単体、各異変0、標準制限時間、A評価。獲得XPはクエストの基礎XPに以下の全倍率を掛け、最後に一度だけ四捨五入する。

| 項目 | 倍率 |
|---|---|
| 各対象の★1 / 2 / 3 / 4 | 0.85 / 1 / 1.15 / 1.35。対象個体間の算術平均 |
| 対象数 n | 1 + 0.70 × (n − 1) |
| 共通異変の危険度 / コスト | (1 + 0.03 × 危険度) × (1 + 0.02 × コスト) |
| モンスター専用 / フィールド異変 | (1 + 0.08 × 専用異変点) × (1 + 0.06 × フィールド異変点) |
| 制限時間の厳しさ 0 / 1 / 2 | 1 / 1.10 / 1.25 |
| 残り割合 50%以上 / 35%以上 / 15%以上 / 5%以上 / 0%超 | SS 1.25 / S 1.12 / A 1 / B 0.95 / C 0.90 |
| 下位依頼補正 | 2 の (−差 / 20) 乗。差 = max(0, 自分の実効Lv − 依頼の実効Lv) |

危険度・コスト・専用異変点・フィールド異変点は各々クエスト全体で0〜10の整数。生成側がこの範囲に換算して渡す。制限時間と同時または超過後のクリア通知は時間切れ。死亡・時間切れは0 XP。端数の切り捨てではなく四捨五入を使うため、大幅な格下は成功でも0 XPになり得る。実時間あたりの効率は将来の実戦校正で確認する。

## セーブ仕様と検証

専用IndexedDB `megane-hunt-investigation-progression` の `profile` と `runs` を同一トランザクションで更新する。記録済みIDは期限切れにしない。保存失敗時は呼び出し元のPromiseが失敗し、同じIDで再試行できる。現在Lv・現在XPは累計XPから導出し、任意桁の十進文字列で保存する。累計クリア・失敗数、最高クリアLv、モンスター別討伐数、操作キャラ別クリア数、解放IDも保持する。解放条件の変更は次の読み込みで反映される。

既存の通常セーブしかない場合はLv.1で開始する。専用プロフィールの旧形式（版なし／v0）は累計XP、またはLvと余剰XPから復元できる。欠損した旧統計は0から開始する。未知の版、負数、不正な桁、v1のLvと累計XPの不整合は読み書きを中断し、元データを保持する。将来、必要XPの曲線を変更する際は新しいプロフィール版と移行処理を追加する。

`game/` で `node tools/test-investigation-progression.mjs` と `node tools/test-investigation-save-browser.mjs` を実行する。後者は既存のブラウザ試験と同じくPlaywrightとChromiumを使用し、必要なら `HUNT_PLAYWRIGHT` と `HUNT_CHROMIUM` で場所を指定できる。
