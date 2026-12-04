"""Mix frame-timed sound cues from the real browser battle into its capture."""
import argparse
import json
from pathlib import Path
import subprocess
import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument('video', type=Path)
parser.add_argument('stats', type=Path)
parser.add_argument('output', type=Path)
args=parser.parse_args()
rate=48000
public=Path(__file__).resolve().parents[1]/'public'
data=json.loads(args.stats.read_text())
duration=float(subprocess.check_output([
    'ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(args.video)
]))
n=round(duration*rate)
def decode(p):
    raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-vn','-ac','2','-ar',str(rate),'-f','f32le','-'])
    return np.frombuffer(raw,dtype=np.float32).reshape(-1,2)
base=decode(public/'audio'/'seijin-shikkaku.m4a')
music=np.tile(base,(1+n//len(base),1))[:n]*.20
length=round(rate*.75)
music[:length]*=np.linspace(0,1,length,dtype=np.float32)[:,None]
length=round(rate*1.7)
music[-length:]*=np.linspace(1,0,length,dtype=np.float32)[:,None]
sounds={}
last={}
for t,cue,intensity in data['sounds']:
    if t-last.get(cue,-10)<.08:
        continue
    last[cue]=t
    if cue not in sounds:
        candidates=[public/'audio'/'sfx'/f'{cue}.{suffix}' for suffix in ('wav','mp3','m4a')]
        actual=next((path for path in candidates if path.is_file()),None)
        sounds[cue]=decode(actual) if actual else None
    s=sounds[cue]
    at=round(t*rate)
    if s is None or at>=n:
        continue
    count=min(n-at,len(s))
    volume=(.16 if cue=='footstep' else .42)*float(intensity)
    music[at:at+count]+=s[:count]*volume
out=np.tanh(music*1.22).astype(np.float32)
subprocess.run(['ffmpeg','-v','error','-y','-i',str(args.video),'-f','f32le','-ar',str(rate),'-ac','2','-i','pipe:0',
                '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','144k','-movflags','+faststart',str(args.output)],
               input=out.tobytes(),check=True)
