"""Generate the original hooded Sniper GLB for the game rig. Run with blender -b -t 2 -P."""
from pathlib import Path
from math import sin, cos, pi, sqrt
import bpy
from mathutils import Vector

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
sections = {}
colors = {
 'skin':'#e9ad86','shadow':'#bc725d','ear':'#c98167','lip':'#713e41',
 'hair':'#332c31','hair2':'#423740','hair3':'#56454a','hair4':'#6b5152',
 'copper':'#ac642e','lightCu':'#e1a354','white':'#f2e4cf','iris':'#b87a30','line':'#28202b',
 'coat':'#353448','lit':'#49485a','deep':'#222431','hem':'#666071','teal':'#285459',
 'tealLight':'#467b7c','shirt':'#525848','strap':'#4d3b38','trim':'#a98962',
 'trouser':'#34343f','pantsLight':'#464553','glove':'#282831','boot':'#66606a','sole':'#29282c',
 'gun':'#373d49','gunEdge':'#616874','gunDark':'#222630','glass':'#59d9d1',
}
metal_names = {'gun','gunEdge','gunDark','trim'}
def linear(v): return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
def rgba(h): return tuple(linear(int(h[i:i+2],16)/255) for i in (1,3,5))+(1,)
def material(name,rough,metal=0):
 m=bpy.data.materials.new(name);m.use_nodes=True
 n=m.node_tree.nodes; p=n.get('Principled BSDF')
 p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
 c=n.new('ShaderNodeVertexColor');c.layer_name='Color'
 m.node_tree.links.new(c.outputs['Color'],p.inputs['Base Color'])
 return m
cloth=material('Tailored fabric and face',.80)
alloy=material('Brushed alloy',.37,.48)
lens=material('Turquoise optics',.24,.12)
def tb(v): return (v[0],-v[2],v[1])
def mesh(section,name,verts,faces,tone,smooth=True):
 data=bpy.data.meshes.new(name)
 data.from_pydata([tb(v) for v in verts],[],faces);data.update()
 obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj)
 data.materials.append(lens if tone=='glass' else alloy if tone in metal_names else cloth)
 layer=data.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='CORNER')
 data.color_attributes.active_color=layer
 for d in layer.data: d.color=rgba(colors[tone])
 for p in data.polygons:p.use_smooth=smooth
 sections.setdefault(section,[]).append(obj)
 return obj
def loft(s,name,rings,tone,n=20,ripple=0):
 # Slices are (height, center x, center depth, width radius, depth radius).
 v=[]
 for j,(y,x,z,a,b) in enumerate(rings):
  for i in range(n):
   t=2*pi*i/n;k=1+ripple*sin(5*t+j*.67)+ripple*.6*cos(9*t-j*.51)
   v.append((x+a*cos(t)*k,y,z+b*sin(t)*k))
 f=[tuple(range(n-1,-1,-1))]
 for j in range(len(rings)-1):
  for i in range(n):
   a=j*n+i; b=j*n+(i+1)%n
   f.append((a,b,b+n,a+n))
 f.append(tuple((len(rings)-1)*n+i for i in range(n)))
 return mesh(s,name,v,f,tone)
def oval(s,name,c,r,tone,n=16,m=10):
 return loft(s,name,[(c[1]+r[1]*sin(t),c[0],c[2],r[0]*max(.001,cos(t)),r[2]*max(.001,cos(t))) for t in [-pi/2+j*pi/m for j in range(m+1)]],tone,n)
def tube(s,name,pts,r,tone,n=8):
 pts=list(map(Vector,pts)); v=[]
 for i,p in enumerate(pts):
  d=(pts[min(len(pts)-1,i+1)]-pts[max(0,i-1)]).normalized()
  x=d.cross(Vector((0,0,1)))
  if x.length<.05:x=d.cross(Vector((0,1,0)))
  x.normalize(); z=d.cross(x).normalized()
  a,b=r[i] if isinstance(r[i],(list,tuple)) else (r[i],r[i])
  v.extend([tuple(p+x*cos(j*2*pi/n)*a+z*sin(j*2*pi/n)*b) for j in range(n)])
 f=[tuple(range(n-1,-1,-1))]
 for i in range(len(pts)-1):
  for j in range(n):
   a=i*n+j;b=i*n+(j+1)%n;f.append((a,b,b+n,a+n))
 f.append(tuple((len(pts)-1)*n+i for i in range(n)))
 return mesh(s,name,v,f,tone)
