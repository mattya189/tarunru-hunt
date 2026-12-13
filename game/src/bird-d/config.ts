import type { MonsterData } from '../config'

function move(label:string, damage:number[], wind:number, active:number, rest:number, cd=0) {
  return {label,damage,wind,active,rest,cd}
}
export const moves={
  claw:move('黒爪',[33],.30,.18,2),
  sweep:move('双翼薙ぎ',[38],.45,.32,2.5),
  triple:move('魔鳥連爪',[22,22,38],.35,.60,3.2),
  fan:move('黒羽散弾',[38],.40,.60,2.5),
  rush:move('瞬翼襲撃',[46],.35,.15,3,6),
  dive:move('狩猟急降下',[50],.65,.30,3.5),
  absorb:move('魔力捕食',[],0,1.4,2.5,10),
  reflect:move('反逆の翼',[48],.30,1.2,3.2,12),
  hunt:move('詠唱狩り',[46],.35,.15,3,9),
  purge:move('黒翼浄化',[38],.50,.28,3,12),
  mark:move('遠獄標識',[46],.85,.20,3),
  ring:move('天空封鎖',[50],.75,.60,4,16),
  bind:move('黒羽拘束',[30],.35,.50,2.8),
  echo:move('幻影追撃',[38,24],.45,.45,3.5),
  ruin:move('天喰崩壊',[24,24,24,65],1.2,2.45,5),
}
export type Move=keyof typeof moves
const part=(name:string,bone:string,radius:number,y=0,z=0,multiplier=1):MonsterData['parts'][number]=>({
  name,bone,radius,offset:[0,y,z],multiplier,stagger:1,
})
export const bird:MonsterData={
  id:'bird-d',name:'鳥D',model:'models/bird-d/model.glb',fieldId:'FIELD_004',
  hp:5900,speed:9.6,power:1,scale:1,yawOffset:0,footOffset:0,flightFloorContact:0,radius:1.05,
  parts:[part('胸面','Thorax',.86,.06,.27),part('頭','Head',.61,.05,.25,1.1),part('胴','Pelvis',.81),
    ...['R','L'].flatMap(side=>[part('肩','UpperArm'+side,.55),part('腕','Forearm'+side,.48),
      part('鉤爪','Hand'+side,.56,-.11,.2),part('腿','Thigh'+side,.58,-.32),part('脚','Shin'+side,.51,-.25),
      part('足','Foot'+side,.59,-.10,.18),part('翼','WingFold'+side,.64),part('翼端','WingTips'+side,.67)])],
  motions:{idle:{clip:'Idle'},special:{clip:'MantleSpread'}},
  ai:{wake:60,turnSpeed:6,stagger:Infinity,topple:Infinity,enabledAttacks:[]},
  rage:{hpRatio:.3,speed:1,tempo:1,chainDelay:0},
}
export const birdQuest={
  monster:bird,name:'矢文を喰らう影',difficulty:3 as const,icon:'bird-d',species:'遠獄魔鳥',englishName:'Corvid D',
  targets:['鳥D 1体'],briefing:'平安廃墟で矢文を運ぶ使者が足止めされた。矢を射た者へ飛びかかる鳥Dを討伐せよ。',
  attacks:Object.values(moves).map(m=>m.label).join('、'),
  advice:['魔力捕食は射撃を9割軽減。反逆の翼が光ったら反射弾を横に避ける。','逃亡捕捉は移動先を狙う。天空封鎖と必殺の着地は本体から4m以内が安全。','遠獄ゲージ満タンか残り体力30%で15秒覚醒。懐でゲージを減らし、攻撃後を狙おう。'],
}
