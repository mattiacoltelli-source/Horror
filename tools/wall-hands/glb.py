import json,struct,numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};N={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(f):
    b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);bn=b[28+n:]
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0);c=N[a['type']];return np.frombuffer(bn,CT[a['componentType']],a['count']*c,o).reshape(a['count'],c).copy()
    p=j['meshes'][0]['primitives'][0];d={k:acc(v) for k,v in p['attributes'].items()};s=j['skins'][0]
    d['I']=acc(p['indices']).reshape(-1,3).astype(int);d['names']=[j['nodes'][k]['name'] for k in s['joints']];ib=acc(s['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
    d['bind']=np.linalg.inv(ib);d['parent']={};ix={k:i for i,k in enumerate(s['joints'])}
    for k,nd in enumerate(j['nodes']):
        for c in nd.get('children',[]):
            if c in ix:d['parent'][ix[c]]=ix.get(k,-1)
    return d
