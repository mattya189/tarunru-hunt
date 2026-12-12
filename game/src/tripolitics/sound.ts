export const treatySounds = {
  'tri-pulse':.4,'tri-step':.55,'tri-armor':.58,'tri-turn':.72,'tri-charge':.66,'tri-stomp':.85,
  'tri-rush':.78,'tri-beam':.81,'tri-peace':.70,'tri-hawk':.80,'tri-neutral':.69,
  'tri-collapse':.80,'tri-blast':.86,'tri-stop':.65,
} as const
export const treatyCues=Object.keys(treatySounds) as (keyof typeof treatySounds)[]