def patch(s,name,points,tone,thick=.014):
 n=len(points);v=points+[(x,y,z-thick) for x,y,z in points]
 f=[tuple(range(n)),tuple(n+i for i in range(n-1,-1,-1))]
 for i in range(n):
  j=(i+1)%n;f.append((i,i+n,j+n,j))
 return mesh(s,name,v,f,tone,False)
def block(s,name,c,d,tone, bevel=.015):
 x,y,z=c;a,b,e=[k/2 for k in d];k=min(bevel,a*.65,b*.65)
 return patch(s,name,[(x+i,y+j,z+e) for i,j in [(-a+k,-b),(a-k,-b),(a,-b+k),(a,b-k),(a-k,b),(-a+k,b),(-a,b-k),(-a,-b+k)]],tone,e*2)

# Torso, underlayer and cropped asymmetric anorak.
s='Body'
loft(s,'Tapered green rib knit',[(-.17,0,0,.25,.16),(-.11,0,0,.28,.18),(.03,0,0,.273,.19),(.19,0,0,.242,.151),(.36,0,0,.266,.152),(.52,0,-.01,.226,.132),(.66,0,0,.105,.088)],'shirt',28,.016)
loft(s,'Fitted field jacket',[(-.015,0,0,.30,.183),(.04,0,0,.312,.196),(.12,0,.003,.277,.191),(.25,0,.006,.298,.207),(.38,0,-.007,.344,.201),(.48,0,-.016,.352,.182),(.55,0,-.027,.284,.151),(.60,0,-.019,.171,.126)],'coat',32,.030)
loft(s,'Collar and teal lining',[(.49,0,-.026,.19,.13),(.55,0,-.034,.23,.147),(.61,0,-.038,.211,.148),(.65,0,-.044,.205,.145),(.62,0,-.052,.171,.108),(.51,0,-.049,.14,.091)],'teal',30)
loft(s,'Fallen hood exterior',[(.46,0,-.153,.173,.102),(.49,0,-.171,.215,.128),(.56,0,-.153,.241,.129),(.62,0,-.142,.248,.126),(.659,0,-.133,.214,.098),(.645,0,-.115,.18,.083)],'deep',28,.045)
tube(s,'Hood bound edge',[(-.21,.601,-.136),(-.18,.64,-.036),(-.125,.588,.098),(0,.552,.145),(.12,.58,.121),(.184,.632,.021),(.206,.644,-.11)],[.015,.019,.017,.016,.015,.018,.014],'tealLight')
patch(s,'Off center storm flap',[(-.106,.047,.181),(.04,.048,.199),(.052,.20,.222),(.124,.39,.198),(.201,.48,.115),(.105,.552,.142),(-.024,.389,.213),(-.082,.24,.215)],'lit',.021)
tube(s,'Storm flap edge',[(-.109,.051,.190),(-.058,.253,.231),(.010,.392,.223),(.136,.503,.148)],[.009,.011,.010,.007],'hem')
for y,x,z in [( .18,-.035,.233),(.32,.003,.233),(.446,.095,.179)]:
 block(s,'Offset fastening',(x,y,z),(.112,.026,.030),'strap',.010)
 block(s,'Matte brass clasp',(x+.025,y,z+.018),(.050,.033,.012),'trim',.007)
tube(s,'Hood cord',[(-.125,.55,.151),(-.144,.425,.199),(-.142,.34,.216)],[.008,.007,.006],'strap')
block(s,'Hood cord terminal',(-.142,.338,.216),(.014,.040,.014),'copper',.004)
loft(s,'Belt',[(-.142,0,.005,.278,.185),(-.125,0,.005,.284,.191),(-.072,0,.005,.285,.19)],'strap',28)
block(s,'Belt adjuster',(.119,-.105,.185),(.087,.066,.035),'trim')
block(s,'Belt adjuster inset',(.119,-.105,.205),(.052,.041,.012),'gunDark',.006)
# One-layer curved shoulder mantle with a second colored inner surface.
s='Cape'
v=[]
for row in range(5):
 u=row/4
 for i in range(13):
  a=-1.16+i*2.57/12
  x=.05+(.13+.15*u)*cos(a)
  y=-.016-.17*u-.027*cos(a)*u+.011*sin(a*5)*u
  z=-.013+(.118+.13*u)*sin(a)+.015*sin(i*1.8)*u
  v.append((x,y,z))
