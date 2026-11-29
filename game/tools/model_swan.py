"""Build the articulated cutscene swan with Blender's background Python."""
import math
from pathlib import Path

import bpy
from mathutils import Vector


bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)


def point(x, y, z):
    return Vector((x, -z, y))


def pivot(name, xyz, parent=None):
    node = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(node)
    node.parent = parent
    node.location = point(*xyz)
    return node


def material(name, rgb, roughness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*rgb, 1)
    shader.inputs['Roughness'].default_value = roughness
    return mat


white = material('Ivory plumage', (.81, .83, .82), .77)
pale = material('Pale feather edges', (.92, .94, .93), .76)
shade = material('Wing coverts', (.71, .75, .76), .82)
black = material('Black bill markings', (.021, .026, .023), .65)
orange = material('Orange bill', (.85, .21, .028), .48)
feet = material('Slate webbed feet', (.067, .074, .07), .72)
eye = material('Dark glossy eyes', (.009, .009, .007), .2)


def paint(obj, parent, mat):
    obj.parent = parent
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def oval(parent, at, size, mat, angle=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12)
    obj = paint(bpy.context.object, parent, mat)
    obj.location = point(*at)
    obj.scale = (size[0], size[2], size[1])
    obj.rotation_euler.z = angle
    return obj


def tube(parent, name, samples, mat, sides=16):
    vertices = []
    centers = [point(*sample[:3]) for sample in samples]
    lateral = Vector((1, 0, 0))
    for i, (_, _, _, width, depth) in enumerate(samples):
        tangent = (centers[min(i + 1, len(samples) - 1)] - centers[max(i - 1, 0)]).normalized()
        normal = tangent.cross(lateral).normalized()
        for j in range(sides):
            theta = math.tau * j / sides
            vertices.append(centers[i] + lateral * (math.cos(theta) * width) + normal * (math.sin(theta) * depth))
    faces = [tuple(reversed(range(sides)))]
    for i in range(len(samples) - 1):
        for j in range(sides):
            a = i * sides + j
            b = i * sides + (j + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(len(vertices) - sides, len(vertices))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return paint(obj, parent, mat)


def join(name, pieces):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in pieces:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    bpy.context.object.name = name


root = pivot('Swan', (0, 0, 0))
body = pivot('Body', (0, .49, 0), root)
join('Body plumage', [
    oval(body, (0, .025, -.06), (.33, .235, .59), white),
    oval(body, (0, .022, .24), (.266, .22, .29), pale),
    oval(body, (0, .1, -.49), (.196, .095, .28), shade),
    *[oval(body, (i * .056, .113, -.62 + abs(i) * .026),
           (.042, .038, .19), white, i * .085) for i in range(-2, 3)],
])

neck = pivot('Neck', (0, .08, .34), body)
neck_mesh = tube(neck, 'Curved neck', [
    (0, -.06, -.06, .135, .137), (0, .057, .042, .128, .137),
    (0, .16, .12, .105, .108), (0, .265, .15, .086, .087),
    (0, .375, .145, .071, .074), (0, .48, .106, .064, .067),
    (0, .58, .087, .063, .065), (0, .67, .116, .069, .067),
    (0, .716, .176, .071, .057),
], pale)
head = pivot('Head', (0, .713, .16), neck)
join('Head and bill', [
    oval(head, (0, .028, .028), (.093, .095, .135), pale),
    oval(head, (0, .008, .136), (.073, .061, .083), black),
    tube(head, 'Tapered bill', [
        (0, .006, .158, .061, .042), (0, -.007, .208, .055, .027),
        (0, -.015, .259, .046, .018), (0, -.025, .296, .025, .011),
        (0, -.023, .304, .006, .005),
    ], orange),
    *[oval(head, (side * .076, .038, .096), (.021, .025, .044), black) for side in (-1, 1)],
    *[oval(head, (side * .091, .048, .088), (.012, .017, .017), eye) for side in (-1, 1)],
    *[oval(head, (side * .051, .004, .207), (.008, .004, .013), black) for side in (-1, 1)],
])

for side, label in [(-1, 'L'), (1, 'R')]:
    wing = pivot('Wing' + label, (side * .20, .145, .16), body)
    pieces = [
        oval(wing, (side * .065, -.012, -.23), (.137, .104, .32), shade, side * .09),
        oval(wing, (side * .082, .017, -.14), (.12, .069, .25), white),
    ]
    for i in range(7):
        pieces.append(oval(wing, (side * (.10 + i * .023), .017 - i * .012, -.38 + i * .03),
                           (.047, .023, .26 - i * .013), pale if i % 3 == 0 else white, side * (.24 + i * .08)))
    join('Layered flight feathers ' + label, pieces)

    leg = pivot('Leg' + label, (side * .13, .392, -.13), root)
    oval(leg, (0, -.103, -.018), (.046, .138, .047), feet)
    foot = pivot('Foot' + label, (0, -.243, -.038), leg)
    join('Webbed foot ' + label, [
        oval(foot, (0, -.122, .018), (.04, .023, .089), feet),
        oval(foot, (0, -.125, .071), (.065, .015, .095), feet),
        *[oval(foot, (i * .04, -.125, .102), (.021, .012, .073 - abs(i) * .009),
               feet, i * .35) for i in range(-1, 2)],
        oval(foot, (0, -.046, -.012), (.026, .087, .032), feet),
    ])

output = Path(__file__).resolve().parents[1] / 'public' / 'models' / 'cutscenes' / 'swan.glb'
bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', export_yup=True, export_animations=False)
