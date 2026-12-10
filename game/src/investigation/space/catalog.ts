import { fieldFor, investigationFieldVerified, registeredFieldIds } from '../../fields'
import { fieldCertificates } from './certificates'
export const SPACE_VERSION='field-stage8c-1'
export function certified(field:string,id:string,revision:number,monster:string) {
  if(!registeredFieldIds.some(f=>f===field))return false
  const data=fieldFor(registeredFieldIds.find(f=>f===field)!)
  const policy=data.investigation
  return investigationFieldVerified(data)&&!policy?.disabledCommon?.includes(id)&&(!policy?.supportedMonsters||policy.supportedMonsters.includes(monster))&&
    fieldCertificates.some(c=>c.field===field&&c.effect===id+'@'+revision&&c.monster===monster&&c.proof.trim()!=='')
}

export const WOOD_VERSION='field-stage9a-1'
export const spaceFamily=(v:string)=>v===SPACE_VERSION||v===WOOD_VERSION
