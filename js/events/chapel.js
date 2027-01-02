// Every version's final destination. The reversible visit is retained for
// inspection tools; normal gameplay enters once, after Agnese's final attack.
import { wingBeat } from '../audio/wing-audio.js';
import * as THREE from 'three';
import { createChapelAscent } from './chapel-ascent.js';
import { createChapelCinema } from './chapel-cinema.js';
import { createChapelView, CHAPEL, CHAPEL_PRACTICAL_LIGHTS } from '../world/impossible-chapel.js';

export const CHAPEL_DOOR={x:-1.68,y:1.04,z:-487.5};
export const CHAPEL_FINAL_SIGIL=CHAPEL.sigil;
export function createImpossibleChapel(options){return createChapelVisit({...options,vortex:!!options.vortex&&!options.reduced,view:createChapelView({mats:options.mats,reduced:options.reduced,planetSky:options.planetSky,winged:!options.demon,lowQuality:!!globalThis.__lowQ})});}

export function createChapelVisit({view,scene,camera,player,lights,audio,story,prepare,renderer,controls,actBtn,fade,subtitle,stopVoices=()=>{},getCellar=()=>null,soleLight,reduced=false,vortex=false,demon=false}){
  const C={...view,state:'idle',near:false,occupied:false,requestStart:false,time:0,finale:false},direction=new THREE.Vector3(),position=new THREE.Vector3(),baseFov=camera.fov;
  const hemi=scene.children.find(o=>o.isHemisphereLight),lookTarget=new THREE.Vector3(CHAPEL_DOOR.x,CHAPEL_DOOR.y,CHAPEL_DOOR.z);
  const cuePosition=[0,24,-861];
  let cinemaWait=0,cinemaDone=false;
  let age=0,cooldown=0,snapshot=null,committed=false,prepared=null,rumble=null,rumbleDone=false,conclude=null;
  let solarAudio=null,solarLight=null;
  const stopSun=()=>{solarAudio?.stop();solarAudio=null;C.monument?.candles.setLevel(1);if(soleLight&&solarLight){soleLight.position.copy(solarLight.position);soleLight.color.copy(solarLight.color);soleLight.intensity=solarLight.intensity;soleLight.distance=solarLight.distance;soleLight.decay=solarLight.decay;solarLight=null;}};
  scene.add(C.group);
  // Sigillo proibito: dito/mouse sul disco accendono le onde e il rito; un tocco che parte sul disco non muove la camera. Fuori dalla visita e in pausa e' inerte.
  const seal=C.monument?.seal;
  // Sogno: dentro il fumo del sigillo il conto alla rovescia si ferma (e con lui le candele); fuori riparte. Anche la cinematica futura puo' tenerlo fermo con C.holdTimer('nome',true).
  C.holds=new Set();C.holdTimer=(name,on=true)=>{on?C.holds.add(name):C.holds.delete(name);};
  const timerHeld=()=>C.holds.size>0||cinemaWait>0||(!!seal?.inSpot&&!vortexStarted&&!C.sealComplete);
  if(seal){seal.surface.watch(renderer);seal.attach({domElement:renderer.domElement,camera,listenOn:window,enabled:()=>C.occupied&&C.state==='inside'&&!story?.busy()&&document.getElementById('pause')?.classList.contains('hidden')!==false});
    seal.events.addEventListener('ritual:complete',e=>{C.sealComplete=true;C.sealEvent=e.detail;if(C.state==='inside'&&!cinemaDone)cinemaWait=1.2;});}
  // Vortice di fumo con le anime: si forma nella navata, ti avvolge e ti dice di andare al centro, dove c'e' ASCENDI. Nella versione Alice al suo posto c'e' il demone delle colonne (column-demon.js, stessa interfaccia): il vortice non viene nemmeno caricato.
  let ratioPeak=0;let V=null,glow=null,vortexStarted=false,vAudio=null,vPhase='',vOpen=false;
  const vortexReady=vortex?import(demon?'./column-demon.js':'./smoke-vortex.js').then(m=>{
    V=demon?m.createColumnDemon({scene:C.group,columns:view.columns,sun:view.monument.sun.group.position.toArray(),audio,low:!!globalThis.__lowQ}):m.createSmokeVortex({scene:C.group,lowQuality:!!globalThis.__lowQ,palette:'abisso',size:2,params:{rotK:3}});V.setSigil(CHAPEL_FINAL_SIGIL[0],0,CHAPEL_FINAL_SIGIL[2]);
    const cv=document.createElement('canvas');cv.width=cv.height=128;const g=cv.getContext('2d'),gr=g.createRadialGradient(64,64,6,64,64,62);gr.addColorStop(0,'rgba(255,255,255,.55)');gr.addColorStop(.55,'rgba(255,255,255,.22)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);
    glow=new THREE.Mesh(new THREE.PlaneGeometry(4.2,4.2),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv),color:0xd89a52,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
    glow.rotation.x=-Math.PI/2;glow.position.set(CHAPEL_FINAL_SIGIL[0],.04,CHAPEL_FINAL_SIGIL[2]);glow.visible=false;glow.name='alone-sigillo';C.group.add(glow);return V;
  }).catch(()=>null):null;
  // Conto alla rovescia (con il vortice): 30 secondi, le candele della cappella si consumano; quando l'ultima si spegne arrivano. Fino ad allora ASCENDI non c'e'.
  const COUNT=30,COUNT_AT=2.5,NARRATION=[[1.2,'le candele sono contate.'],[5.6,'quando l’ultima si spegne,\narrivano i sedici.'],[11.5,'non andare via.\naspetta.'],[18,'«non girarti»:\nte lo dissi io, quella notte.']];
  let countEl=null,lastBeat=-1,swelled=false;
  const countText=left=>{const n=Math.min(COUNT,Math.ceil(left));return '0:'+String(Math.max(0,n)).padStart(2,'0');};
  const ensureCount=()=>{if(countEl)return countEl;countEl=document.createElement('div');countEl.id='chapel-count';countEl.setAttribute('aria-hidden','true');
    countEl.style.cssText='position:fixed;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 7%);text-align:center;z-index:4;pointer-events:none;font:500 15px Georgia,serif;letter-spacing:.5em;text-indent:.5em;color:#e0c898;opacity:0;transition:opacity 1.6s,color .8s;text-shadow:0 0 10px #000,0 0 22px rgba(0,0,0,.9)';
    document.body.appendChild(countEl);return countEl;};
  const hideCount=()=>{if(countEl)countEl.style.opacity=0;};
  const canAscend=()=>!V||V.phase==='release'||V.phase==='done';
  // Ogni candela si spegne per conto suo (ordine casuale, ultima esattamente allo scadere), con qualche guizzo prima di morire; le lampade vicine calano con loro.
  let cdI=null;const ss=(x,y,v)=>{const t=Math.min(1,Math.max(0,(v-x)/(y-x)));return t*t*(3-2*t);};
  const candleInit=()=>{
    const cd=C.monument?.candles;if(!cd||cdI)return cdI;const aL=cd.flames.geometry.attributes.candleLight,aG=cd.glows.geometry.attributes.glowPower,N=Math.max(1,cd.flames.count|0);
    const rank=[...Array(N).keys()];let sd=9173;for(let i=N-1;i>0;i--){sd=(Math.imul(sd,1664525)+1013904223)>>>0;const j=sd%(i+1);[rank[i],rank[j]]=[rank[j],rank[i]];}
    return cdI={N,aL,aG,bL:Float32Array.from(aL.array),bG:Float32Array.from(aG.array),rank};
  };
  const candleReset=()=>{if(!cdI)return;cdI.aL.array.set(cdI.bL);cdI.aG.array.set(cdI.bG);cdI.aL.needsUpdate=cdI.aG.needsUpdate=true;};
  const candleLevel=()=>{
    const cd=C.monument?.candles;if(!V||!C.finale||!cd)return;const I=candleInit();if(!I)return;
    const t=C.time;let sum=0;
    for(let i=0;i<I.N;i++){
      const T=COUNT_AT+COUNT*(I.rank[i]+1)/I.N;let f=vortexStarted?0:1-.5*ss(T-1.4,T,t);   // durante il conto alla rovescia le candele calano ma non si spengono: restano zone illuminate
      if(f>0&&f<1)f*=Math.max(0,.62+.38*Math.sin(t*47+i*3.1));
      I.aL.array[i]=I.bL[i]*f;I.aG.array[i]=I.bG[i]*f;sum+=f;
    }
    I.aL.needsUpdate=I.aG.needsUpdate=true;
    const mean=sum/I.N,lv=vortexStarted?.12+.5*V.sigGlow:.12+.88*mean;
    cd.setLevel(lv);
    for(const lamp of lights.lamps){lamp.mode='ext';lamp.ext=Math.max(.1,vortexStarted?.1+.4*V.sigGlow:.1+.9*mean);}
  };
  const countdownStep=()=>{
    if(!V||!C.finale||vortexStarted)return;
    const el=demon?null:ensureCount(),t=C.time,   // con il demone il tempo scorre ma non si vede nessun cronometro
      left=COUNT_AT+COUNT-t;
    if(!demon&&t>COUNT_AT-.8){el.textContent=countText(left);el.style.opacity=left>0?(left<6?.7:.38):0;el.style.color=C.held?'#9db3c9':left<6?'#e0845c':'#e0c898';}
    let text='';for(const [t0,line] of NARRATION)if(t>=t0&&t<t0+3.8)text=line;
    if(text){plain();subtitle.textContent=text;subtitle.style.whiteSpace='pre-line';subtitle.style.opacity=1;}else if(subtitle.dataset.cd==='1')subtitle.style.opacity=0;
    subtitle.dataset.cd=text?'1':'0';
    if(left<6&&!swelled){swelled=true;audio.swell?.(6,.6);}
    if(left<5.2&&left>0){const b=Math.floor(left);if(b!==lastBeat){lastBeat=b;audio.heartbeat?.(.35+.12*(5-b));}}
    if(left<=0){V.reset(camera);vortexStarted=true;vPhase='';vOpen=false;vAudio?.stop(.5);vAudio=audio.vortex?.()||null;hideCount();subtitle.style.opacity=0;subtitle.dataset.cd='0';subtitle.style.whiteSpace='';}
  };
  // telefono in sofferenza = il gioco ha gia' abbassato la risoluzione rispetto alla migliore vista finora: fumo con meno particelle e buco nero con passi di calcolo piu' lunghi
  const perfStep=()=>{
    const prNow=renderer.getPixelRatio?.()??1;ratioPeak=Math.max(ratioPeak,prNow);const ratioRel=prNow/ratioPeak;
    const k=globalThis.__lowQ?.5:ratioRel>=.88?1:ratioRel>=.68?.7:.5;
    C.monument?.sun?.lens?.setDetail?.(k);return k;
  };
  const vortexStep=(dt)=>{
    if(!V||!vortexStarted)return;
    const k=perfStep();
    V.update(dt,camera);
    V.setDetail?.(k);
    if(vAudio){vAudio.update(V.snd);
      if(V.phase!==vPhase){vPhase=V.phase;if(vPhase==='engulf'||vPhase==='release')vAudio.hit(vPhase);if(vPhase==='done'){vAudio.stop(3);vAudio=null;}}
      if(V.eyesOpen&&!vOpen){vOpen=true;vAudio.hit('open');}}
    if(scene.fog?.isFogExp2)scene.fog.density=.0065+V.fogBoost*.3;
    if(glow){glow.material.opacity=.9*V.sigGlow;glow.visible=V.sigGlow>.01;}
    if(V.lineK>.01){plain();subtitle.textContent=V.line;subtitle.style.opacity=V.lineK.toFixed(2);}else if(V.line===''&&subtitle.style.opacity!=='0')subtitle.style.opacity=0;
  };
  const ascent=C.ascent=createChapelAscent({view:C,scene,camera,player,controls,audio,fade,soleLight,reduced,onCross:stopSun});
  const onSigil=()=>Math.hypot(player.pos.x-CHAPEL_FINAL_SIGIL[0],player.pos.z-CHAPEL_FINAL_SIGIL[2])<1.45&&Math.abs(player.pos.y-CHAPEL_FINAL_SIGIL[1])<.5;
  const prompt=value=>{if(value===C.near)return;const owned=C.near;C.near=value;if(value){actBtn.textContent=C.finale?'ASCENDI':'APRI';actBtn.classList.remove('hidden');}else if(owned)actBtn.classList.add('hidden');};
  Object.defineProperty(C,'vortexObj',{get:()=>V});
  C.prepare=()=>prepared??=(async()=>{await Promise.all([C.ready,ascent.ready]);if(vortexReady){const v=await vortexReady;await v?.prepare(renderer,camera,{compile:false});}cinema.show(true);try{await prepare?.({roots:[C.group,ascent.realm,C.monument?.angel.group,C.monument?.angel.smoke,...(C.monument?.fracture.root.children||[])]});}finally{cinema.park();}await C.monument?.fracture.prepare(renderer,camera);C.prepared=true;})();
  C.invalidate=()=>{prepared=null;C.prepared=false;};
  const facing=(target,range,dot)=>{direction.copy(target).sub(player.pos);const distance=direction.length();return distance<range&&distance>.03&&direction.multiplyScalar(1/distance).dot(player.forward)>dot;};
  const plain=()=>subtitle.classList.remove('urgent','note');   // le scritte della cappella hanno il look comune (come quelle dell'universo), non quello grande di suor Agnese
  const hideCaption=()=>{subtitle.style.opacity=0;};
  // Cinematica del sigillo: dopo il rito si esce dal corpo, si vede la cappella da fuori come un buco nero e si ripiomba giu'. Il conto alla rovescia resta fermo per tutta la durata.
  const cinema=C.cinema=createChapelCinema({view:C,scene,camera,player,controls,audio,hemi,subtitle,reduced,plain,low:!!globalThis.__lowQ});
  const startCinema=()=>{
    if(C.state!=='inside'||vortexStarted||cinemaDone||story?.busy()||reduced)return;
    cinemaDone=true;prompt(false);hideCount();subtitle.style.opacity=0;C.state='cinema';C.holdTimer('cinema',true);
    if(!cinema.start(()=>{C.holdTimer('cinema',false);C.state='inside';}))C.state='inside',C.holdTimer('cinema',false);
  };
  const save=()=>({
    roots:scene.children.filter(o=>!o.isLight&&o!==camera&&o!==C.group).map(root=>({root,visible:root.visible})),
    pos:player.pos.clone(),yaw:player.yaw,pitch:player.pitch,box:player.box,move:player.constrainMove,frozen:player.frozen,
    fov:camera.fov,far:camera.far,fog:scene.fog,background:scene.background?.isColor?scene.background.clone():scene.background,
    hemi:hemi?{color:hemi.color.clone(),ground:hemi.groundColor.clone(),intensity:hemi.intensity}:null,
    lamps:lights.lamps.slice(),override:lights.override,mapPoint:lights.mapPoint,caption:subtitle.style.opacity,
  });
  const inside=()=>{
    for(const entry of snapshot.roots)entry.root.visible=false;
    C.monument?.sun?.lens?.setDetail?.(1);
    C.group.visible=true;scene.fog=new THREE.FogExp2(0x05070c,.0065);
    // Keep broad surfaces in darkness; existing candles provide local warm
    // pools at the entrance and altar. Still only the original two point lights.
    // Thirteen percent more ambient fill over the previous .825 reveals stone
    // detail, preserving candle emission and sky brightness. Restore on exit.
    lights.grade({fog:0x05070c,hemi:[0xc1ccdf,0x77705e,.825*1.13*1.9]});
    lights.setLamps(CHAPEL_PRACTICAL_LIGHTS,10,0xffa45d);lights.override=null;lights.mapPoint=null;
    for(const lamp of lights.lamps){lamp.mode='steady';lamp.dip=0;}
    player.pos.set(.1,1.62,-802.8);player.yaw=0;player.pitch=C.finale?.28:.10;player.box=C.bounds;player.speedNow=0;
    player.constrainMove=(x,z)=>C.move(x,z,player.pos);camera.fov=68;camera.far=240;camera.updateProjectionMatrix();
    C.time=0;C.holds?.clear();cinemaWait=0;cinemaDone=false;C.sealComplete=false;rumbleDone=false;C.resetArt?.();candleReset();V?.clear?.();vortexStarted=false;lastBeat=-1;swelled=false;hideCount();if(glow)glow.visible=false;
    const sun=C.monument?.sun;if(sun){solarAudio=audio.blackSun?.(sun.group.position.toArray());if(soleLight){solarLight={position:soleLight.position.clone(),color:soleLight.color.clone(),intensity:soleLight.intensity,distance:soleLight.distance,decay:soleLight.decay};soleLight.position.copy(sun.group.position);soleLight.color.setHex(0xffcf9a);soleLight.intensity=65;soleLight.distance=95;soleLight.decay=2;}}
  };
  const restore=()=>{
    stopSun();
    C.group.visible=false;
    // The seamless cellar exit retires its preview on a wall-clock timer.
    // Returning from the annex must never resurrect that departed room.
    const retired=getCellar();
    for(const entry of snapshot.roots)entry.root.visible=entry.visible&&!(retired?.gone&&entry.root===retired.group);
    player.pos.copy(snapshot.pos);player.yaw=snapshot.yaw;player.pitch=snapshot.pitch;player.box=snapshot.box;player.constrainMove=snapshot.move;player.speedNow=0;
    camera.fov=snapshot.fov;camera.far=snapshot.far;camera.updateProjectionMatrix();scene.fog=snapshot.fog;scene.background=snapshot.background;
    if(hemi&&snapshot.hemi){hemi.color.copy(snapshot.hemi.color);hemi.groundColor.copy(snapshot.hemi.ground);hemi.intensity=snapshot.hemi.intensity;}
    lights.setLamps(snapshot.lamps.map(l=>[l.x,l.y,l.z]),2.1,0xcfeadc);
    snapshot.lamps.forEach((lamp,i)=>Object.assign(lights.lamps[i],lamp));lights.override=snapshot.override;lights.mapPoint=snapshot.mapPoint;
    subtitle.style.opacity=snapshot.caption;audio.duck?.(1,1.2);
  };
  C.enter=(direct=false)=>{
    if(C.occupied||story?.busy()||!C.prepared)return false;
    snapshot=save();if(direct){snapshot.pos.set(-.6,1.62,CHAPEL_DOOR.z);snapshot.yaw=-Math.PI/2;snapshot.pitch=0;}
    prompt(false);C.state='entering';C.occupied=true;age=direct?.45:0;committed=false;player.frozen=true;
    audio.stopMotif?.();stopVoices();audio.duck?.(.32,.5);hideCaption();fade.style.transition='none';fade.style.opacity=direct?1:0;return true;
  };
  C.enterFinale=onConclude=>{
    if(!C.enter(true))return false;
    C.finale=true;conclude=onConclude;return true;
  };
  C.exit=()=>{
    if(C.state!=='inside'||C.finale)return false;
    prompt(false);C.state='leaving';age=0;committed=false;player.frozen=true;rumble?.stop?.();rumble=null;stopSun();audio.duck?.(.2,.4);return true;
  };
  C.cancel=()=>{
    cinemaWait=0;cinema.cancel();ascent.cancel();hideCount();candleReset();vAudio?.stop(1.2);vAudio=null;V?.clear?.();vortexStarted=false;if(glow)glow.visible=false;if(V)V.group.visible=true;stopSun();
    if(C.occupied){C.group.visible=false;player.constrainMove=snapshot?.move;player.frozen=false;camera.fov=baseFov;camera.updateProjectionMatrix();hideCaption();}
    rumble?.stop?.();rumble=null;prompt(false);C.state='idle';C.occupied=false;C.requestStart=false;C.finale=false;conclude=null;snapshot=null;
  };
  C.watchParent=(dt,enabled)=>{
    if(C.occupied)return;
    cooldown=Math.max(0,cooldown-Math.max(0,dt));
    if(C.requestStart&&enabled&&!story?.busy()&&C.prepared){C.requestStart=false;C.enter(true);return;}
    prompt(enabled&&!story?.busy()&&cooldown===0&&!player.frozen&&facing(lookTarget,2.1,.55));
  };
  C.act=()=>{
    if(C.occupied){
      if(C.state!=='inside')return;
      if(C.finale){
        if(C.near&&!player.frozen&&onSigil()){
          prompt(false);C.state='ascending';rumble?.stop?.();rumble=null;vAudio?.stop(2.5);vAudio=null;V?.swallow?.();
          ascent.start(()=>{C.state='complete';conclude?.();});
        }
      }else if(facing(position.set(...CHAPEL.entry),2.1,.5))C.exit();
    }
    else if(C.near&&cooldown===0&&facing(lookTarget,2.1,.55))C.enter();
  };
  C.update=(dt,time)=>{
    if(!C.occupied||!(dt>0)||!Number.isFinite(dt))return;
    if(story?.busy()){C.cancel();return;}
    if(C.monument?.angel)C.monument.angel.onBeat??=(power,at)=>wingBeat(audio,power,at,camera);
    C.monument?.angel?.setHidden(C.state==='cinema'||C.state==='ascending');   // dall'alto e durante l'ascesa il muro si sfalda: la figura svanisce
    V?.setHidden?.(C.state==='cinema');if(C.state==='cinema'){cinema.update(dt);if(C.group.visible)C.updateView?.(dt,time,camera);return;}
    if(C.state==='ascending'){if(!V?.line)hideCaption();vortexStep(dt);if(!V)perfStep();ascent.update(dt);if(C.group.visible)C.updateView?.(dt,time,camera);return;}
    age+=dt;
    if(C.state==='entering'||C.state==='leaving'){
      hideCaption();fade.style.opacity=age<.45?Math.min(1,age/.45):age<.60?1:Math.max(0,1-(age-.60)/.65);
      if(age>=.45&&!committed){committed=true;if(C.state==='entering')inside();else restore();}
      if(age>=1.25){const returning=C.state==='leaving';player.frozen=returning?snapshot.frozen:false;fade.style.opacity=0;C.state=returning?'idle':'inside';if(returning){subtitle.style.opacity=snapshot.caption;C.occupied=false;snapshot=null;cooldown=.8;}else audio.duck?.(.68,1.2);}
    }else if(C.state==='inside'){
      if(cinemaWait>0){cinemaWait-=dt;if(cinemaWait<=0)startCinema();if(C.state==='cinema')return;}
      seal?.setViewer(player.pos,player.forward);C.held=timerHeld();if(!C.held)C.time+=dt;countdownStep();if(V?.lurk&&C.finale&&!vortexStarted)V.lurk(dt,camera,COUNT_AT+COUNT-C.time);vortexStep(dt);if(vortexStarted)C.monument?.angel?.ascend?.(camera);prompt(!player.frozen&&(C.finale?(onSigil()&&canAscend()):facing(position.set(...CHAPEL.entry),2.1,.5)));
      // One quiet positional cue; never a loop or a delayed room callback.
      if(!rumbleDone&&C.time>12&&player.pos.z<-838){rumbleDone=true;rumble=audio.ambientCue?.('vent',cuePosition);}
    }
    if(C.group.visible){
      C.updateView?.(C.state==='inside'?dt:0,time,camera);if(C.state==='inside')candleLevel();
      const sun=C.monument?.sun;if(sun&&C.state==='inside'){
        if(soleLight&&solarLight)soleLight.intensity=65*sun.state.radiance;
        solarAudio?.update();
      }
    }
  };
  // Keep the geometry's update separate from the visit state machine.
  C.updateView=view.update;
  return C;
}
