"""Bake encounter clips and batch the supplied Utsumania_Master GLB by material."""
import copy
import json
import math
import struct
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation

source = Path(sys.argv[1]).read_bytes()
size = struct.unpack_from('<I', source, 12)[0]
g = json.loads(source[20:20+size])
blob = source[28+size:]
original = copy.deepcopy(g)
out = Path(__file__).resolve().parents[1] / 'public/models/utsumania'
types = {5121:'u1', 5123:'<u2', 5125:'<u4', 5126:'<f4'}
dims = {'SCALAR':1, 'VEC2':2, 'VEC3':3, 'VEC4':4, 'MAT4':16}

def read(i):
    a = original['accessors'][i]
    v = original['bufferViews'][a['bufferView']]
    assert 'byteStride' not in v
    return np.frombuffer(blob, types[a['componentType']], a['count']*dims[a['type']],
                         v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,dims[a['type']])

def view(data):
    buf.extend(bytes(-len(buf)%4))
    g['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=len(data)))
    buf.extend(data)
    return len(g['bufferViews'])-1

def acc(array, typ, component=5126):
    array=np.asarray(array,dtype=types[component]).reshape(-1,dims[typ])
    g['accessors'].append(dict(bufferView=view(array.tobytes()),componentType=component,count=len(array),
                              type=typ,min=array.min(0).tolist(),max=array.max(0).tolist()))
    return len(g['accessors'])-1

def save(name):
    buf.extend(bytes(-len(buf)%4))
    g['buffers']=[{'byteLength':len(buf)}]
    head=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode()
    head+=b' '*(-len(head)%4)
    (out/name).write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(head)+len(buf),len(head),0x4e4f534a)
                          +head+struct.pack('<II',len(buf),0x004e4942)+buf)

def begin(materials=None):
    global buf,g
    buf=bytearray()
    g=copy.deepcopy(original)
    g.update(accessors=[],bufferViews=[],meshes=[],animations=[])
    if materials is not None:
        # The dolls only use the illustrated face print and indigo cloth.
        # Leave the boss normal maps and full portrait out of this smaller asset.
        material_ids=sorted(materials)
        g['materials']=[g['materials'][i] for i in material_ids]
        refs=[]
        def find_textures(obj):
            for key,value in obj.items():
                if isinstance(value,dict):
                    if key.endswith('Texture') and 'index' in value: refs.append(value)
                    else: find_textures(value)
        for material in g['materials']: find_textures(material)
        texture_ids=sorted({ref['index'] for ref in refs})
        g['textures']=[g['textures'][i] for i in texture_ids]
        for ref in refs: ref['index']=texture_ids.index(ref['index'])
        image_ids=sorted({tex['source'] for tex in g['textures']})
        g['images']=[g['images'][i] for i in image_ids]
        for tex in g['textures']: tex['source']=image_ids.index(tex['source'])
    for image in g['images']:
        v=original['bufferViews'][image['bufferView']]
        off=v.get('byteOffset',0)
        image['bufferView']=view(blob[off:off+v['byteLength']])

def batch(nodes,doll=False):
    groups=defaultdict(list)
    for node in nodes:
        for p in original['meshes'][node['mesh']]['primitives']:
            groups[p['material'],tuple(p['attributes'])].append(p)
    primitives=[]
    for (material,attrs),pieces in groups.items():
        attributes={}
        offsets=np.cumsum([0]+[len(read(p['attributes']['POSITION'])) for p in pieces[:-1]])
        for k in attrs:
            if doll and k in ('JOINTS_0','WEIGHTS_0'): continue
            a=original['accessors'][pieces[0]['attributes'][k]]
            values=np.concatenate([read(p['attributes'][k]) for p in pieces])
            if doll and k=='POSITION': values=(values-center)*7
            attributes[k]=acc(values,a['type'],a['componentType'])
        indices=np.concatenate([read(p['indices']).astype('uint32')+int(offset) for p,offset in zip(pieces,offsets)])
        if doll: material=doll_materials.index(material)
        primitives.append(dict(material=material,attributes=attributes,indices=acc(indices,'SCALAR',5123 if indices.max()<65536 else 5125)))
    g['meshes']=[dict(primitives=primitives)]

nodes=[n for n in original['nodes'] if 'mesh' in n]
dolls=[n for n in nodes if n['name'].startswith('Doll') and n['name'].endswith('0')]
doll_materials=sorted({p['material'] for n in dolls for p in original['meshes'][n['mesh']]['primitives']})
begin(doll_materials)
vertices=np.concatenate([read(p['attributes']['POSITION']) for n in dolls for p in original['meshes'][n['mesh']]['primitives']])
center=(vertices.min(0)+vertices.max(0))/2
center[1]=vertices.min(0)[1]
batch(dolls,True)
g['nodes']=[dict(name='Doll',mesh=0)]
g['scenes']=[dict(nodes=[0])]
del g['skins']
save('doll.glb')

begin()
batch(nodes)
joints=original['skins'][0]['joints']
last=max(joints)+1
g['nodes']=original['nodes'][:last]+[dict(name='BodyMesh',mesh=0,skin=0),dict(name='Utsumania_Rig',children=[last,88])]
g['scenes']=[dict(nodes=[last+1])]
g['skins'][0]['inverseBindMatrices']=acc(read(original['skins'][0]['inverseBindMatrices']),'MAT4')
for anim in copy.deepcopy(original['animations']):
    for s in anim['samplers']:
        for k in ('input','output'):
            i=s[k];s[k]=acc(read(i),original['accessors'][i]['type'])
    g['animations'].append(anim)

