const base=import.meta.env.BASE_URL+'guide/'

const photo=(file:string,alt:string,caption:string,eager=false)=>`
  <figure class="guide-photo">
    <img src="${base+file}.webp" alt="${alt}" width="480" height="916" ${eager?'':'loading="lazy"'} decoding="async">
    <figcaption>${caption}</figcaption>
  </figure>`

export function controlsGuide() {
  return `
    <header class="guide-header">
      <h2>操作ガイド</h2>
      <button type="button" class="secondary" data-cmd="back">戻る</button>
      <nav aria-label="操作ガイドの目次">
        <a href="#guide-basic">基本</a><a href="#guide-sword">大剣</a>
        <a href="#guide-flare">フレア</a><a href="#guide-target">照準</a>
        <a href="#guide-layout">配置・PC</a>
      </nav>
    </header>
    <article class="guide-article">
      <section id="guide-basic">
        <h3>移動と回避</h3>
        ${photo('greatsword','縦画面の戦闘。左下にスティック、右下に回避・ガード・斬撃・溜め斬り、右上に一時停止とモンスターの照準','スマホ縦画面の標準配置',true)}
        <dl>
          <div><dt>移動</dt><dd>左下のスティックを行きたい方向にドラッグする。倒し具合で移動速度が変わり、指を離すと止まる。</dd></div>
          <div><dt>視点</dt><dd>ボタンのない場所を左右になぞる。敵をロックオンすると視点が敵を追う。手動で視点を動かした直後は、しばらく手動操作が優先される。</dd></div>
          <div><dt>回避</dt><dd>スティックを倒したまま「回避」を押すと、その方向へ避ける。移動入力なしなら後ろへ下がる。大きな予告範囲からは早めに外へ出よう。</dd></div>
          <div><dt>ガード</dt><dd>攻撃が来る方向を向いて「ガード」を押し続ける。受けるとスタミナを消費する。連撃の直後は、次の回避に使う分を残そう。</dd></div>
          <div><dt>回復薬</dt><dd>1戦闘で5回まで。1.5秒かけて飲み終えるとHPが最大40回復する。服用中は移動や回避ができない。被弾で中断されると薬は消費したままになる。</dd></div>
          <div><dt>戦闘情報</dt><dd>上の緑が体力、黄がスタミナ。敵の名前の横は敵の残り体力。予備動作の案内を見てから動き、攻撃が終わったら反撃する。</dd></div>
        </dl>
      </section>
      <section id="guide-sword">
        <h3>大剣ハンター</h3>
        <dl>
          <div><dt>斬撃</dt><dd>敵の近くで押す。振っている間にもう一度押すと次の斬撃につながり、最大3段。隙が短い相手には一発で離れる。</dd></div>
          <div><dt>溜め斬り</dt><dd>押し続けて、離すと斬る。押している間は溜めのゲージが伸びる。大技を避けて敵が止まったときに狙おう。</dd></div>
          <div><dt>踏み込み</dt><dd>移動方向へ距離を詰めながら斬る。方向入力なしでは正面へ出る。ボタンに秒数が出ている間は再使用待ち。</dd></div>
        </dl>
      </section>
      <section id="guide-flare">
        <h3>フレア</h3>
        ${photo('flare','フレアの戦闘画面。右下に魔弾、フレア、残火のボタンがあり、体力バーの下にエネルギー表示がある','フレアでは攻撃ボタンの表示が変わる')}
        <dl>
          <div><dt>魔弾</dt><dd>ボタンを押して発射。押し続けると撃てるタイミングで連射する。照準を合わせて撃ち、命中でエネルギーを貯めよう。</dd></div>
          <div><dt>フレア</dt><dd>ボタンに「フレアⅠ」などの技名が出たら発動可能。押すと、今のエネルギーで使える一番強いフレアを出す。</dd></div>
          <div><dt>残火</dt><dd>発動地点に遅れて爆発する火を残し、移動入力の方向に跳ぶ。移動入力なしなら後ろへ跳ぶ。</dd></div>
        </dl>
      </section>
      <section id="guide-target">
        <h3>モンスターの照準</h3>
        ${photo('targeting','同時討伐の戦闘画面。画面右にコウパートイパーとテラキュラーレイヴンの照準ボタンが並ぶ','同時討伐ではモンスターごとに照準ボタンが出る')}
        <ol>
          <li>右上のモンスターアイコンを押すと、その相手に照準が合う。</li>
          <li>別のアイコンを押すと、そちらに切り替わる。選択中のボタンは金色。もう一度押すと解除できる。</li>
          <li>同時討伐で照準中の相手を倒すと、照準は残った相手へ移る。討伐済みのボタンは灰色になる。</li>
        </ol>
      </section>
      <section id="guide-layout">
        <h3>操作配置とPCのキー</h3>
        ${photo('layout','タイトルから操作配置を開いた画面。操作の選択、大きさのスライダー、保存ボタンが表示されている','タイトルの「操作配置」で位置と大きさを調整できる')}
        <p>操作ボタンやスティックを指が届く場所へドラッグし、大きさを変えたら「保存」。縦画面と横画面は個別に保存される。「照準」を動かすと、複数の敵がいるときも照準ボタンのまとまりが移動する。</p>
        <table><caption>PCの操作</caption><tbody>
          <tr><th scope="row">移動／視点</th><td>WASD・矢印キー／マウスで横にドラッグ</td></tr>
          <tr><th scope="row">攻撃／溜め・フレア</th><td>J／K</td></tr>
          <tr><th scope="row">踏み込み・残火</th><td>E</td></tr>
          <tr><th scope="row">回避／ガード</th><td>Space／L長押し</td></tr>
          <tr><th scope="row">回復薬</th><td>H</td></tr>
          <tr><th scope="row">照準／一時停止</th><td>Qまたはアイコン／Esc・P</td></tr>
        </tbody></table>
        <p><a href="${import.meta.env.BASE_URL}licenses/ancient-temple.txt" target="_blank" rel="noopener">素材クレジット</a></p>
      </section>
    </article>`
}
