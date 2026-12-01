from pathlib import Path
import json
import subprocess
import sys
base=Path(__file__).resolve().parents[1]/'public'/'audio'
out=base/'cutscenes'
out.mkdir(exist_ok=True)
scenes={
    'kouencho': (10.7, [
        ('kouencho-voice-shot.mp3',520,.85),('flame-shot.wav',1720,.30),('thorn-explode.wav',2550,.40),
        ('air-pressure.wav',3500,.24),('kouencho-voice-intro.mp3',5020,.96),('wing-dive.wav',8520,.52),
        ('earth-slam.wav',9740,.48),
    ]),
    'kogobon': (10.1, [
        *[('footstep.wav',370+340*i,.29) for i in range(9)],
        ('earth-slam.wav',3500,.26),('wing-dive.wav',4580,.52),('elastic-slam.wav',5620,.69),
        ('earth-slam.wav',5670,.42),('kogobon-voice-1.wav',7880,.94),('air-pressure.wav',8020,.34),
    ]),
    'sabottenanbon': (13.8, [
        *[cue for i in range(6) for cue in [
            ('footstep.wav',140+630*i,.33),('footstep.wav',380+630*i,.22),
        ]],
        ('footstep.wav',4830,.43),('footstep.wav',5270,.39),('beast-swipe.wav',6100,.48),
        ('hit-flesh.wav',6580,.59),('earth-slam.wav',6630,.54),('earth-slam.wav',7290,.32),
        ('magic-charge.wav',9060,.31),('thorn-volley.wav',9470,.48),('thorn-volley.wav',9750,.54),
        ('thorn-volley.wav',10030,.63),('sabottenanbon-voice-5.wav',10790,1.04),('air-pressure.wav',10920,.35),
    ]),
}
ganmel=json.loads((base.parents[1]/'src'/'ganmel'/'intro-timeline.json').read_text())
scenes['ganmel']=(ganmel['duration']+.13, [
    (cue+('.mp3' if cue.startswith('ganmel-voice-') else '.wav'),round(t*1000),
     gain if cue.startswith('ganmel-voice-') else gain*.57)
    for t,cue,gain in ganmel['cues']
])
selected = sys.argv[1:] or scenes
for scene in selected:
    duration,cues=scenes[scene]
    cmd=['ffmpeg','-nostdin','-v','error','-y']
    parts=[]
    for i,(name,delay,volume) in enumerate(cues):
        cmd+=['-i',str(base/'sfx'/name)]
        parts.append(f'[{i}:a]aresample=44100,aformat=channel_layouts=mono,volume={volume},adelay={delay}[a{i}]')
    parts.append(''.join(f'[a{i}]' for i in range(len(cues)))+f'amix=inputs={len(cues)}:normalize=0,alimiter=limit=.9:level=0:latency=1,apad[a]')
    cmd+=['-filter_complex',';'.join(parts),'-map','[a]','-t',str(duration),'-c:a','libmp3lame','-b:a','80k',str(out/(scene+'.mp3'))]
    subprocess.run(cmd,check=True)
