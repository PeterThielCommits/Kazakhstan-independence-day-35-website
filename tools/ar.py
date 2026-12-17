"""Pack the renderer's untextured yurt at a 30 cm display scale."""
import json, struct, subprocess, zipfile, math
from pathlib import Path

code = Path('js/models3d.js').read_text()
geometry = code[code.index('var NAVY'):code.index('var VS =')]
data = json.loads(subprocess.check_output(['node','-e',geometry+
    'const m=new Mesh(); BUILD.yurt(m); console.log(JSON.stringify(m.v))']))
vertices = [data[j:j+9] for j in range(0,len(data),9)]
attributes = [[row[i:i+3] for row in vertices] for i in [0,3,6]]
positions, normals, colors = attributes
for p,c in zip(positions,colors):
    p[:] = [round(n*.3,7) for n in p]
    c[:] = [round(n**2.2,6) for n in c]
assert all(abs(math.hypot(*n)-1)<.001 for n in normals)
n = len(vertices)
desc = dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],
    meshes=[dict(primitives=[dict(attributes=dict(POSITION=0,NORMAL=1,COLOR_0=2),material=0)])],
    materials=[dict(doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.75))],
    buffers=[dict(byteLength=n*36)],bufferViews=[],accessors=[])
for i,attr in enumerate(attributes):
    desc['bufferViews'].append(dict(buffer=0,byteOffset=i*n*12,byteLength=n*12,target=34962))
    desc['accessors'].append(dict(bufferView=i,componentType=5126,count=n,type='VEC3'))
desc['accessors'][0].update(min=list(map(min,zip(*positions))),max=list(map(max,zip(*positions))))
header=json.dumps(desc).encode()
header+=b' '*(-len(header)%4)
binary=b''.join(struct.pack('<3f',*v) for attr in attributes for v in attr)
out=Path('assets/museum')
(out/'yurt.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(binary),len(header),b'JSON')+
    header+struct.pack('<I4s',len(binary),b'BIN\0')+binary)
def triples(arr):
    return '['+', '.join(str(tuple(round(x,7) for x in p)) for p in arr)+']'
stage=f'''#usda 1.0
(
    defaultPrim = "Yurt"
    metersPerUnit = 1
    upAxis = "Y"
)
def Mesh "Yurt"
{{
    uniform token subdivisionScheme = "none"
    bool doubleSided = true
    int[] faceVertexCounts = {[3]*(n//3)}
    int[] faceVertexIndices = {list(range(n))}
    point3f[] points = {triples(positions)}
    normal3f[] normals = {triples(normals)} (interpolation = "vertex")
    color3f[] primvars:displayColor = {triples(colors)} (interpolation = "vertex")
}}
'''
with zipfile.ZipFile(out/'yurt.usdz','w') as z:
    info=zipfile.ZipInfo('yurt.usda')
    info.extra=struct.pack('<HH',0x1986,21)+bytes(21)
    z.writestr(info,stage)
assert (out/'yurt.usdz').read_bytes()[64:69]==b'#usda'
