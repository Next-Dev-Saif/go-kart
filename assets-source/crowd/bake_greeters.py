"""Run in Blender background mode from the project root. Reuse player textures at runtime."""
import bpy
from mathutils import Vector, Matrix
from pathlib import Path
import json, struct, array

root = Path.cwd() / 'public/models/tandem'
blob = bytearray()
doc = dict(asset=dict(version='2.0', generator='Apex Ridge crowd bake'), scene=0,
           scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[])


def attribute(rows, dimension=3, index=False):
    while len(blob) % 4:
        blob.append(0)
    data = array.array('H' if index else 'f', (v for row in rows for v in row))
    view = len(doc['bufferViews'])
    doc['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data)*data.itemsize))
    blob.extend(data.tobytes())
    acc = dict(bufferView=view, componentType=5123 if index else 5126,
               count=len(data)//dimension, type={1:'SCALAR',2:'VEC2',3:'VEC3'}[dimension])
    if not index:
        acc.update(min=list(map(min,zip(*rows))), max=list(map(max,zip(*rows))))
    doc['accessors'].append(acc)
    return len(doc['accessors']) - 1


def pose(rig, style, wave):
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    for side, prefix in [(1,'Left'),(-1,'Right')]:
        raised = style == 0 or style == side
        chain = ['Arm','ForeArm','Hand','HandMiddle1']
        bones = [rig.pose.bones['mixamorig:'+prefix+name] for name in chain]
        directions = [(side*.77,-.35,.56), (side*(.01+wave*.57),-.18,1),
                      (side*(-.19+wave*.82),-.04,1)] if raised else [
                      (side*.32,.04,-1), (side*.06,-.48,-1), (-side*.12,-.32,-1)]
        for bone, child, aim in zip(bones,bones[1:],directions):
            axis = (child.head-bone.head).normalized()
            target = rig.matrix_world.to_3x3().inverted() @ Vector(aim)
            mat = bone.matrix.copy()
            turn = axis.rotation_difference(target.normalized()).to_matrix().to_4x4()
            rotated = turn @ mat
            rotated.translation = mat.translation
            bone.matrix = rotated
            bpy.context.view_layer.update()


def bake(name, style):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(root / (name+'.glb')))
    objects = list(bpy.context.scene.objects)
    rig = next(o for o in objects if o.type=='ARMATURE')
    # UV tiles match the in-memory player texture atlas in tracksideCrowd.ts.
    tiles = {'Body':(0,0,512,4000), 'Clothes':(512,0,512,1850), 'Hair':(0,512,256,1150),
             'Shoes':(256,512,256,530), 'Eyes':(512,512,256,440), 'Eyebrows':(768,512,256,192)}
    parts = []
    for ob in objects:
        if ob.type != 'MESH': continue
        key = 'Shoes' if 'shoe' in ob.name.lower() else ob.name.split('_')[0]
        if key not in tiles: continue
        x,y,size,budget = tiles[key]
        bpy.context.view_layer.objects.active = ob
        mod = ob.modifiers.new('Crowd reduction','DECIMATE')
        mod.ratio = min(1,budget/len(ob.data.polygons))
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_move_to_index(modifier=mod.name,index=0)
        bpy.ops.object.modifier_apply(modifier=mod.name)
        parts.append((ob,x,y,size))

    poses = []
    for wave in [-1,1]:
        pose(rig,style,wave)
        graph = bpy.context.evaluated_depsgraph_get()
        verts, norms, coords, faces = [],[],[],[]
        for ob,x,y,size in parts:
            evaluated = ob.evaluated_get(graph)
            mesh = evaluated.data
            m = evaluated.matrix_world
            nm = m.to_3x3().inverted().transposed()
            mesh.calc_loop_triangles()
            seen = {}
            for tri in mesh.loop_triangles:
                face = []
                for loop in tri.loops:
                    i = mesh.loops[loop].vertex_index
                    u,v = mesh.uv_layers.active.data[loop].uv
                    key = i,round(u,5),round(v,5)
                    if key not in seen:
                        seen[key] = len(verts)
                        p = m @ mesh.vertices[i].co
                        n = (nm @ mesh.vertices[i].normal).normalized()
                        verts.append(Vector((p.x,p.z,-p.y)))
                        norms.append(Vector((n.x,n.z,-n.y)))
                        coords.append(((x+3+min(1,max(0,u))*(size-6))/1024,
                                       (y+3+min(1,max(0,1-v))*(size-6))/768))
                    face.append(seen[key])
                faces.append(face)
        poses.append((verts,norms))
    v0,n0 = poses[0]
    v1,n1 = poses[1]
    floor = min(p.y for p in v0)
    for p in v0+v1: p.y -= floor
    attrs = dict(POSITION=attribute(v0), NORMAL=attribute(n0), TEXCOORD_0=attribute(coords,2),
                 _WAVE=attribute([b-a for a,b in zip(v0,v1)]),
                 _TURN=attribute([b-a for a,b in zip(n0,n1)]))
    prim = dict(attributes=attrs, indices=attribute(faces,1,True))
    i = len(doc['nodes'])
    doc['scenes'][0]['nodes'].append(i)
    doc['nodes'].append(dict(mesh=i,name=name))
    doc['meshes'].append(dict(primitives=[prim]))

for name,style in [('meera',1),('daniel',0),('sarah',-1),('marcus',1),('vikram',-1)]:
    bake(name,style)
while len(blob)%4: blob.append(0)
doc['buffers'] = [dict(byteLength=len(blob))]
header = json.dumps(doc,separators=(',',':')).encode()
header += b' '*(-len(header)%4)
with (root/'greeters.glb').open('wb') as f:
    f.write(struct.pack('<4sIIII',b'glTF',2,28+len(header)+len(blob),len(header),0x4e4f534a))
    f.write(header)
    f.write(struct.pack('<II',len(blob),0x004e4942))
    f.write(blob)
