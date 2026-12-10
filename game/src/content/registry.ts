export type Kind='monster'|'hunter'
export interface Card{
  id:string;kind:Kind;name:string;aliases:string[];family:string;variant:string;difficulty:string
  fields:string[];quests:string[];anomalies:string[];assets:string[];thumbnail?:string
}
export interface QuestLink{id:string;name:string;story?:string;boss:string;route:string}
export class CharacterRegistry{
  private ids=new Map<string,Card>()
  private kinds=new Map<Kind,Card[]>()
  private links=new Map<string,QuestLink>()
  constructor(cards:readonly Card[],links:readonly QuestLink[]){
    for(const link of links){
      if(!link.id||this.links.has(link.id))throw Error('Duplicate quest '+link.id)
      this.links.set(link.id,link)
    }
    for(const card of cards){
      if(!card.id||!card.name||!card.family||!card.difficulty||!['hunter','monster'].includes(card.kind)||this.ids.has(card.id))throw Error('Invalid or duplicate character '+card.id)
      for(const id of card.quests)if(!this.links.has(id))throw Error(card.id+' references unknown quest '+id)
      this.ids.set(card.id,card)
      const list=this.kinds.get(card.kind)??[]
      list.push(card);this.kinds.set(card.kind,list)
    }
  }
  get(id:string){return this.ids.get(id)}
  quest(id:string){return this.links.get(id)}
  forQuest(card:Card){return card.quests.map(id=>this.links.get(id)!)}
  search(kind:Kind,filters:{name?:string;difficulty?:string;family?:string;variant?:string;unlocked?:boolean;favorite?:(id:string)=>boolean},unlocked:(card:Card)=>boolean=()=>true){
    const query=(filters.name??'').normalize('NFKC').toLocaleLowerCase('ja')
    return (this.kinds.get(kind)??[]).filter(card=>{
      if(filters.difficulty&&card.difficulty!==filters.difficulty||filters.family&&filters.family!==card.family||filters.variant&&filters.variant!==card.variant)return false
      if(filters.unlocked!==undefined&&unlocked(card)!==filters.unlocked)return false
      if(filters.favorite&&!filters.favorite(card.id))return false
      return !query||[card.name,card.id,...card.aliases].some(s=>s.normalize('NFKC').toLocaleLowerCase('ja').includes(query))
    })
  }
}
