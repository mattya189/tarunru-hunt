import type { Battle } from './battle'
import type { MonsterModel } from './monster-model'
import { monsterIcon } from './quests'
import { summitWanda, summitShikouki, summitKabamagia } from './summit-trio/config'

export const maxTargetSlots=3

export class TargetControls {
  private readonly root=document.querySelector<HTMLElement>('#target-controls')!
  private models:readonly MonsterModel[]=[]
  private buttons:HTMLButtonElement[]=[]
  private previewing=false

  constructor(private readonly choose:(model:MonsterModel)=>void, private readonly layout:()=>void) {}

  clear() {
    this.root.hidden=true
    this.root.replaceChildren()
    this.previewing=false
    this.models=[]
    this.buttons=[]
  }

  renderPreview() {
    if(this.previewing) return
    this.previewing=true
    const buttons=[summitWanda,summitShikouki,summitKabamagia].map((data,index)=>{
      const button=this.createButton(data)
      button.tabIndex=-1
      button.setAttribute('aria-pressed',String(index===0))
      return button
    })
    this.show(buttons)
  }

  render(battle:Battle) {
    if(this.previewing) this.clear()
    if(battle.outcome) {
      if(!this.root.hidden) this.clear()
      return
    }
    const living=battle.reticleTargets
    const slots=battle.targetControlModels
    const targets=slots.length>maxTargetSlots?slots.slice(0,maxTargetSlots):slots
    if(targets.length!==this.models.length || targets.some((model,index)=>model!==this.models[index])) {
      this.models=[...targets]
      this.show(targets.map(model=>{
        const sameName=targets.filter(other=>other.data.name===model.data.name)
        const button=this.createButton(model.data,sameName.length>1?sameName.indexOf(model)+1:undefined)
        button.onpointerdown=event=>{
          if(event.button!==0 || button.disabled) return
          event.preventDefault()
          this.choose(model)
        }
        // Keyboard and assistive activation still use click. Ignore pointer-generated clicks.
        button.onclick=event=>{
          if(event.detail===0 && !button.disabled) this.choose(model)
        }
        return button
      }))
    }
    const focused=battle.selectedLockTarget
    for(const [index,button] of this.buttons.entries()) {
      const model=this.models[index]
      const pressed=String(model===focused)
      if(button.getAttribute('aria-pressed')!==pressed) button.setAttribute('aria-pressed',pressed)
      button.toggleAttribute('data-flare-marked',!!battle.flare && model!==focused && battle.isFlareMarked(model) && living.includes(model))
      button.toggleAttribute('data-analyzed',battle.sniper && battle.scannedTarget===model)
      button.disabled=!living.includes(model)
      button.toggleAttribute('data-unrevealed',!battle.isTargetSlotVisible(model))
    }
  }

  private show(buttons:HTMLButtonElement[]) {
    this.buttons=buttons
    this.root.hidden=false
    this.root.replaceChildren(...buttons)
    this.layout()
  }

  private createButton(data:MonsterModel['data'],number?:number) {
    const button=document.createElement('button')
    button.type='button'
    button.setAttribute('aria-label',`${data.name}${number?` ${number}`:''}の照準`)
    if(number) button.dataset.targetNumber=String(number)
    button.title=data.name
    const icon=document.createElement('img')
    icon.src=monsterIcon(data)
    icon.alt=''
    icon.draggable=false
    button.append(icon)
    return button
  }
}
