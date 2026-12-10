export function curve(level:number,a:number,b:number,c:number,d:number) {
  const t=Math.min(1000,Math.max(20,level))
  if(t<=100)return a+(b-a)*(t-20)/80
  if(t<=500)return b+(c-b)*(t-100)/400
  return c+(d-c)*(t-500)/500
}
export type WeatherRule = {
  name:string; hint:string; symbol:string; unlock:number; danger:number; cost:number; color:number
  first:number; interval:number; warning:number; duration:number; radius:number; count:number
  damage:number; force:number; visibility:number; spacing:number
}
export type Effect = (level:number) => WeatherRule
export function effect(meta:Pick<WeatherRule,'name'|'hint'|'symbol'|'unlock'|'danger'|'cost'|'color'|'first'|'warning'>,
  mechanics:(lv:number)=>Partial<Omit<WeatherRule,keyof typeof meta>>):Effect {
  return level=>({interval:0,duration:0,radius:0,count:0,damage:0,force:0,visibility:0,spacing:0,...meta,...mechanics(level)})
}
