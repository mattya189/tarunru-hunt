"""Build the modular Reaper glTF in the hunter rig's local coordinates."""
import math
from pathlib import Path
import bpy
from mathutils import Quaternion, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, rgb, roughness, metallic=0, glow=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*rgb, 1)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if glow:
        shader.inputs["Emission Color"].default_value = (*glow, 1)
        shader.inputs["Emission Strength"].default_value = 1
    return mat


cloth = material("Obsidian weave", (.032, .027, .043), .92)
fold = material("Raised seams", (.075, .056, .088), .86)
lining = material("Burgundy leather", (.14, .023, .039), .88)
iron = material("Blackened iron", (.088, .095, .13), .37, .69)
silver = material("Cold steel", (.33, .36, .43), .27, .64)
bone = material("Ivory mask", (.51, .42, .32), .66, .12)
black = material("Eye sockets", (.009, .005, .013), .85)
blood = material("Bloodstone", (.26, .009, .044), .32, .3, (.62, .014, .085))
gold = material("Tarnished fastenings", (.37, .21, .10), .40, .66)


def mesh(name, verts, faces, mats, parent=None, indices=None):
    geometry = bpy.data.meshes.new(name)
    # Blender Z-up, glTF Y-up with forward along +Z.
    geometry.from_pydata([(x, -z, y) for x, y, z in verts], [], faces)
    geometry.update()
    obj = bpy.data.objects.new(name, geometry)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    for mat in mats:
        geometry.materials.append(mat)
    if indices:
        for face, index in zip(geometry.polygons, indices):
            face.material_index = index
    return obj


def group(name, location=(0, 0, 0)):
    node = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(node)
    x, y, z = location
    node.location = (x, -z, y)
    return node


def loft(parent, name, rings, mats, segments=12):
    verts, faces, indices = [], [], []
    for y, rx, rz, offset in rings:
        for i in range(segments):
            angle = i * math.tau / segments
            verts.append((rx * math.sin(angle), y, offset + rz * math.cos(angle)))
    for row in range(len(rings) - 1):
        for i in range(segments):
            a = row * segments + i
            b = row * segments + (i + 1) % segments
            faces.append((a, b, b + segments, a + segments))
            indices.append(1 if len(mats) > 1 and (i + row) % 5 == 0 else 0)
    faces += [tuple(reversed(range(segments))), tuple(range(len(verts) - segments, len(verts)))]
    return mesh(name, verts, faces, mats, parent, indices + [0, 0])


def gem(parent, name, x, y, z, radii, mat):
    rx, ry, rz = radii
    verts = [(x + a*rx, y + b*ry, z + c*rz) for a,b,c in
             [(0,1,0),(1,0,0),(0,0,1),(-1,0,0),(0,0,-1),(0,-1,0)]]
    faces = [(0,2,1),(0,3,2),(0,4,3),(0,1,4),(5,1,2),(5,2,3),(5,3,4),(5,4,1)]
    return mesh(name, verts, faces, [mat], parent)


def plate(parent, name, profile, depth, front, edge):
    n = len(profile)
    verts = profile + [(x,y,z-depth) for x,y,z in profile]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2*n)))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    obj = mesh(name, verts, faces, [front,edge], parent, [0,0]+[1]*n)
    # Triangulate the face before export, including concave profiles.
    modifier = obj.modifiers.new("Triangulate", 'TRIANGULATE')
    modifier.ngon_method = 'BEAUTY'
    return obj


body = group("Mantle")
loft(body, "Dyed and layered coat", [
    (-.34,.29,.19,-.02),(-.11,.31,.22,0),(.03,.285,.21,0),
    (.29,.39,.26,0),(.48,.43,.23,0),(.62,.26,.19,0),(.72,.16,.135,0)
], [cloth,fold], 18)
loft(body, "Waist harness", [(-.08,.315,.232,0),(.017,.316,.237,0)], [lining,gold], 14)
for side in [-1,1]:
    for row in range(3):
        y = .17 + row*.108
        x = side*(.08+row*.05)
        profile = [(x-side*.05,y-.075,.253),(x-side*.03,y+.052,.254),
                   (x+side*.16,y+.10,.204),(x+side*.19,y+.003,.202),
                   (x+side*.05,y-.065,.257)]
        if side == 1:
            profile.reverse()
        plate(body, "Etched rib plate", profile, .045, iron, silver)
    for row in range(3):
        gem(body, "Harness rivet", side*(.12+row*.055), -.024, .224-row*.012, (.025,.024,.018), gold)
