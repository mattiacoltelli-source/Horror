#!/usr/bin/env python3
"""Conservative, paired visual difference. Pixel change is not artistic improvement."""
import argparse,html,json,math
from pathlib import Path
from PIL import Image,ImageChops,ImageStat,ImageOps,ImageDraw

def compatible(a,b,ma,mb):
    keys=['catalogVersion','seed']
    if any(ma.get(k)!=mb.get(k) for k in keys):return False,'catalog or seed differs'
    if ma.get('driverHashes')!=mb.get('driverHashes'):return False,'acquisition driver differs'
    if ma['options'].get('profile')!=mb['options'].get('profile'):return False,'profile differs'
    if ma['options'].get('inspectionQuality')!=mb['options'].get('inspectionQuality'):return False,'inspection quality differs'
    if bool(ma['options'].get('reduced'))!=bool(mb['options'].get('reduced')):return False,'motion preference differs'
    if a.get('provenance')=='native-input' or b.get('provenance')=='native-input':return False,'uncontrolled gameplay footage'
    for k in ['buffer','viewport','eventTime','effects','storyFlags']:
        if a.get(k)!=b.get(k):return False,k+' differs'
    for k in ['position']:
        if max(abs(x-y) for x,y in zip(a[k],b[k]))>.01:return False,k+' differs'
    for k in ['yaw','pitch']:
        if abs(a[k]-b[k])>.005:return False,k+' differs'
    ca,cb=a['camera'],b['camera']
    if ca.get('near')!=cb.get('near') or ca.get('far')!=cb.get('far'):return False,'clip planes differ'
    if a.get('effectClocks',{}).keys()!=b.get('effectClocks',{}).keys():return False,'effect clock coverage differs'
    for key,value in a.get('effectClocks',{}).items():
        other=b.get('effectClocks',{}).get(key)
        if (value is None)!=(other is None):return False,'effect clock availability differs: '+key
        if isinstance(value,(int,float)) and isinstance(other,(int,float)) and abs(value-other)>1/60+.00001:return False,'effect clock differs: '+key
    if ca['fov']!=cb['fov'] or abs(ca['aspect']-cb['aspect'])>.0001:return False,'projection differs'
    if max(abs(x-y) for x,y in zip(ca['position']+ca['quaternion'],cb['position']+cb['quaternion']))>.01:return False,'actual camera differs'
    return True,''

def main():
    p=argparse.ArgumentParser();p.add_argument('left',type=Path);p.add_argument('right',type=Path);p.add_argument('--out',type=Path,required=True);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
    ma=json.loads((a.left/'manifest.json').read_text());mb=json.loads((a.right/'manifest.json').read_text());right={f['id']:f for f in mb['frames']};results=[];body=[]
    for left in ma['frames']:
        r=right.get(left['id']);ok,reason=compatible(left,r,ma,mb) if r else (False,'missing candidate shot')
        row={'id':left['id'],'comparable':ok,'reason':reason}
        if ok:
            with Image.open(a.left/left['file']) as li,Image.open(a.right/r['file']) as ri:
                li,ri=li.convert('RGB'),ri.convert('RGB')
                if li.size!=ri.size:row.update(comparable=False,reason='image dimensions differ')
                else:
                    diff=ImageChops.difference(li,ri);stat=ImageStat.Stat(diff);row['meanAbsoluteErrorRGB']=round(sum(stat.mean)/3,5);row['rmsRGB']=round(math.sqrt(sum(x*x for x in stat.rms)/3),5)
                    images=[]
                    for image in [li,ri,ImageOps.autocontrast(diff)]:image.thumbnail((450,500));images.append(image)
                    panel=Image.new('RGB',(1350,540),'#121619');draw=ImageDraw.Draw(panel)
                    for i,(label,image) in enumerate(zip(['BASE','CANDIDATE','DIFFERENCE (contrast enhanced, analysis only)'],images)):
                        panel.paste(image,(i*450,30));draw.text((i*450+5,5),label,fill='white')
                    file=left['id']+'.jpg';panel.save(a.out/file,quality=90);row['file']=file;body.append(f'<h2>{html.escape(left["id"])}</h2><p>MAE {row["meanAbsoluteErrorRGB"]}; pixel differences do not mean better or worse art.</p><img src="{file}">')
        if not row['comparable']:body.append(f'<p>{html.escape(left["id"])}: NON COMPARABILE — {html.escape(row["reason"])}</p>')
        results.append(row)
    for fid in right.keys()-{f['id'] for f in ma['frames']}:results.append({'id':fid,'comparable':False,'reason':'missing baseline shot'})
    (a.out/'comparison.json').write_text(json.dumps({'base':ma['commit'],'candidate':mb['commit'],'results':results},indent=2))
    (a.out/'comparison.html').write_text('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{background:#111;color:#ddd;font:16px system-ui;max-width:1400px;margin:auto;padding:15px}img{max-width:100%}</style><h1>Horror Visual Director — confronto</h1><p>Stesse pose, profilo, risoluzione e stato. Le differenze di pixel non assegnano un voto estetico.</p>'+''.join(body))
    print('Compared',sum(r['comparable'] for r in results),'of',len(results),'shots')
if __name__=='__main__':main()
