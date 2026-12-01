from pathlib import Path
import subprocess
base=Path('game/public/audio')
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
}
for scene,(duration,cues) in scenes.items():
    cmd=['ffmpeg','-nostdin','-v','error','-y']
    parts=[]
    for i,(name,delay,volume) in enumerate(cues):
        cmd+=['-i',str(base/'sfx'/name)]
        parts.append(f'[{i}:a]aresample=44100,aformat=channel_layouts=mono,volume={volume},adelay={delay}[a{i}]')
    parts.append(''.join(f'[a{i}]' for i in range(len(cues)))+f'amix=inputs={len(cues)}:normalize=0,alimiter=limit=.9:level=0:latency=1,apad[a]')
    cmd+=['-filter_complex',';'.join(parts),'-map','[a]','-t',str(duration),'-c:a','libmp3lame','-b:a','80k',str(out/(scene+'.mp3'))]
    subprocess.run(cmd,check=True)