gem(body, "Grave seal", 0,.286,.287,(.085,.102,.039),gold)
gem(body, "Grave seal core", 0,.286,.322,(.053,.074,.023),blood)

head = group("Mask")
# Hood is a curved shell with its open edge around the mask.
hood_verts, hood_faces = [], []
for y, rx, rz, z, opening in [
    (-.11,.19,.208,-.03,.59),(.01,.249,.264,-.027,.64),
    (.20,.278,.273,-.025,.85),(.34,.247,.247,-.024,.88),
    (.44,.192,.218,-.039,.86),(.55,.107,.164,-.078,.55),(.64,.013,.02,-.178,0)
]:
    for i in range(17):
        angle = opening + (math.tau-2*opening)*i/16
        hood_verts.append((rx*math.sin(angle),y,z+rz*math.cos(angle)))
for row in range(6):
    for i in range(16):
        a = row*17+i
        hood_faces.append((a,a+1,a+18,a+17))
mesh("Pointed hood",hood_verts,hood_faces,[cloth,fold],head,
     [int(face%16 in (0,1,14,15)) for face in range(len(hood_faces))])
loft(head,"Carved skull mask",[(.015,.092,.093,.106),(.075,.136,.135,.108),
     (.19,.194,.151,.092),(.32,.181,.146,.087),(.42,.137,.10,.067)], [bone], 16)
for side in [-1,1]:
    gem(head,"Eye cavity",side*.087,.249,.229,(.068,.045,.031),black)
    gem(head,"Crimson eye",side*.084,.252,.260,(.035,.014,.010),blood)
    gem(head,"Cheek ridge",side*.129,.16,.208,(.044,.047,.033),bone)
gem(head,"Nasal cavity",0,.172,.258,(.027,.043,.013),black)
for tooth in range(-2,3):
    gem(head,"Jaw carving",tooth*.029,.087,.236-abs(tooth)*.008,(.009,.034,.010),black)

