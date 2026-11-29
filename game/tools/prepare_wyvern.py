"""Pack the source wyvern GLB for the game while preserving its skin and geometry."""
import io
import json
import struct
import sys
from collections import defaultdict
from pathlib import Path

from PIL import Image


def read_glb(path):
    with path.open('rb') as file:
        magic, version, _, size, json_tag = struct.unpack('<5I', file.read(20))
        if (magic, version, json_tag) != (0x46546C67, 2, 0x4E4F534A):
            raise ValueError('Expected a glTF 2.0 binary')
        document = json.loads(file.read(size))
        byte_count, binary_tag = struct.unpack('<2I', file.read(8))
        if binary_tag != 0x004E4942:
            raise ValueError('Missing glTF binary chunk')
        return document, file.read(byte_count)


def pad(data, fill):
    data.extend(fill * (-len(data) % 4))


def pack(source, destination):
    gltf, original = read_glb(source)
    old_views, old_accessors = gltf['bufferViews'], gltf['accessors']
    views, accessors, binary = [], [], bytearray()

    def read_view(index):
        view = old_views[index]
        start = view.get('byteOffset', 0)
        return original[start:start + view['byteLength']]

    def add_view(data, target=None):
        pad(binary, b'\0')
        index = len(views)
        view = {'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data)}
        if target is not None:
            view['target'] = target
        views.append(view)
        binary.extend(data)
        return index

    def add_accessor(template, data, count, target=None):
        if template.get('byteOffset', 0) or 'sparse' in template:
            raise ValueError('The source must use packed attributes')
        index = len(accessors)
        accessors.append({**template, 'bufferView': add_view(data, target), 'count': count})
        return index

    root = gltf['nodes'][gltf['scenes'][0]['nodes'][0]]
    mesh_nodes = [i for i in root['children'] if 'mesh' in gltf['nodes'][i]]
    if any(set(gltf['nodes'][i]) - {'name', 'mesh', 'skin'} or gltf['nodes'][i].get('skin') != 0 for i in mesh_nodes):
        raise ValueError('Expected the original wyvern, with one shared skin and no mesh transforms')
    batches = defaultdict(list)
    for mesh in gltf['meshes']:
        for primitive in mesh['primitives']:
            batches[primitive['material']].append(primitive)

    primitives = []
    for material, group in sorted(batches.items()):
        attributes, attribute_data = {}, defaultdict(bytearray)
        vertex_count = 0
        indices = []
        for primitive in group:
            for name, index in primitive['attributes'].items():
                accessor = old_accessors[index]
                if old_views[accessor['bufferView']].get('byteStride'):
                    raise ValueError('Interleaved source attributes are unsupported')
                attribute_data[name].extend(read_view(accessor['bufferView']))
            position = old_accessors[primitive['attributes']['POSITION']]
            index = old_accessors[primitive['indices']]
            fmt = {5121: 'B', 5123: 'H', 5125: 'I'}[index['componentType']]
            indices.extend(i + vertex_count for (i,) in struct.iter_unpack('<' + fmt, read_view(index['bufferView'])))
            vertex_count += position['count']

        for name, data in attribute_data.items():
            template = old_accessors[group[0]['attributes'][name]].copy()
            if name == 'POSITION':
                bounds = [old_accessors[p['attributes'][name]] for p in group]
                template['min'] = [min(a['min'][axis] for a in bounds) for axis in range(3)]
                template['max'] = [max(a['max'][axis] for a in bounds) for axis in range(3)]
            attributes[name] = add_accessor(template, data, vertex_count, 34962)
        fmt, component = ('H', 5123) if vertex_count <= 65536 else ('I', 5125)
        index_accessor = add_accessor({'type': 'SCALAR', 'componentType': component},
                                      struct.pack(f'<{len(indices)}{fmt}', *indices), len(indices), 34963)
        primitives.append({'attributes': attributes, 'indices': index_accessor, 'material': material})

    root['children'] = [i for i in root['children'] if i == mesh_nodes[0] or i not in mesh_nodes]
    gltf['nodes'][mesh_nodes[0]].update(name='Manbunwaldo', mesh=0)
    for i in mesh_nodes[1:]:
        gltf['nodes'][i].pop('skin')
        gltf['nodes'][i].pop('mesh')
    gltf['meshes'] = [{'name': 'Manbunwaldo', 'primitives': primitives}]
    for skin in gltf['skins']:
        accessor = old_accessors[skin['inverseBindMatrices']]
        skin['inverseBindMatrices'] = add_accessor(accessor, read_view(accessor['bufferView']), accessor['count'])

    for image in gltf['images']:
        contents = read_view(image['bufferView'])
        if image['name'] != 'face':
            texture = Image.open(io.BytesIO(contents))
            if image['name'].endswith('_n'):
                texture.thumbnail((512, 512), Image.Resampling.LANCZOS)
                encoding, mime, options = 'PNG', 'image/png', {'optimize': True}
            else:
                if image['name'].endswith('_em'):
                    texture.thumbnail((384, 384), Image.Resampling.LANCZOS)
                encoding, mime, options = 'JPEG', 'image/jpeg', {'quality': 93, 'subsampling': 0, 'optimize': True}
            stream = io.BytesIO()
            texture.save(stream, encoding, **options)
            contents = stream.getvalue()
            image['mimeType'] = mime
        image['bufferView'] = add_view(contents)

    pad(binary, b'\0')
    gltf.update(bufferViews=views, accessors=accessors, buffers=[{'byteLength': len(binary)}])
    body = bytearray(json.dumps(gltf, separators=(',', ':')).encode())
    pad(body, b' ')
    with destination.open('wb') as file:
        file.write(struct.pack('<5I', 0x46546C67, 2, 28 + len(body) + len(binary), len(body), 0x4E4F534A))
        file.write(body)
        file.write(struct.pack('<2I', len(binary), 0x004E4942))
        file.write(binary)


if __name__ == '__main__':
    pack(Path(sys.argv[1]), Path(sys.argv[2]))
