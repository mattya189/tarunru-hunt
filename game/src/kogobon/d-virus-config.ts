import { standardVirus, type Range } from '../d-virus/config'
import { attacks, kogobon, type KogobonAttack } from './config'

export const strain={...standardVirus,hpScale:2.7,speed:1.25,breath:1.5,jumpRange:12}
export const infectedKogobon={
  ...kogobon,id:'kogobon-d-infected',name:'D感染体 コウゴボン',fieldId:'FIELD_006',
  hp:Math.round(3000*strain.hpScale),soloImpactTuned:true,virus:strain,
} as const

interface Move {
  label:string; base:KogobonAttack; damage:number[]; exposure:number[]; cd:number
  radius:number; half:number; wind:number; rest:Range; repeat?:Range; hint:string
}
const scream={base:'scream',radius:6.5,half:Math.PI/3,wind:attacks.scream.windup,rest:[.65,1.05]} as const
const slam={base:'slam',radius:3.5,half:Math.PI,wind:2,rest:[.8,1.3]} as const
const jump={base:'jump',radius:3.2,half:Math.PI,wind:2,rest:[.9,1.5]} as const
export const moves={
  scream:{...scream,label:'D咆哮',damage:[27],exposure:[10],cd:0,hint:'前方120°の外へ'},
  slam:{...slam,label:'D叩きつけ',damage:[40],exposure:[14],cd:0,hint:'円の外へ'},
  jump:{...jump,label:'D跳び込み',damage:[48],exposure:[18],cd:0,hint:'着地点から離れる'},
  echo:{...scream,label:'二重咆哮',damage:[20,28],exposure:[6,10],repeat:[.4,.9],cd:8,hint:'二声目まで防御'},
  double:{...slam,label:'連続叩きつけ',damage:[24,24],exposure:[8,8],repeat:[.45,.85],cd:7,hint:'二撃目に注意'},
  bound:{...jump,label:'連続跳び込み',damage:[32,32],exposure:[12,12],repeat:[.6,.6],cd:10,hint:'着地後に再跳躍'},
  swell:{...slam,base:'scream',label:'異常膨張',radius:5.5,wind:1.4,damage:[44],exposure:[16],cd:12,hint:'半径5.5mの外へ'},
  wave:{...scream,label:'D感染波',radius:8,half:Math.PI/4,wind:1.2,damage:[38],exposure:[22],cd:10,hint:'左右へ逃げる'},
} satisfies Record<string,Move>
export type MoveId=keyof typeof moves
export const moveList=Object.keys(moves) as MoveId[]
export function move(id:MoveId):Move{return moves[id]}
export const infectedQuest={
  monster:infectedKogobon,name:'感染する絶望',difficulty:4,targets:['★4　'+infectedKogobon.name],icon:'kogobon',
  clearCondition:'D感染体 コウゴボン1体の討伐',
  attacks:[...moveList.map(id=>move(id).label),strain.ultimate.label].join('、'),
  advice:[
    '被弾で感染。ガードなら蓄積半減、ジャストガードならゼロ。感染1%ごとに最大HPが0.4%低下し、130から最低78になる。回復薬では感染は治らない。',
    '感染25／50／75／100%でスタミナ回復が10／20／30／40%低下。薬は40／36／32／28回復。75／100%では移動が4／8%、与ダメージが5／10%低下。',
    '紫に光ったら大技を準備。開始8〜10秒後、その後12〜15秒ごとに6秒間、全身がD核への攻撃対象になる。照準変更は不要。',
    '潜在HPは650。通常は与ダメージの4%、D核出現中は125%を削る。同時に本体へのダメージも115%になる。',
    '潜在HPを削り切ると14秒間抑制。最初の2秒は息切れ。感染度が毎秒4%下がる。戻った最大HPまで薬で回復しておこう。再活性化で潜在HPだけが全快する。',
    '活性が45秒続くと全域に大崩壊。最後の3.5秒は必ずD核が出る。削り切れない時はガード。回避と見切りは無効。発動後は3秒間の隙がある。',
    '脈動の速さで緩急を見極めよう。3回行動後は1.5秒、抑制中は5秒の息切れ。連続跳び込みは二つ目の円を確認してから反撃。',
  ],
} as const