for index in range(-2,3):
    cape = group("Cape"+str(index), (index*.145,.49,-.206+abs(index)*.028))
    cape.parent = body
    verts = []
    for row in range(10):
        t = row/9
        width = .088+t*.084
        for col in range(7):
            across = (col-3)/3
            x = across*width+index*.079*t
            y = -t*(1.55-abs(index)*.11) + ((.11+.12*abs(across))*t**8 if col%2==0 else 0)
            z = -.10*math.sin(math.pi*t)-.26*t+math.cos(col*2.4+index)*(.017+.049*t)
            verts.append((x,y,z))
    faces = []
    for row in range(9):
        for col in range(6):
            a = row*7+col
            faces.append((a,a+7,a+8,a+1))
    panel = mesh("Frayed cloak panel",verts,faces,[cloth,fold,lining],cape,
                 [2 if i//6>=8 else int(i%6 in (0,4)) for i in range(len(faces))])
    solid = panel.modifiers.new("Lined cloak", 'SOLIDIFY')
    solid.thickness = .014
    solid.material_offset = 2
    solid.material_offset_rim = 2

for side,sign in [('L',-1),('R',1)]:
    upper = group("UpperArm"+side)
    loft(upper, "Layered sleeve", [(-.34,.13,.125,0),(-.22,.157,.146,0),
        (-.05,.172,.151,0),(.09,.18,.145,0)], [cloth,fold])
    gem(upper,"Pointed pauldron",sign*.13,-.012,.015,(.18,.22,.211),iron)
    gem(upper,"Pauldron trim",sign*.18,.012,.122,(.12,.12,.119),silver)
    fore = group("Forearm"+side)
    loft(fore,"Ribbed vambrace",[(-.40,.083,.091,0),(-.30,.093,.101,0),
         (-.18,.124,.116,0),(-.03,.147,.136,0)], [iron,silver])
    gem(fore,"Clasp",0,-.25,.107,(.033,.066,.021),gold)
    thigh = group("Thigh"+side)
    loft(thigh,"Trousers",[(-.48,.135,.139,.015),(-.28,.155,.164,0),(.07,.173,.174,-.013)], [cloth,lining])
    gem(thigh,"Knee armor",0,-.44,.095,(.151,.145,.09),iron)
    shin = group("Shin"+side)
    loft(shin,"Greave and boot",[(-.522,.131,.224,.097),(-.425,.134,.224,.10),(-.31,.12,.136,.002),(-.07,.147,.146,0)], [iron,fold])
    gem(shin,"Greave ridge",0,-.228,.121,(.061,.208,.038),silver)

scythe = group("Scythe")
loft(scythe,"Ashwood shaft",[(-.87,.052,.049,0),(-.76,.049,.046,0),
    (.35,.044,.042,0),(1.38,.057,.056,0),(1.58,.067,.065,0)], [fold,iron], 10)
for y in [-.84,-.71,-.28,-.18,-.08,.02,.12,.22,1.28,1.45,1.55]:
    loft(scythe,"Binding",[(y-.024,.059,.061,0),(y+.024,.06,.064,0)], [lining if -.4<y<.3 else gold],10)
edge_profile = [
    (.079,1.43),(.077,1.64),(-.10,1.77),(-.35,1.79),(-.59,1.75),(-.88,1.62),
    (-1.12,1.46),(-1.27,1.14),(-1.075,1.30),(-.885,1.41),(-.64,1.48),
    (-.40,1.49),(-.18,1.47),(-.035,1.36)
]
plate(scythe,"Crescent cutting edge",[(x,y,.021) for x,y in edge_profile],.047,silver,iron)
plate(scythe,"Fallen iron blade",[(x,y,.043) for x,y in [
    (.063,1.5),(.052,1.635),(-.12,1.74),(-.36,1.764),(-.59,1.73),
    (-.87,1.595),(-1.10,1.44),(-1.22,1.237),(-.98,1.395),(-.74,1.51),
    (-.44,1.57),(-.21,1.551),(-.037,1.41)]], .09, iron,silver)
plate(scythe,"Vein along the edge",[(x,y,.053) for x,y in [
    (-.063,1.605),(-.28,1.676),(-.59,1.654),(-.87,1.542),(-1.13,1.345),
    (-.85,1.517),(-.59,1.611),(-.30,1.635)]], .111, blood, blood)
gem(scythe,"Crescent mount",0,1.52,0,(.141,.155,.118),iron)
gem(scythe,"Mount seal",.009,1.54,.112,(.064,.072,.034),blood)
gem(scythe,"Counterweight",0,-.881,0,(.083,.108,.076),iron)

# Recalculate outward normals for solid pieces and retain two-sided cloth at the hood.
for obj in bpy.context.scene.objects:
    if obj.type != 'MESH':
        continue
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.select_set(False)

# Merge rigid sections by their animation pivot to keep mobile draw calls low.
for anchor in [obj for obj in bpy.context.scene.objects if obj.type == 'EMPTY']:
    children = [child for child in anchor.children if child.type == 'MESH']
    if not children:
        continue
    for child in children:
        bpy.context.view_layer.objects.active = child
        child.select_set(True)
        for modifier in list(child.modifiers):
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        child.select_set(False)
    for child in children:
        child.select_set(True)
    bpy.context.view_layer.objects.active = children[0]
    bpy.ops.object.join()
    children[0].name = anchor.name + " geometry"
    children[0].select_set(False)

# Assemble a neutral stance in the GLB. The game reuses each local pivot for motion.
def to_blender(point):
    x, y, z = point
    return Vector((x, -z, y))


def position(name, xyz):
    node = bpy.data.objects[name]
    node.location = to_blender(xyz)
    return node


def segment(name, start, end, length):
    node = position(name, start)
    axis = to_blender(start) - to_blender(end)
    node.rotation_mode = 'QUATERNION'
    node.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(axis.normalized())
    node.scale.z = axis.length / length


position("Mantle", (0, 1.04, 0))
position("Mask", (0, 1.80, 0))
shaft = position("Scythe", (.60, 1.17, .13))
shaft.rotation_mode = 'QUATERNION'
shaft.rotation_quaternion = Quaternion((1,0,0), -.56) @ Quaternion((0,-1,0), -.35)
grip = shaft.location + shaft.rotation_quaternion @ to_blender((0,.105,0))
for side, sign in [('L',-1),('R',1)]:
    shoulder = (sign*.38, 1.49, 0)
    palm = (-.43,.90,.05) if side == 'L' else (grip.x,grip.z,-grip.y)
    elbow = (shoulder[0]*.51+palm[0]*.49+sign*.15,
             shoulder[1]*.51+palm[1]*.49-.17, palm[2]*.49-.05)
    segment("UpperArm"+side, shoulder, elbow, .38)
    segment("Forearm"+side, elbow, palm, .37)
    position("Thigh"+side, (sign*.20, 1.05, .015))
    position("Shin"+side, (sign*.20, .58, .015))

target = Path(__file__).resolve().parents[1] / "public/models/reaper/reaper.glb"
bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', export_apply=True)
