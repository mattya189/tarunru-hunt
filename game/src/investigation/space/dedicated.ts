import type {Anomaly} from '../quest-generation/anomalies'
import type {Quest} from '../quest-generation/generator'
import type {attachSpace} from './runtime'
import {attachWood} from '../deepwood/runtime'
import {descriptions,notifyInvestigation} from '../ui/presentation'
export type FieldPorts=Pick<Parameters<typeof attachSpace>[0],'arena'|'battle'|'scene'|'sound'|'clock'>
export interface DedicatedPlugin {
 definition:Anomaly & {kind:'fieldSpecific';fields:NonNullable<Anomaly['fields']>}
 attach:(quest:Quest,ports:FieldPorts,low:boolean)=>ReturnType<typeof attachWood>
}
const specs=[
 ['root','field.005.root-rise',2,40,2,2,'樹根暴走','根先を追わず通過した背後を渡る。','≋'],
 ['flower','field.005.poison-flower',1,100,3,3,'毒花開花','膨らむ蕾を一つ剪定し、その方向に抜ける。','✿'],
 ['predator','field.005.predator-lure',1,200,4,4,'捕食植物','噛みつく向きを誘い、顎が閉じる前に横へ。','⋈'],
] as const
export const dedicatedPlugins:readonly DedicatedPlugin[]=specs.map(([kind,id,revision,minLevel,danger,cost,name,description,symbol])=>{
 descriptions.set(id+'@'+revision,{name,description,symbol})
 return {definition:{id,revision,minLevel,danger,cost,fields:['FIELD_005'],kind:'fieldSpecific',maxTargets:1,dangerFollowsUnlock:true,exclusiveWithKinds:['common','monster']},
 attach(q,p,low){const w=attachWood({...p,kind,level:q.difficultyLevel,strength:q.anomalies[0].strength,seed:q.seed,notify:text=>notifyInvestigation({kind:'field',text})});w.quality(low);return w}}
})