f=[(j*13+i,j*13+i+1,(j+1)*13+i+1,(j+1)*13+i) for j in range(4) for i in range(12)]
mesh(s,'Draped shoulder mantle',v,f,'lit')
mesh(s,'Teal mantle lining',[(x-.008,y-.010,z) for x,y,z in v],[tuple(reversed(k)) for k in f],'teal')
tube(s,'Copper cape hem',[(x+.002,y-.003,z) for x,y,z in v[-13:]],[.006]*13,'copper',6)
for x,y,z in v[-5:-2]:
 tube(s,'Hand repair stitching',[(x-.006,y+.023,z+.012),(x+.008,y+.008,z+.012),(x+.019,y+.005,z+.007)],[.006,.006,.004],'lightCu',6)
# Head and stylized face. Front faces +Z in game space.
s='Head'
loft(s,'Jaw, temples and forehead',[(-.066,0,.023,.067,.066),(-.033,0,.029,.121,.106),(.026,0,.006,.164,.137),(.085,0,-.006,.174,.153),(.148,0,-.017,.173,.153),(.217,0,-.028,.160,.145),(.269,0,-.035,.113,.109),(.297,0,-.045,.05,.061)],'skin',40)
oval(s,'Neck',(0,-.093,-.022),(.077,.125,.078),'skin')
for side in (-1,1):
 oval(s,'Outer ear',(side*.167,.059,-.003),(.036,.054,.025),'skin')
 oval(s,'Ear inner contour',(side*.177,.061,.018),(.017,.028,.012),'ear')
 pts=[(side*x,y,z) for x,y,z in [(.027,.092,.148),(.065,.109,.144),(.106,.108,.131),(.135,.095,.119),(.111,.075,.132),(.069,.071,.145)]]
 patch(s,'Ink eye line',pts,'line',.004)
 pts=[(side*x,y,z+.002) for x,y,z in [(.035,.093,.148),(.067,.103,.144),(.106,.102,.131),(.124,.094,.123),(.104,.081,.134),(.069,.078,.145)]]
 patch(s,'Warm eye white',pts,'white',.003)
 oval(s,'Amber iris',(side*.078,.091,.147),(.020,.020,.008),'iris',16,8)
 oval(s,'Pupil',(side*.079,.092,.154),(.008,.014,.004),'line',12,6)
 oval(s,'Eye catchlight',(side*.071,.100,.158),(.005,.005,.002),'white',10,6)
 tube(s,'Brow',[(side*.035,.127,.147),(side*.077,.142,.143),(side*.123,.133,.124)],[.004,.007,.003],'line',7)
patch(s,'Nose bridge',[(0,.106,.144),(-.02,.050,.153),(-.011,.036,.176),(.015,.043,.159)],'skin',.018)
tube(s,'Quiet half-smile',[(-.035,.005,.136),(-.008,.002,.149),(.026,.006,.142),(.039,.011,.132)],[.002,.0037,.0032,.0016],'lip',7)
# A cut scalp cap and individual directional layered locks rather than spikes around a sphere.
loft(s,'Cropped ash-brown back',[(-.018,0,-.089,.116,.088),(.025,0,-.092,.16,.101),(.096,0,-.086,.179,.115),(.154,0,-.07,.184,.141),(.217,0,-.035,.181,.157),(.278,-.012,-.037,.145,.133),(.312,-.020,-.045,.091,.078),(.327,-.028,-.060,.026,.033)],'hair',28,.044)
def lock(name,pts,rs,tone):tube('Head',name,pts,rs,tone,10)
for i in range(10):
 t=i/9
 lock('Layered sweep',[(.060-.10*t,.301+.029*sin(t*pi),-.105+.135*t),(.023-.14*t,.324+.024*sin(t*pi),-.043+.14*t),(-.051-.103*t,.287+.013*sin(t*pi),.018+.115*t),(-.135-.067*t,.244-.009*t,.062+.075*t),(-.156-.050*t,.232-.041*t,.070+.069*t)],[(.039,.03),(.047,.035),(.041,.025),(.024,.016),(.002,.002)],['hair2','hair3','hair2','hair4'][i%4])
