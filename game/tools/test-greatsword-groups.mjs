import {loadEncounter,makeInput} from '/tools/sword-lab.mjs'
import {EarthTarunruDuoBattle} from '/src/earth-tarunru-duo.ts'
export async function verifyGroup() {
  const a=await loadEncounter('tarunru'), c=await loadEncounter('tarunru')
  const group=new EarthTarunruDuoBattle([a,c],a.hunter,a.arena,a.fx,a.weapon)
  const input=makeInput()
  group.p.set(0,0,0);group.playerYaw=0
  a.m.set(-.9,0,1.45);c.m.set(.9,0,1.45)
  for(const boss of [a,c]){boss.monster.root.position.copy(boss.m);boss.monster.animate('idle',0)}
  group.selectLockTarget(a.monster)
  group.sword.window('normal',group.elapsed,0,0)
  input.pressed.add('skill'); group.trySwordInput(input,group.skillDirection,0,0)
  if(group.sword.pose!=='wheel')throw Error('wheel did not start')
  group.pt=.36;group.bladeA.set(0,1,0);group.bladeB.set(0,1.5,2)
  const initial=[a.bossHp,c.bossHp]
  group.strikeWithAdvancingSlash();const first=[a.bossHp,c.bossHp]
  group.selectLockTarget(c.monster);group.strikeWithAdvancingSlash()
  const second=[a.bossHp,c.bossHp]
  if(first.some((n,i)=>n>=initial[i] || n!==second[i]) || group.selectedLockTarget!==c.monster) throw Error(JSON.stringify({initial,first,second}))
  return {initial,first,second,retarget:true}
}
