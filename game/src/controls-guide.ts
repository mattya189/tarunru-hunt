const base=import.meta.env.BASE_URL+'guide/'

const photo=(file:string,alt:string,caption:string,eager=false)=>`
  <figure class="guide-photo">
    <img src="${base+file}.webp" alt="${alt}" width="744" height="390" ${eager?'':'loading="lazy"'} decoding="async">
    <figcaption>${caption}</figcaption>
  </figure>`

export function controlsGuide() {
  return `
    <article class="guide-article" aria-label="操作ガイド">
      <section id="guide-basic">
        <h2>移動と回避</h2>
        ${photo('greatsword','横向きの戦闘画面。左下にスティック、右下に回避・ガード・斬撃・溜め斬り、右上に一時停止とモンスターの照準','横画面の標準配置',true)}
        <dl>
          <div><dt>移動</dt><dd>左下のスティックを倒す。倒すほど速く進み、指を離すと止まる。</dd></div>
          <div><dt>視点</dt><dd>空いた場所を左右になぞる。ロックオン中は敵を追う。なぞった直後は手動操作が優先される。</dd></div>
          <div><dt>回避</dt><dd>移動方向へ避ける。スティックを倒していなければ後退する。大きな予告範囲からは早めに離れる。</dd></div>
        </dl>
      </section>
      <section id="guide-defense">
        <h2>ガードと回復</h2>
        <dl>
          <div><dt>ガード</dt><dd>攻撃が来る方向を向いて「ガード」を押し続ける。成功するとHPダメージを大きく減らせる。1回につき最大スタミナの40％を消費し、直後だけ回復が少し遅くなる。ガードで使い切ると体勢を崩し、約1.1秒間行動できなくなる。</dd></div>
          <div><dt>回復薬</dt><dd>1戦闘で5回まで。1.5秒かけて飲み終えるとHPが最大40回復する。服用中は移動や回避ができない。被弾で中断されると薬は消費したままになる。</dd></div>
          <div><dt>戦闘情報</dt><dd>上の緑が体力、黄がスタミナ。敵の名前の横は敵の残り体力。予備動作の案内を見てから動き、攻撃が終わったら反撃する。</dd></div>
        </dl>
      </section>
      <section id="guide-sword">
        <h2>大剣ハンター</h2>
        <dl>
          <div><dt>斬撃</dt><dd>敵の近くで押す。振っている間にもう一度押すと次の斬撃につながり、最大3段。隙が短い相手には一発で離れる。</dd></div>
          <div><dt>溜め斬り</dt><dd>押し続けて、離すと斬る。押している間は溜めのゲージが伸びる。大技を避けて敵が止まったときに狙おう。</dd></div>
          <div><dt>踏み込み</dt><dd>移動方向へ距離を詰めながら斬る。方向入力なしでは正面へ出る。ボタンに秒数が出ている間は再使用待ち。</dd></div>
        </dl>
      </section>
      <section id="guide-flare">
        <h2>フレア</h2>
        ${photo('flare','フレアの戦闘画面。右下に魔弾、フレア、残火のボタンがあり、体力バーの下にエネルギー表示がある','フレアでは攻撃ボタンの表示が変わる')}
        <dl>
          <div><dt>魔弾</dt><dd>押して発射。長押しで連射し、命中するとエネルギーが貯まる。</dd></div>
          <div><dt>フレア</dt><dd>技名が表示されたら発動できる。今のエネルギーで使える最強のフレアを出す。</dd></div>
          <div><dt>残火</dt><dd>発動地点に遅れて爆発する火を残し、移動入力の方向に跳ぶ。移動入力なしなら後ろへ跳ぶ。</dd></div>
        </dl>
      </section>
      <section id="guide-reaper">
        <h2>死神</h2>
        <dl>
          <div><dt>大鎌</dt><dd>タップで最大3連撃。3段目が当たると最大HPの3%を吸収。長押しの「魂啜り」は、命中すると最大HPの12%を吸収する。</dd></div>
          <div><dt>影刈り</dt><dd>回避の終わり際か直後に大鎌をタップ。回避した方向へ斬り込む。</dd></div>
          <div><dt>血装</dt><dd>専用ボタンをタップすると最大HPの10%を消費し、4秒間、連撃と影刈りの威力が25%上がる。</dd></div>
          <div><dt>死線断ち</dt><dd>攻撃を当てて魂を貯め、ゲージが光ったら専用ボタンを長押し。低HPで発動すると強く、命中すると最大HPの8%を吸収する。</dd></div>
          <div><dt>断命の刻印</dt><dd>専用ボタン（PCはR）で最大HPの7%を払い、鎌が当たった相手に5秒間の刻印を付ける。さらに同じ相手を斬ると最大4段階まで強化。もう一度押し、回収斬りを当てると段階に応じた追加ダメージと最大HPの2〜8%を吸収する。再使用は初回入力から9秒後。</dd></div>
          <div><dt>瀕死時の火力</dt><dd>HP60%を下回ると火力が上がり、25%以下で最大30%増。PCではJが大鎌、Kが血装と死線断ち。</dd></div>
        </dl>
      </section>
      <section id="guide-prankster">
        <h2>スケベなガキ</h2>
        <p>集会クエストのマッチランク1をすべてクリアすると解放。足が速く、ガードしていないときの被ダメージが大きい。</p>
        <dl>
          <div><dt>パチンコ</dt><dd>タップで連射。近距離の3発目は強い。貼った爆竹を撃つと起爆する。</dd></div>
          <div><dt>デカ玉撃ち</dt><dd>長押しして離す。最大まで溜めて爆竹に撃ち込むと大爆発する。</dd></div>
          <div><dt>爆竹貼り</dt><dd>移動方向へ飛び込んで1個貼る。背後から貼るか、攻撃を間一髪でかわしてから貼ると爆発が強くなる。</dd></div>
        </dl>
      </section>
      <section id="guide-mimic">
        <h2>ミミック</h2>
        <p>マッチランク2のキークエストをすべてクリアすると解放。</p>
        <dl>
          <div><dt>噛みつき</dt><dd>タップで最大3連撃。大噛みつきは長押しして離す。</dd></div>
          <div><dt>ジャストガード</dt><dd>ガードを押してから1秒以内に攻撃を防ぐと、1ポイントと2ポイントが各40%、3ポイントが20%の確率で貯まる。上限30。</dd></div>
          <div><dt>メガネ様</dt><dd>技ボタン（PCはE）で1ポイントを使って1体召喚。照準の敵を追尾して、当たると爆発する。緑は吸収回復、青は高火力、紫は毒。緑→青→紫の順に出て、5体召喚すると8秒間のクールタイムに入る。</dd></div>
        </dl>
      </section>
      <section id="guide-target">
        <h2>モンスターの照準</h2>
        ${photo('targeting','同時討伐の戦闘画面。画面右にコウパートイパーとテラキュラーレイヴンの照準ボタンが並ぶ','同時討伐ではモンスターごとに照準ボタンが出る')}
        <ol>
          <li>右上のモンスターアイコンを押すと、その相手に照準が合う。</li>
          <li>別のアイコンを押すと、そちらに切り替わる。選択中のボタンは金色。もう一度押すと解除できる。</li>
          <li>同時討伐で照準中の相手を倒すと、照準は残った相手へ移る。討伐済みのボタンは灰色になる。</li>
        </ol>
      </section>
      <section id="guide-layout">
        <h2>操作配置</h2>
        ${photo('layout','操作ボタンの位置や大きさを調整する様子','「操作配置」から「ボタン配置」か「スティック調整」を選ぶ')}
        <p>「ボタン配置」ではボタンをドラッグして移動し、大きさを調整できる。「照準」を動かすと、複数の敵がいるときも照準ボタンがまとまって移動する。「スティック調整」では移動感度やスティックの位置を変更できる。変更したら「保存」を押す。</p>
      </section>
      <section id="guide-keyboard">
        <h2>PCの操作</h2>
        <table aria-label="PCの操作"><tbody>
          <tr><th scope="row">移動／視点</th><td>WASD・矢印キー／マウスで横にドラッグ</td></tr>
          <tr><th scope="row">攻撃／溜め・フレア</th><td>J／K</td></tr>
          <tr><th scope="row">踏み込み・残火</th><td>E</td></tr>
          <tr><th scope="row">回避／ガード</th><td>Space／L長押し</td></tr>
          <tr><th scope="row">回復薬</th><td>H</td></tr>
          <tr><th scope="row">照準／一時停止</th><td>Qまたはアイコン／Esc・P</td></tr>
        </tbody></table>
        <p><a href="${import.meta.env.BASE_URL}licenses/ancient-temple.txt" target="_blank" rel="noopener">素材クレジット</a></p>
      </section>
    </article>
    <footer class="guide-footer"><button type="button" class="secondary" data-cmd="back">戻る</button></footer>`
}