for i in range(7):
 t=i/6
 lock('Tapered asymmetrical fringe',[(.103-.119*t,.274+.018*sin(pi*t),.048+.076*t),(.05-.090*t,.257+.009*t,.108+.042*t),(-.002-.1*t,.200+.030*t,.146+.019*t),(-.036-.091*t,.129+.026*t,.155+.007*t),(-.066-.099*t,.105+.059*t,.158-.01*t)],[(.033,.022),(.036,.023),(.031,.017),(.018,.013),(.001,.001)],['hair3','hair2','hair4','hair2'][i%4])
for i in range(4):
 t=i*.012
 lock('Short copper temple ribbons',[(.079,.285-t,.062),(.126,.255-t,.108),(.155,.225-t,.129),(.181,.212-t,.090)],[(.015,.014),(.017,.009),(.011,.009),(.002,.001)],'copper' if i%2==0 else 'lightCu')
for i in range(7):
 t=i/6
 lock('Tapered nape',[(.08-.17*t,.286,-.144),(.098-.19*t,.25,-.173),(.111-.21*t,.172,-.190),(.105-.20*t,.094,-.175),(.087-.19*t,.061,-.155)],[(.035,.01),(.037,.024),(.034,.018),(.022,.012),(.001,.001)],['hair2','hair3','hair'][i%3])
for side in (-1,1):
 lock('Clipped sideburn',[(side*.154,.21,.048),(side*.169,.149,.058),(side*.163,.094,.082),(side*.149,.063,.094)],[(.032,.020),(.023,.017),(.017,.011),(.002,.002)],'hair2')
# Animated sections are authored around the existing joint origins.
for i,side in enumerate((-1,1)):
 s='Upper'+str(i)
 loft(s,'Loose sleeve',[(-.39,0,0,.083,.087),(-.33,.01,0,.117,.099),(-.25,.01,-.011,.108,.103),(-.15,0,-.01,.123,.114),(-.045,-side*.025,0,.135,.114),(.032,-side*.009,0,.137,.111),(.062,-side*.025,-.006,.089,.092)],'coat',22,.055)
 tube(s,'Tailored sleeve seam',[(side*.088,-.34,.053),(side*.099,-.19,.055),(side*.117,-.05,.069)],[.005,.006,.004],'lit',6)
 s='Lower'+str(i)
 loft(s,'Folded fabric sleeve',[(-.268,0,.005,.076,.066),(-.249,0,0,.101,.087),(-.198,0,-.01,.096,.087),(-.118,0,-.013,.11,.093),(-.036,0,-.007,.105,.097),(.032,0,-.008,.087,.083)],'coat',20,.052)
 loft(s,'Turned teal cuffs',[(-.275,0,.002,.078,.068),(-.250,0,0,.103,.089),(-.224,0,0,.103,.087)],'teal',20,.023)
 loft(s,'Bare wrist',[(-.361,0,.012,.061,.051),(-.318,0,.007,.065,.052),(-.259,0,.001,.072,.059)],'skin',18)
 oval(s,'Fingerless glove palm',(0,-.373,.016),(.070,.062,.047),'glove',18)
 for j in range(4):
  xx=-.043+j*.029
  oval(s,'Visible finger',(xx,-.419+.004*abs(j-1),.027),(.014,.023,.013),'skin',10,6)
 oval(s,'Bent thumb',(-side*.061,-.377,.032),(.021,.036,.022),'skin',12,7)
 s='Thigh'+str(i)
 loft(s,'Tapered trousers',[(-.482,0,0,.101,.104),(-.434,side*.005,.003,.108,.106),(-.346,side*.004,.006,.123,.122),(-.247,0,-.003,.132,.119),(-.134,-side*.015,-.004,.146,.141),(-.04,-side*.014,-.003,.159,.145),(.061,-side*.014,-.01,.136,.121)],'trouser',22,.035)
 if i==0:
  patch(s,'Utility pocket',[(-.102,-.17,.11),(.019,-.18,.145),(.030,-.31,.129),(-.092,-.32,.11)],'pantsLight',.018)
  block(s,'Pocket rivet',(-.039,-.200,.147),(.034,.023,.015),'trim',.008)
 s='Shin'+str(i)
 loft(s,'Trouser folds over boot',[(-.291,0,.003,.103,.103),(-.244,0,.002,.094,.097),(-.207,0,-.001,.096,.09),(-.15,0,-.003,.091,.103),(-.06,0,0,.100,.100),(.038,0,0,.089,.092)],'trouser',20,.034)
 loft(s,'Structured lace-up boots',[(-.573,0,.082,.118,.193),(-.543,0,.084,.121,.192),(-.475,0,.075,.109,.176),(-.445,0,.052,.095,.138),(-.380,0,.019,.089,.109),(-.291,0,.006,.103,.107),(-.266,0,.004,.101,.101)],'boot',24,.019)
 loft(s,'Layered sole',[(-.587,0,.087,.116,.194),(-.569,0,.089,.128,.198),(-.545,0,.087,.128,.197)],'sole',24)
 loft(s,'Leather boot strap',[(-.363,0,.008,.095,.108),(-.342,0,.008,.100,.113),(-.315,0,.008,.103,.114)],'strap',22)
 block(s,'Boot buckle',(side*.072,-.337,.106),(.038,.036,.023),'trim',.006)
 for j in range(4):
  y=-.439+j*.021;z=.17-j*.015
  tube(s,'Waxed laces',[(-.04,y,z),(0,y+.006,z+.011),(.04,y+.011,z)],[.0047,.005,.0047],'lightCu',6)
