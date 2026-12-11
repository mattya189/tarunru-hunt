"""Run from game/: python tools/scale-matrix.py OUTPUT_DIRECTORY [CASE ...]."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

cases=[(f'actors-{m}',0,m,h) for m,h in [(100,50),(300,100),(500,300),(1000,500),(3000,1000)]]
cases.extend((f'skins-{n}',n,0,0) for n in [100,500,1000,5000,10000,50000,100000])
out=Path(sys.argv[1]).resolve()
out.mkdir(parents=True,exist_ok=True)
for name,n,m,h in cases:
    if len(sys.argv)>2 and name not in sys.argv[2:]:
        continue
    with tempfile.TemporaryDirectory(prefix='megane-scale-') as tmp:
        result={'case':name}
        for key,args in [('build',['node','tools/scale-build.mjs',tmp,str(n),str(m),str(h)]),
                         ('browser',[sys.executable,'tools/scale-browser.py',tmp,str(n),str(m),'--auto-intro'])]:
            run=subprocess.run(args,text=True,stdout=subprocess.PIPE,timeout=360,check=True)
            result[key]=json.loads(run.stdout.strip().splitlines()[-1])
        if result['browser'].get('errors') or 'movieError' in result['browser']:
            raise RuntimeError(result)
        (out/(name+'.json')).write_text(json.dumps(result,ensure_ascii=False)+'\n')
        print(name,flush=True)
