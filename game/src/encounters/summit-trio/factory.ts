import type { EncounterContext } from '../registry'
import { effectQuality } from '../../quality'
import { KabamagiaBattle } from '../../kabamagia/battle'
import { greatsword } from '../../config'
import { SummitTrioBattle } from '../../summit-trio/battle'
import { summitKabamagia, summitShikouki, summitWanda } from '../../summit-trio/config'
import { MonsterModel } from '../../monster-model'
import { ShikoukiBattle } from '../../shikouki/battle'
import { WandaBattle } from '../../wanda/battle'

export async function create({ field, fieldReady, scope, hunter, fx, quality }: EncounterContext) {
  const [monarch,machine,hippo]=await Promise.all([
    MonsterModel.load(summitWanda),MonsterModel.load(summitShikouki),MonsterModel.load(summitKabamagia),fieldReady,
  ])
  const encounter=new SummitTrioBattle(
    new WandaBattle(monarch,hunter,field,fx,greatsword,true),
    new ShikoukiBattle(machine,hunter,field,fx,greatsword,true),
    new KabamagiaBattle(hippo,hunter,field,fx,greatsword,true),
    hunter,field,fx,greatsword)
  encounter.setQuality(effectQuality(quality))
  encounter.attach(scope)
  return encounter
}
