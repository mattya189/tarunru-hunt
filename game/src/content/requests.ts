// Consumers share an outstanding download. Cancellation belongs to the caller.
type Entry<T>={
  key:string;priority:number;active:boolean;controller:AbortController
  clients:Set<(result:{value:T}|{error:unknown})=>void>
}
export class AssetRequests<T>{
  private entries=new Map<string,Entry<T>>()
  private running=0
  private cache=new Map<string,{value:T;size:number}>()
  private retained=0
  constructor(private fetchValue:(path:string,signal:AbortSignal)=>Promise<T>,
    private weight:(value:T)=>number,private budget:number,private concurrency=3){}
  get(key:string,priority=0,signal?:AbortSignal):Promise<T>{
    if(signal?.aborted)return Promise.reject(signal.reason)
    const hit=this.cache.get(key)
    if(hit){
      this.cache.delete(key);this.cache.set(key,hit)
      return Promise.resolve(hit.value)
    }
    let entry=this.entries.get(key)
    if(!entry){
      entry={key,active:false,priority,controller:new AbortController(),clients:new Set()}
      this.entries.set(key,entry)
    }
    entry.priority=Math.max(entry.priority,priority)
    const task=entry
    return new Promise<T>((resolve,reject)=>{
      const settle=(result:{value:T}|{error:unknown})=>{
        signal?.removeEventListener('abort',cancel)
        if('value' in result)resolve(result.value)
        else reject(result.error)
      }
      const cancel=()=>{
        task.clients.delete(settle)
        if(!task.clients.size){
          if(this.entries.get(key)===task)this.entries.delete(key)
          task.controller.abort()
        }
        reject(signal?.reason)
        this.pump()
      }
      signal?.addEventListener('abort',cancel,{once:true})
      task.clients.add(settle)
      this.pump()
    })
  }
  private pump(){
    while(this.running<this.concurrency){
      let best:Entry<T>|undefined
      for(const task of this.entries.values())
        if(!task.active && (!best || task.priority>best.priority))best=task
      // Leave one connection free for an immediate departure.
      if(!best || best.priority<1 && this.running>=Math.max(1,this.concurrency-1))return
      best.active=true
      this.running++
      void this.run(best)
    }
  }
  private async run(task:Entry<T>){
    try{
      const value=await this.fetchValue(task.key,task.controller.signal)
      const size=this.weight(value)
      if(task.clients.size && size<=this.budget){
        this.cache.set(task.key,{value,size})
        this.retained+=size
        while(this.retained>this.budget){
          const oldest=this.cache.entries().next().value!
          this.cache.delete(oldest[0]);this.retained-=oldest[1].size
        }
      }
      for(const done of task.clients)done({value})
    }catch(error){for(const done of task.clients)done({error})}
    finally{
      if(this.entries.get(task.key)===task)this.entries.delete(task.key)
      task.clients.clear();this.running--;this.pump()
    }
  }
  get usage(){return {active:this.running,requests:this.entries.size,retainedBytes:this.retained,items:this.cache.size}}
}