# Stylized nonfunctional game prop. Anchor points follow the existing weapon rig.
s='Weapon'
patch(s,'Tapered rifle stock',[(-.081,-.004,-.067),(.079,-.004,-.067),(.067,-.066,-.26),(.053,-.135,-.49),(-.053,-.135,-.49),(-.079,-.062,-.25)],'gun',.036)
tube(s,'Stock shell',[(0,-.054,-.51),(0,-.046,-.40),(0,-.024,-.22),(0,-.010,-.075)],[(.095,.040),(.080,.067),(.061,.055),(.074,.080)],'gun',10)
tube(s,'Bronze stock seam',[(.034,-.126,-.48),(.061,-.098,-.30),(.078,-.061,-.14)],[.010,.010,.006],'copper',6)
block(s,'Receiver',(0,0,.128),(.166,.151,.39),'gun',.027)
block(s,'Sculpted foregrip',(0,-.014,.33),(.119,.117,.23),'gunEdge',.019)
tube(s,'Steel barrel tube',[(0,.024,.29),(0,.024,.52),(0,.024,.87),(0,.024,1.03)],[.041,.030,.029,.036],'gunDark',12)
tube(s,'Muzzle casing',[(0,.024,.941),(0,.024,1.01),(0,.024,1.06)],[.045,.048,.045],'gunEdge',12)
tube(s,'Dark muzzle cap',[(0,.024,1.058),(0,.024,1.061)],[.027,.027],'gunDark',12)
block(s,'Grip',(0,-.119,.025),(.088,.145,.10),'gunDark',.028)
block(s,'Magazine block',(0,-.103,.195),(.101,.110,.116),'gun',.018)
block(s,'Optics mount',(0,.085,.105),(.09,.058,.18),'gunDark')
tube(s,'Optics tube',[(0,.147,-.055),(0,.146,.035),(0,.146,.189),(0,.146,.274)],[.050,.046,.047,.062],'gun',16)
for z,r in [(-.069,.039),(.282,.051)]:
 tube(s,'Blue glass',[(0,.146,z-.004),(0,.146,z+.004)],[r,r],'glass',16)
for side in (-1,1):
 tube(s,'Copper receiver accent',[(side*.080,.011,.05),(side*.083,.014,.19),(side*.052,.015,.433)],[.005,.008,.004],'copper',6)
# Join by pivot. glTF emits one primitive per material with vertex colors.
for section,objects in sections.items():
 bpy.ops.object.select_all(action='DESELECT')
 for obj in objects: obj.select_set(True)
 bpy.context.view_layer.objects.active=objects[0]
 bpy.ops.object.join()
 obj=bpy.context.object;obj.name=section
 # Recalculate winding consistently since the input lofts can be authored either way.
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT')
main=Path(__file__).resolve().parents[1]
out=main/'public/models/sniper/hood-sniper.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,export_vertex_color='MATERIAL',export_all_vertex_colors=False,export_animations=False)
print('SNIPER_MODEL',out,'sections',len(sections))