# Rotations are specified in model space; convert them into each joint's bind axes.
world={}
def visit(i,parent):
    node=g['nodes'][i]
    world[i]=parent*Rotation.from_quat(node.get('rotation',[0,0,0,1]))
    for child in node.get('children',[]): visit(child,world[i])
visit(88,Rotation.identity())

# shoulder lift, shoulder twist, elbow fold, torso twist, chest bend, left-arm lift
gestures={
 'sweep':(.28,1.0,.32,.72,.15,.24),'slam':(1.58,.12,1.0,.23,-.32,.82),
 'repel':(.89,-.56,.42,-.5,.36,.55),'wave':(.64,.82,.44,.6,-.12,.35),
 'thread':(.54,-.42,.26,-.35,.18,1.05),'doll':(.38,.24,.92,.42,.48,1.18),
 'leave':(1.12,-.36,1.25,.04,.58,1.21),'surge':(.95,.38,.82,.18,-.22,1.05),
 'diary':(.58,-.18,.96,-.14,.28,.72),'rage':(1.21,.57,.62,-.42,-.39,1.32)}
def animate(name):
    looping=name in ('idle','walk','run','back','side','turnLeft','turnRight')
    duration={'idle':3,'sigh':1.6,'walk':.85,'run':.59,'back':.88,'side':.82}.get(name,1)
    ts=np.linspace(0,1,25)
    tm=acc(ts*duration,'SCALAR')
    channels=[];samplers=[]
    for i in joints:
        node=g['nodes'][i]; bone=node['name']; side=-1 if '.L' in bone else 1
        rest=Rotation.from_quat(node.get('rotation',[0,0,0,1]))
        keys=[]
        for t in ts:
            cyc=math.sin(2*math.pi*t); pulse=math.sin(math.pi*t)
            step=cyc*side if name in ('walk','run','back','side','turnLeft','turnRight') else 0
            if name=='back': step*=-.65
            bend=.09+.032*cyc if looping else .09
            swing=twist=elbow=waist=left=tilt=0
            if name in gestures:
                s,y,e,w,b,l=gestures[name]
                held=np.interp(t,[0,.35,.48,.58,.71,1],[0,1,1,-.68,-.48,0])
                if name in ('leave','diary','surge','rage'): held=np.interp(t,[0,.4,.55,.75,1],[0,1,1,.84,0])
                swing,twist,elbow,waist,left=s*held,y*held,e*held,w*held,l*held
                bend+=b*held
            if name in ('hit','stagger'): bend-=pulse*(.26 if name=='hit' else .62);tilt=.23*pulse
            if name in ('fall','rise','defeat'): tilt=1.38*(t if name!='rise' else 1-t);bend+=.38*abs(tilt)
            if name=='sigh': bend+=.35*pulse
            xyz=(0.,0.,0.)
            if bone=='Pelvis': xyz=(bend*.22,waist*.38,tilt+.05*step)
            elif bone.startswith('Spine'): xyz=(bend*.43,waist*.43,tilt*.10)
            elif bone in ('Neck','Head'): xyz=(bend*.52,-waist*.26,0)
            elif bone.startswith('Clavicle'): xyz=(-swing*.19,twist*.16,side*.055*cyc)
            elif bone.startswith('UpperArm'): xyz=(-(swing if side>0 else left)-step*.37,side*twist*.65,-side*(elbow*.35))
            elif bone.startswith('Forearm'): xyz=(-elbow*.88-abs(step)*.14,0,side*elbow*.25)
            elif bone.startswith('Hand'): xyz=(elbow*.2,side*twist*.32,side*elbow*.17)
            elif bone.startswith('Digit'): xyz=(.13*elbow,0,side*.08*elbow)
            elif bone.startswith('Thigh'): xyz=(step*.66-.22*abs(waist),0,side*(.18*step if name=='side' else .05*waist))
            elif bone.startswith('Shin'): xyz=(max(0,-step)*.88+.21*abs(waist),0,0)
            elif bone.startswith('Foot'): xyz=(-step*.34-.18*abs(waist),0,0)
            elif bone.startswith(('Skirt','Tendril','Cage','Satchel','Weapon')):
                lag=math.sin(2*math.pi*t-.55)*(.10 if looping else pulse*.16)
                xyz=(lag+elbow*.09,waist*.10,lag*.54)
            delta=Rotation.from_euler('xyz',xyz)
            keys.append((rest*world[i].inv()*delta*world[i]).as_quat())
        if np.allclose(keys,rest.as_quat()):continue
        channels.append(dict(sampler=len(samplers),target=dict(node=i,path='rotation')))
        samplers.append(dict(input=tm,output=acc(keys,'VEC4'),interpolation='LINEAR'))
    g['animations'].append(dict(name=name,channels=channels,samplers=samplers))
for name in ['idle','sigh','walk','run','back','side','turnLeft','turnRight','hit','stagger','fall','rise','defeat',*gestures]:animate(name)
def save_streamed_model(out,g,buf):
    # Keep each buffer view intact so geometry, skinning and textures are byte-identical.
    batches=[]
    for v in g['bufferViews']:
        start=v.get('byteOffset',0)
        data=buf[start:start+v['byteLength']]
        if not batches or len(batches[-1])+len(data)>2100000:
            batches.append(bytearray())
        batch=batches[-1]
        batch.extend(bytes(-len(batch)%4))
        v.update(buffer=len(batches)-1,byteOffset=len(batch))
        batch.extend(data)
    g['buffers']=[]
    for i,batch in enumerate(batches):
        filename=f'utsumania-{i:02}.bin'
        (out/filename).write_bytes(batch)
        g['buffers'].append(dict(byteLength=len(batch),uri=filename))
    (out/'utsumania.gltf').write_text(json.dumps(g,separators=(',',':'),ensure_ascii=False))

save_streamed_model(out,g,buf)
