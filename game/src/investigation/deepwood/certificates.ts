import type { FieldCertificate } from '../space/certificates'
import { fieldFor,registeredFieldIds,investigationFieldVerified } from '../../fields'
/** Actual non-forced quest entry and completed QA, not scripted preview. */
export const woodCertificates:readonly FieldCertificate[]=[
 {field:'FIELD_005',effect:'field.005.root-rise@2',monster:'monster001',proof:'stage9a:root:ordinary-entry-four-exits+independent-roots-results'},
 {field:'FIELD_005',effect:'field.005.poison-flower@1',monster:'monster001',proof:'stage9a:flower:ordinary-entry-four-exits+independent-flowers-results'},
 {field:'FIELD_005',effect:'field.005.predator-lure@1',monster:'monster001',proof:'stage9a:predator:ordinary-entry-four-exits+independent-predator-results'},
]
export function woodCertified(field:string,id:string,revision:number,monster:string) {
 const key=registeredFieldIds.find(f=>f===field)
 if(!key)return false
 const data=fieldFor(key)
 return investigationFieldVerified(data)&&!!data.investigation?.dedicated?.includes(id)&&
   (!data.investigation.supportedMonsters||data.investigation.supportedMonsters.includes(monster))&&
   woodCertificates.some(c=>c.field===field&&c.effect===id+'@'+revision&&c.monster===monster&&!!c.proof.trim())
}
