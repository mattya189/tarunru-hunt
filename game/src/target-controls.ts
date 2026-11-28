import type { Battle } from './battle'
import type { MonsterModel } from './monster-model'
import { monsterIcon } from './quests'

export class TargetControls {
  private readonly root=document.querySelector<HTMLElement>('#target-controls')!
  private models:readonly MonsterModel[]=[]
  private buttons:HTMLButtonElement[]=[]

  constructor(private readonly choose:(model:MonsterModel)=>void, private readonly layout:()=>void) {}

  clear() {
    this.root.hidden=true
    this.root.replaceChildren()
    this.models=[]
    this.buttons=[]
  }

  render(battle:Battle) {
    if(battle.outcome) {
      if(!this.root.hidden) this.clear()
      return
    }
    const living=battle.reticleTargets
    // Keep both slots in authored duo quests so the surviving icon does not jump after a kill.
    const targets=battle.sceneModels.length>1 ? battle.sceneModels : living
    if(targets.length!==this.models.length || targets.some((model,index)=>model!==this.models[index])) {
      this.models=[...targets]
      this.buttons=targets.map(model=>{
        const button=document.createElement('button')
        button.type='button'
        const sameName=targets.filter(other=>other.data.name===model.data.name)
        const number=sameName.indexOf(model)+1
        const suffix=sameName.length>1 ? ` ${number}` : ''
        button.setAttribute('aria-label',`${model.data.name}${suffix}の照準`)
        if(suffix) button.dataset.targetNumber=String(number)
        button.title=model.data.name
        const icon=document.createElement('img')
        icon.src=monsterIcon(model.data)
        icon.alt=''
        icon.draggable=false
        button.append(icon)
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
      })
      this.root.hidden=false
      this.root.replaceChildren(...this.buttons)
      this.layout()
    }
    const focused=battle.selectedLockTarget
    for(const [index,button] of this.buttons.entries()) {
      const model=this.models[index]
      const pressed=String(model===focused)
      if(button.getAttribute('aria-pressed')!==pressed) button.setAttribute('aria-pressed',pressed)
      button.disabled=!living.includes(model)
    }
  }
}
