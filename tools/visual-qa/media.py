#!/usr/bin/env python3
"""Bounded contact sheets, faithful thumbnails, sampled effect clips and phone report.
No brightness/color corrections; scores must be curated after actually viewing media.
"""
import argparse, base64, hashlib, html, io, json, math, subprocess
from collections import defaultdict
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageStat

def esc(s): return html.escape(str(s), quote=True)
def data_url(p): return 'data:image/jpeg;base64,'+base64.b64encode(p.read_bytes()).decode()
def thumbnail_url(p):
    with Image.open(p) as original:
        image=original.convert('RGB');image.thumbnail((400,400),Image.Resampling.LANCZOS);buffer=io.BytesIO();image.save(buffer,format='JPEG',quality=88)
    return 'data:image/jpeg;base64,'+base64.b64encode(buffer.getvalue()).decode()
def sheets(root, manifest):
    groups=defaultdict(list)
    for frame in manifest['frames']: groups[frame['group']].append(frame)
    directory=root/'sheets';directory.mkdir(exist_ok=True)
    output=[]
    for group, frames in groups.items():
        # Paginate at 20, including gameplay: no enormous unreadable sheet.
        for page in range(math.ceil(len(frames)/20)):
            subset=frames[page*20:(page+1)*20];cols=min(5,len(subset));cw,ch=260,310
            sheet=Image.new('RGB',(cols*cw,math.ceil(len(subset)/cols)*ch),'#111518');draw=ImageDraw.Draw(sheet)
            for i,f in enumerate(subset):
                with Image.open(root/f['file']) as image:
                    # Preserve aspect and exposure. Dark images stay dark.
                    thumb=image.convert('RGB');thumb.thumbnail((cw-8,ch-45),Image.Resampling.LANCZOS)
                    x=(i%cols)*cw+(cw-thumb.width)//2;y=(i//cols)*ch
                    sheet.paste(thumb,(x,y));stat=ImageStat.Stat(image.convert('L'));f['meanLuma']=round(stat.mean[0],2);f['imageSize']=list(image.size)
                draw.text(((i%cols)*cw+5,(i//cols)*ch+ch-40),f['id'],fill='white')
                draw.text(((i%cols)*cw+5,(i//cols)*ch+ch-22),f['label'][:37],fill='#b9c9ce')
            file=f'sheets/{group}-{page+1}.jpg';sheet.save(root/file,quality=88)
            output.append({'group':group,'file':file,'frames':[f['id'] for f in subset]})
    return output

def clips(root,manifest):
    groups=defaultdict(list)
    for f in manifest['frames']:
        if f['mode']=='cinematic':groups[f['group']].append(f)
    output=[]
    for group,frames in groups.items():
        if len(frames)<2:continue
        file=root/'videos'/f'{group}-sampled.mp4';lst=root/'videos'/f'{group}.concat'
        text=[]
        for i,f in enumerate(frames):
            # IDs are controlled; avoid shell interpolation. FFmpeg concat escaping.
            filename=str((root/f['file']).resolve()).replace("'","'\\''")
            duration=max(.04,min(5,(frames[i+1]['eventTime']-f['eventTime']) if i+1<len(frames) else 1))
            text.extend([f"file '{filename}'",f'duration {duration:.6f}'])
        text.append(text[-2]);lst.write_text('\n'.join(text)+'\n')
        proc=subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',str(lst),'-vf','scale=540:1206:force_original_aspect_ratio=decrease,pad=540:1206:(ow-iw)/2:(oh-ih)/2','-fps_mode','vfr','-c:v','libx264','-preset','veryfast','-crf','24','-pix_fmt','yuv420p','-movflags','+faststart',str(file)],capture_output=True,text=True)
        lst.unlink()
        if proc.returncode:output.append({'group':group,'error':proc.stderr[:500]})
        else:output.append({'group':group,'file':str(file.relative_to(root)),'kind':'sampled-sequence','notRealtime':True})
    return output

def validate_review(review,manifest,root=None):
    ids={f['id'] for f in manifest['frames']}
    if review.get('sourceCommit') and review['sourceCommit']!=manifest['commit']:raise ValueError('Historical review belongs to a different commit; observe the new capture before rating it')
    if root:
        frames={f['id']:f for f in manifest['frames']}
        for fid,digest in review.get('evidenceHashes',{}).items():
            if fid not in frames or hashlib.sha256((root/frames[fid]['file']).read_bytes()).hexdigest()!=digest:raise ValueError('Review evidence image changed: '+fid)
    for item in review.get('ratings',[])+review.get('environments',[])+review.get('effects',[]):
        for fid in item.get('evidence',[]):
            if fid not in ids:raise ValueError('Unknown rating evidence '+fid)
    for finding in review.get('findings',[]):
        if finding.get('basis')=='observed' and not finding.get('evidence'):raise ValueError('Observed finding needs evidence')
        for fid in finding.get('evidence',[]):
            if fid not in ids:raise ValueError('Unknown evidence frame '+fid)
    for item in review.get('ratings',[])+review.get('environments',[])+review.get('effects',[]):
        value=item.get('score')
        if value is not None and (isinstance(value,bool) or not 1<=value<=100):raise ValueError('Invalid score')
    if review.get('overall') is not None and not 1<=review['overall']<=100:raise ValueError('Invalid overall score')

def report(root,manifest,review):
    validate_review(review,manifest,root)
    frames={f['id']:f for f in manifest['frames']};groups=defaultdict(list)
    cited={fid for finding in review.get('findings',[]) for fid in finding.get('evidence',[])}
    for sheet in manifest['sheets']:groups[sheet['group']].append(sheet)
    score=review.get('overall');parts=['<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Horror Visual Director</title><style>body{margin:0;background:#0b0e11;color:#e3e7e9;font:16px/1.55 system-ui}main{max-width:1100px;margin:auto;padding:20px}h1{font-size:clamp(28px,6vw,48px)}h2{margin-top:42px}a{color:#9bc6e0;overflow-wrap:anywhere}img{max-width:100%;height:auto}figure{margin:12px 0;background:#151b20;padding:10px;border-radius:8px}table{border-collapse:collapse;width:100%;font-size:14px}td,th{padding:9px;text-align:left;border-bottom:1px solid #384049}small,.muted{color:#a7b3bd}summary,button{cursor:pointer}details{margin:15px 0;border:1px solid #39454c;padding:12px;border-radius:8px}.score{font-size:60px;color:#c9c1a8}.card{padding:18px;background:#171d22;border-left:3px solid #d09163;margin:15px 0}code{overflow-wrap:anywhere}nav{display:flex;gap:15px;flex-wrap:wrap}.scroll{overflow-x:auto}.tag{font-size:12px;border:1px solid #6b7479;padding:3px 6px}video{max-width:100%;max-height:70vh}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}@media(max-width:500px){main{padding:12px}td,th{padding:6px;font-size:12px}}</style><main><h1>Horror Visual Director</h1>']
    parts.append(f'<p>NON GIRARTI · revisione visiva · commit <code>{esc(manifest["commit"][:12])}</code></p><nav><a href="#review">Valutazione</a><a href="#findings">Problemi e priorità</a><a href="#media">Evidenze</a><a href="#method">Metodo e limiti</a></nav>')
    parts.append(f'<section id="review"><div class="score">{score if score else "—"}<small>/100</small></div><p>{esc(review.get("summary","Acquisizione disponibile. Valutazione artistica ancora da compilare dopo osservazione delle immagini."))}</p><p class="tag">{esc(review.get("reviewStatus","NON ANCORA OSSERVATO — nessun voto automatico"))}</p>')
    parts.append('<style>.hero{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.hero img{width:100%;height:220px;object-fit:contain;background:#10151a}.hero figure{margin:0}.hero figcaption{font-size:12px;overflow-wrap:anywhere}@media(min-width:850px){.hero{grid-template-columns:repeat(4,minmax(0,1fr))}}</style><div class="hero">')
    for fid in review.get('heroFrames',['art-tunnel-arco','cine-mirror-12','cine-bend-08','cine-melt-wide-settled']):
        if fid in frames:
            f=frames[fid];parts.append(f'<figure><a href="#{fid}"><img src="{thumbnail_url(root/f["file"])}" alt="{esc(f["label"])}"></a><figcaption>{esc(fid)}</figcaption></figure>')
    parts.append('</div>')
    for title,key in [('Criteri artistici','ratings'),('Ambienti','environments'),('Effetti speciali','effects')]:
        parts.append(f'<details {"open" if key=="ratings" else ""}><summary>{title}</summary><table><tr><th>Elemento</th><th>Voto</th><th>Motivo / limite</th></tr>')
        for item in review.get(key,[]):
            links=' '.join(f'<a href="#{esc(fid)}">{esc(fid)}</a>' for fid in item.get('evidence',[]))
            parts.append(f'<tr><td>{esc(item["name"])}</td><td>{esc(item.get("score") if item.get("score") is not None else "N/V")}</td><td>{esc(item.get("reason",""))}<br>{links}</td></tr>')
        parts.append('</table></details>')
    parts.append('<h3>Da preservare</h3><ul>'+''.join('<li>'+esc(line)+'</li>' for line in review.get('positives',[]))+'</ul></section><section id="findings"><h2>Problemi osservati e ipotesi</h2>')
    for f in review.get('findings',[]):
        parts.append(f'<article class="card"><span class="tag">{esc(f["basis"])} · {esc(f.get("priority",""))}</span><h3>{esc(f["title"])}</h3><p>{esc(f["description"])}</p><p><strong>Proposta:</strong> {esc(f["proposal"])}</p><p>Difficoltà: {esc(f.get("difficulty",""))} · Prestazioni: {esc(f.get("performance",""))}</p>')
        for fid in f.get('evidence',[]):
            frame=frames[fid];environment=frame.get('environment') or {'space':'spazio cosmico','planet':'pianeta','crowd':'sala della folla','dawn':'epilogo'}.get(frame.get('event'),frame['room']);parts.append(f'<p><a href="#{esc(fid)}">{esc(fid)}</a> · {esc(environment)} · giocatore {esc([round(v,2) for v in frame["position"]])} · camera {esc([round(v,2) for v in frame["camera"]["position"]])} · evento {esc(frame.get("eventTime","—"))} s</p>')
        parts.append('</article>')
    if review.get('top10'):
        parts.append('<h2>Dieci interventi con il miglior rapporto resa / costo</h2><ol>')
        for item in review['top10']:parts.append(f'<li>{esc(item)}</li>')
        parts.append('</ol>')
    parts.append('</section><section id="media"><h2>Contact sheet e panoramiche</h2><p>Immagini senza correzioni di luminosità. Le panoramiche sono mosaici di viste, non stitching continuo a 360°. Apri gli originali per giudicare materiali e contorni. I filmati Playwright sono muti.</p>')
    for group,items in groups.items():
        parts.append(f'<details><summary>{esc(group)} · {sum(len(s["frames"]) for s in items)} fotogrammi</summary>')
        for sheet in items:parts.append(f'<figure><a href="{esc(sheet["file"])}"><img loading="lazy" src="{data_url(root/sheet["file"])}" alt="{esc(group)}"></a><figcaption>{esc(sheet["file"])}</figcaption></figure>')
        for fid in [fid for sheet in items for fid in sheet['frames']]:
            f=frames[fid];source=data_url(root/f['file']) if fid in cited else esc(f['file'])
            parts.append(f'<details id="{esc(fid)}"><summary>{esc(fid)} · {esc(f["label"])}</summary><a href="{esc(f["file"])}"><img loading="lazy" src="{source}" alt="{esc(f["label"])}"></a><pre>{esc(json.dumps({k:f.get(k) for k in ["position","yaw","pitch","camera","buffer","eventTime","effectClocks","wallTime","effects","provenance"]},ensure_ascii=False,indent=2))}</pre></details>')
        for clip in manifest.get('clips',[]):
            if clip.get('group')==group and clip.get('file'):parts.append(f'<p>Sequenza campionata: tempi simulati, non registrazione continua.</p><video controls preload="none" src="{esc(clip["file"])}"></video>')
        parts.append('</details>')
    parts.append('<h3>Registrazioni continue</h3>')
    for video in manifest['videos']:parts.append(f'<p><a href="{esc(video["file"])}">{esc(video["mode"])} · WebM originale, muto {"(ispezione preparata)" if video["staged"] else "(comandi reali)"}</a></p>')
    parts.append('</section><section id="method"><h2>Metodo, copertura e limiti</h2><ul>')
    for line in manifest['limitations']+review.get('limitations',[]):parts.append(f'<li>{esc(line)}</li>')
    parts.append('</ul><h3>Osservazione effettuata</h3><p>'+esc(review.get('observationMethod','Nessuna osservazione dichiarata.'))+'</p>')
    for extra in review.get('supplementaryEvidence',[]):
        file=(root/extra['file']).resolve()
        if root.resolve() not in file.parents:raise ValueError('Supplementary evidence must be inside the report directory')
        if extra.get('sha256') and hashlib.sha256(file.read_bytes()).hexdigest()!=extra['sha256']:raise ValueError('Supplementary evidence image changed')
        parts.append(f'<figure><img loading="lazy" src="{data_url(file)}" alt="{esc(extra["title"])}"><figcaption><strong>{esc(extra["title"])}</strong> · {esc(extra["caption"])}</figcaption></figure>')
    parts.append(f'<p>{len(frames)} fotogrammi · seed {manifest["seed"]} · Chromium {esc(manifest.get("browser",""))}. I voti esprimono un giudizio artistico, non una misura oggettiva né una previsione delle prestazioni Android.</p><h3>Esito delle acquisizioni</h3><pre>{esc(json.dumps(manifest["tours"],ensure_ascii=False,indent=2))}</pre><h3>Errori rilevati</h3><pre>{esc(json.dumps(manifest["errors"],ensure_ascii=False,indent=2))}</pre><p><a href="manifest.json">Manifest completo</a> · <a href="review.json">Valutazione strutturata</a></p></section></main>')
    parts.append('<script>function reveal(){let n=document.getElementById(decodeURIComponent(location.hash.slice(1)));if(!n)return;let p=n;while(p){if(p.tagName==="DETAILS")p.open=true;p=p.parentElement;}requestAnimationFrame(()=>n.scrollIntoView());}addEventListener("hashchange",reveal);reveal();</script></html>')
    (root/'index.html').write_text(''.join(parts));(root/'review.json').write_text(json.dumps(review,ensure_ascii=False,indent=2))

def main():
    ap=argparse.ArgumentParser();ap.add_argument('directory',type=Path);ap.add_argument('--review',type=Path);ap.add_argument('--no-clips',action='store_true');args=ap.parse_args()
    root=args.directory.resolve();manifest=json.loads((root/'manifest.json').read_text());review=json.loads(args.review.read_text()) if args.review else {}
    manifest['sheets']=sheets(root,manifest)
    if not args.no_clips:manifest['clips']=clips(root,manifest)
    manifest['observedByHumanOrAgent']=bool(review.get('reviewedFrames'))
    (root/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2));report(root,manifest,review)
    print(f'Report {root/"index.html"}: {len(manifest["frames"])} frames, {len(manifest["sheets"])} sheets')
if __name__=='__main__':main()
