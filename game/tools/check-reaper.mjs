// Browser regression checks; run against a fresh local ?test battle with Reaper selected.
export async function checkReaper(b,input) {
  const {branches,reapCombo,shadowReap,deathline,markReap,markSlash,bloodCost}=await import('/src/reaper/combat.ts')
  const r=b.reaper, hp=b.weapon.hp, enemy=b.monster
  const passed=[]
  function assert(ok,name) { if(!ok)throw Error(name);passed.push(name) }
  const swing=(strike=reapCombo[0])=>{
    b.reset()
    b.selectLockTarget(enemy)
    b.beginReaperStrike(reapCombo.indexOf(strike)>=0?reapCombo.indexOf(strike):0,strike)
    r.confirmed.add(enemy)
    b.pt=strike.windup+strike.active+strike.recovery-.1
  }
  const available=id=>b.reaperIntent(id)?.branch
  const press=(code,type)=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}))
  const tap=code=>{press(code,'keydown');press(code,'keyup')}
  try {
    swing()
    assert(available('blood')==='bloodArc' && available('mark')==='pursuit','通常命中から血装・刻印へ派生')
    r.confirmed.clear()
    assert(!available('blood')&&!available('mark'),'空振りから派生しない')
    swing()
    tap('KeyK')
    assert(input.has('blood')&&!input.has('deathline'),'K短押しと長押しを分離')
    b.setPlayer('free');r.endsAt=b.elapsed-.47
    assert(available('blood')==='bloodArc','硬直明け0.47秒でも派生できる')
    r.endsAt=b.elapsed-.62
    assert(!available('blood') && b.useReaperSkill(input) && r.strike===branches.bloodArc,'入力時に成立した派生を保持')
    assert(Math.abs(b.hp-hp*(1-bloodCost))<1e-8 && r.bloodUntil===b.elapsed+4 && !b.useReaperSkill(input),'血装の自傷・強化を一度だけ適用')
    swing()
    r.soul=100
    press('KeyK','keydown');input.holds.set('charge',performance.now()-351);input.updateGestures();press('KeyK','keyup')
    b.useReaperSkill(input)
    assert(r.strike===deathline && !input.has('blood') && r.soul===0,'K長押しで従来の死線断ち')
    swing()
    press('KeyJ','keydown');input.holds.set('attack',performance.now()-301);input.updateGestures();press('KeyJ','keyup')
    assert(input.take('siphon')&&!input.has('attack'),'J長押しは魂啜りだけ')
    for(const [prev,move] of [[reapCombo[0],branches.pursuit],[shadowReap,branches.pin]]) {
      swing(prev);tap('KeyR');b.useReaperSkill(input)
      assert(r.strike===move && !r.mark && r.markReadyAt===9 && Math.abs(hp-b.hp-hp*.07)<1e-7,move.label+'の空振り・HP・共有CT')
      r.onMarkHit(enemy,0)
      assert(r.mark?.stacks===1&&r.mark.expires===5,move.label+'が命中すると刻印1段階')
      const soul=r.soul
      r.onDamage();r.onDamage()
      assert(r.soul===soul+move.meter,move.label+'の魂は1動作1回')
    }
    for(let n=0;n<=4;n++) {
      swing(reapCombo[2]);r.mark={target:enemy,stacks:n,expires:5};r.soul=100
      assert(available('mark')==='burial'&&available('skill')==='underworld','3段目からR/Eを選択 '+n)
      tap('KeyR');b.useReaperSkill(input)
      const restored=r.onMarkHit(enemy,0)
      assert(r.strike===branches.burial&&Math.abs(restored-(.02+.02*n))<1e-7&&!r.mark&&!r.onMarkHit(enemy,0)&&b.hp===hp,'魂葬の消費・回復は1回 '+n)
    }
    swing(reapCombo[2]);r.soul=100;tap('KeyE');r.soul=99
    assert(!b.useReaperSkill(input)&&r.soul===99,'実行時の魂不足を再確認')
    swing();r.mark={target:enemy,stacks:2,expires:5};tap('KeyR');b.useReaperSkill(input)
    assert(r.strike===markReap&&b.hp===hp,'通常1段目では既存刻印の回収を優先')
    swing();r.confirmed.clear();tap('KeyR');b.useReaperSkill(input)
    assert(r.strike===markSlash&&!r.mark,'派生できないRは通常刻印を使用')
    for(const state of ['hit','down','guardBreak','drink']) {
      swing();tap('KeyK');b.setPlayer(state)
      assert(!r.confirmed.size&&!input.has('blood')&&!available('blood'),'受付解除 '+state)
    }
    swing(reapCombo[2]);r.mark={target:enemy,stacks:4,expires:5};r.soul=100
    tap('KeyE');b.useReaperSkill(input)
    assert(r.strike===branches.underworld && r.soul===0 && r.onDamage()===.10 && r.onDamage()===0,'冥界断ちの消費と複数命中時の回復上限')
    b.outcome='victory';b.update(1/60,input,0)
    assert(!r.confirmed.size&&!r.mark&&r.soul===0&&r.bloodUntil===0,'クエスト終了時に状態を消去')
    return passed
  } finally {b.reset();input.clear()}
}
