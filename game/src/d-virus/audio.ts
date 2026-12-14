// Decode once per encounter on the existing game SFX bus. No extra audio files.
export function synthesize(ctx:AudioContext,cue:'d-critical'|'d-suppress'|'d-collapse'){
  const blast=cue==='d-collapse',alarm=cue==='d-critical'
  const rate=ctx.sampleRate
  const buffer=ctx.createBuffer(1,Math.ceil(rate*(blast?1.8:alarm?.74:1.18)),rate)
  const samples=buffer.getChannelData(0)
  let noise=0,seed=23471
  for(let i=0;i<samples.length;i++){
    const t=i/rate,phase=2*Math.PI*t
    seed=Math.imul(1664525,seed)+1013904223|0
    noise=noise*.9+.1*seed/2147483648
    const u=t%.24
    const signal=alarm?Math.sin(u*2*Math.PI*(570+Math.floor(t/.24)*90))*Math.min(1,u*160)*Math.exp(-u*16)*.55:
      blast?Math.tanh(3*noise+Math.sin(phase*(45+64*Math.exp(-t*6)))+.28*Math.sin(phase*94))*Math.exp(-t*2.5):
      (.4*Math.sin(phase*(380+560*Math.exp(-t*4)))+.32*Math.sin(phase*760)+noise)*Math.exp(-t*4)
    samples[i]=signal*Math.min(1,t*180,(samples.length-i)/(.04*rate))
  }
  return buffer
}
