"""Build the articulated one-humped camel for the Stone Beach cutscene."""
import math
from pathlib import Path

import bpy
from mathutils import Vector

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)


def point(x, y, z):
    return Vector((x, -z, y))


def pivot(name, location, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = point(*location)
    return obj


def material(name, rgb, roughness=.86):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*rgb, 1)
    shader.inputs['Roughness'].default_value = roughness
    return mat


coat = material('Honey brown coat', (.48, .259, .113))
shade = material('Dark shoulder coat', (.328, .165, .068))
wool = material('Wool along hump and neck', (.383, .189, .075))
light = material('Sand-colored muzzle', (.559, .36, .195))
nose = material('Warm dark muzzle', (.205, .104, .056))
hooves = material('Leather toe pads', (.172, .102, .061))
dark = material('Nostrils and lip creases', (.042, .019, .012))
eye = material('Dark amber eye', (.054, .025, .012), .24)


def paint(obj, parent, mat):
    obj.parent = parent
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def oval(parent, at, axes, mat, tilt=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12)
    obj = paint(bpy.context.object, parent, mat)
    obj.location = point(*at)
    obj.scale = (axes[0], axes[2], axes[1])
    obj.rotation_euler.x = tilt
    return obj


def loft(parent, name, sections, mat, axis):
    """Connect elliptical sections along the forward or vertical axis."""
    side_count = 28
    thickness = Vector((1, 0, 0))
    depth = point(0, 1, 0) if axis == 'back' else point(0, 0, -1)
    vertices = []
    for y, z, width, radius in sections:
        for side in range(side_count):
            a = side * math.tau / side_count
            vertices.append(point(0, y, z) + thickness * (width * math.cos(a)) + depth * (radius * math.sin(a)))
    faces = [tuple(range(side_count - 1, -1, -1))]
    for i in range(len(sections) - 1):
        for j in range(side_count):
            a = i * side_count + j
            b = i * side_count + (j + 1) % side_count
            faces.append((a, b, b + side_count, a + side_count))
    faces.append(tuple(range(len(vertices) - side_count, len(vertices))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    paint(obj, parent, mat)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    mod = obj.modifiers.new('Smooth section transitions', 'SUBSURF')
    mod.levels = 2
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def join(name, pieces):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in pieces:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    pieces[0].name = name


root = pivot('Camel', (0, 0, 0))
body = pivot('CamelBody', (0, 1.35, 0), root)
loft(body, 'Rounded ribcage and single dorsal hump', [
    (.02, -.94, .025, .035), (.015, -.865, .19, .19), (.02, -.75, .275, .29),
    (.065, -.56, .337, .36), (.14, -.38, .365, .46), (.235, -.22, .365, .57),
    (.254, -.06, .356, .61), (.195, .10, .347, .565), (.095, .27, .322, .46),
    (.023, .47, .29, .366), (.018, .62, .233, .29), (.06, .745, .12, .16),
    (.075, .785, .025, .038)
], coat, 'back')
neck = pivot('CamelNeck', (0, .105, .59), body)
loft(neck, 'Swept neck and throat', [
    (-.18, -.01, .11, .115), (-.065, .02, .203, .237), (.08, .14, .193, .235),
    (.22, .27, .143, .187), (.43, .39, .112, .14), (.62, .43, .091, .123),
    (.81, .395, .089, .128), (.92, .39, .10, .13), (.98, .40, .073, .086),
], coat, 'neck')
head = pivot('CamelHead', (0, .91, .4), neck)
join('Camel face, ears and muzzle', [
    oval(head, (0, .032, .047), (.137, .147, .186), coat),
    oval(head, (0, .003, .173), (.119, .103, .172), light, .21),
    oval(head, (0, -.023, .286), (.111, .071, .095), nose),
    oval(head, (0, -.068, .212), (.105, .057, .123), light),
    *[oval(head, (side*.055, -.039, .34), (.054, .038, .05), light) for side in (-1, 1)],
    *[oval(head, (side*.092, -.051, .266), (.015, .008, .077), dark) for side in (-1, 1)],
    *[oval(head, (side*.073, -.002, .348), (.022, .012, .013), dark, -.14) for side in (-1, 1)],
    *[oval(head, (side*.104, .153, -.043), (.048, .103, .044), shade, -.23) for side in (-1, 1)],
    *[oval(head, (side*.111, .166, -.010), (.025, .058, .013), nose, -.23) for side in (-1, 1)],
    *[oval(head, (side*.124, .059, .12), (.025, .044, .056), shade) for side in (-1, 1)],
    *[oval(head, (side*.141, .061, .132), (.011, .021, .029), eye) for side in (-1, 1)],
])
tail = pivot('CamelTail', (0, .04, -.828), body)
join('Tail and tuft', [
    oval(tail, (0, -.19, -.11), (.045, .237, .042), shade, -.37),
    oval(tail, (0, -.407, -.204), (.049, .112, .042), wool, -.37),
])

for end, z in [('Front', .54), ('Hind', -.62)]:
    for label, side in [('L', -1), ('R', 1)]:
        name = end + label
        upper = pivot(name + 'Upper', (side*.201, -.065, z), body)
        join(name + ' shoulder and upper leg', [
            oval(upper, (0, -.081, -.011), (.125, .203, .167 if end == 'Hind' else .12), coat),
            oval(upper, (0, -.355, 0), (.062, .281, .071), coat),
            oval(upper, (0, -.592, 0), (.067, .079, .072), shade),
        ])
        lower = pivot(name + 'Lower', (0, -.595, 0), upper)
        join(name + ' shin', [
            oval(lower, (0, -.307, 0), (.043, .305, .051), coat),
            oval(lower, (0, -.067, 0), (.053, .119, .061), coat),
            oval(lower, (0, -.605, .013), (.053, .056, .073), shade),
        ])
        foot = pivot(name + 'Foot', (0, -.624, 0), lower)
        join(name + ' divided toes', [
            oval(foot, (toe * .033, -.019, .044), (.033, .043, .088), hooves)
            for toe in (-1, 1)
        ])

output = Path(__file__).resolve().parents[1] / 'public/models/cutscenes/camel.glb'
bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', export_yup=True, export_animations=False)
