// Read-only adapters for shipped state machines. No effect is created or driven.
export const ROOMS = ['tunnel','hall','cellar','ward','morgue','warehouse','tower','planet','space','epilogue','unknown','chapel'];
export const ROOM_LABELS = ['Tunnel','Sala della folla','Cantina / cripta','Reparto','Obitorio','Magazzino','Torre','Pianeta esterno','Caduta cosmica','Epilogo','Sconosciuto','Cappella impossibile'];
export const EVENTS = [
 ['glass','Sagoma dietro il vetro'],['smoke','Presenza dalla grata'],['crowd','Folla'],['crowd-fog','Foschia della folla'],
 ['cosmic-door','Portale e pianeta del tunnel'],['cosmic-fire','Lava e falò'],['mirror','Specchio impossibile'],['steam','Scritta nel vapore'],
 ['crypt-fractures','Fratture della cripta'],['space-fall','Caduta nello spazio'],['bend','Corridoio deformato'],['morgue-melt','Colatura dell’obitorio'],
 ['morgue-fire','Fiamme e braci dell’obitorio'],['abyss','Ponte sull’abisso'],['nebula','Presenza nella nebulosa'],['sister','Apparizione della sorella'],
 ['agnese','Suor Agnese visibile'],['combat','Confronto con Agnese'],['final-scare','Jumpscare finale'],['epilogue','Epilogo'],
 ['transition','Transizione tra ambienti'],['preparation','Preparazione della scena'],['cellar-apparition','Apparizioni della cantina'],
 ['spotlight','Apparizione nel faro'],['chair','Sedia della torre in movimento'],['tower-door','Porta finale'],['blade','Finale alternativo'],
 ['portal-window','Finestra cosmica della cantina'],['chapel','Cappella impossibile']
];
const planetStates=new Set(['explore','flicker','dark','exit']),glassIdle=new Set(['idle','done']),smokeIdle=new Set(['wait','gone']),sisterStates=new Set(['show','fade','gap','dash']);
const flag=(mask,id,on)=>on?mask|(1<<id):mask;
const roomIds = new Map(ROOMS.map((name,i)=>[name,i]));
export const eventNames = mask => EVENTS.filter((_,i)=>mask & (1<<i)).map(e=>e[0]);
export function readContext(s,out) {
 let room=s.story?.current() || 'tunnel',mask=0;
 const c=s.cellar,w=s.wh,t=s.tower,f=s.sideFold,smoke=s.drainPresence,scare=s.scare,space=s.space;
 const hall=!!(s.hall?.active&&s.hall.group?.visible);
 const planet=!!(f?.enabled&&f.group?.visible&&planetStates.has(f.state));
 if(hall)room='hall';if(planet)room='planet';if(space?.active)room='space';if(s.dawn?.active)room='epilogue';
 const chapel=s.chapel||s.ward?.chapel;if(chapel?.occupied&&chapel.group?.visible)room='chapel';
 const cellar=!!(c?.group?.visible&&!c.gone&&!space?.active),mirrorRoom=cellar&&(s.player?.pos?.x??0)<=4.2,warehouse=!!(w?.group?.visible&&!w.gone),tower=!!(t?.group?.visible&&!t.preview);
 mask=flag(mask,0,room==='tunnel'&&s.glassEvent?.state&&!glassIdle.has(s.glassEvent.state));
 mask=flag(mask,1,smoke?.group?.visible&&!smokeIdle.has(smoke.state));mask=flag(mask,2,hall);mask=flag(mask,3,hall&&s.hall.fog?.mesh?.visible);
 mask=flag(mask,4,planet);mask=flag(mask,5,planet&&f.landscape?.lava?.fire?.flames?.visible);mask=flag(mask,6,mirrorRoom&&c.dbg?.mv);
 mask=flag(mask,7,mirrorRoom&&c.wr&&!c.clean);mask=flag(mask,8,cellar&&c.cryptFissures?.group?.visible);mask=flag(mask,9,space?.active);
 mask=flag(mask,10,room==='ward'&&s.ward?.group?.visible&&!s.ward.preview&&!s.ward.crossed&&s.ward.bend?.state==='run'&&s.ward.bend.active);
 const seep=s.morgue?.seep,morgue=!!s.morgue?.group?.visible;
 mask=flag(mask,11,morgue&&seep?.active);mask=flag(mask,12,morgue&&seep?.fire?.flames?.visible&&seep.fire.flames.material.uniforms.uLevel.value>0);
 const bridge=w?.bridge;mask=flag(mask,13,warehouse&&bridge&&!bridge.done&&bridge.state!=='idle');mask=flag(mask,14,warehouse&&bridge&&!bridge.done&&bridge.group?.userData.presence?.mesh?.visible&&bridge.group.userData.universe?.visible!==false);
 mask=flag(mask,15,warehouse&&w.sorella&&sisterStates.has(w.sorella.state));
 mask=flag(mask,16,s.combat?.active&&s.combat.mon?.visible||scare?.active&&!scare.done&&scare.ent?.visible);
 mask=flag(mask,17,s.combat?.active);mask=flag(mask,18,scare?.active&&!scare.done&&!s.dawn?.active||s.dawn?.active&&!s.dawn.ended&&s.dawn.said>=5);
 const nextRoom=roomIds.get(room)??10,changedRoom=out.room!==undefined&&out.room!==nextRoom;
 mask=flag(mask,19,s.dawn?.active&&!s.dawn.ended);mask=flag(mask,20,s.story?.busy()||changedRoom);mask=flag(mask,21,s.story?.preparing?.());
 mask=flag(mask,22,mirrorRoom&&(c.holdNarration||c.dbg?.runT>=0||c.gl>=0&&c.gl<.9));mask=flag(mask,23,warehouse&&w.sec===1);
 mask=flag(mask,24,tower&&t.chMove);mask=flag(mask,25,tower&&t.opened);mask=flag(mask,26,tower&&t.blade?.active);
 mask=flag(mask,27,cellar&&(c.portal?.open&&c.portal.u>.05||c.dive));
 mask=flag(mask,28,room==='chapel');
 out.room=nextRoom;out.mask=mask>>>0;out.phase=s.story?.busy()||s.story?.preparing?.()||changedRoom||(chapel?.occupied&&chapel.state!=='inside')?1:0;
 out.entering=!!s.entering;out.started=!!s.started;out.ended=!!s.ended;out.paused=!!s.paused;
 out.x=s.player?.pos?.x??null;out.y=s.player?.pos?.y??null;out.z=s.player?.pos?.z??null;
 out.quality=s.quality||null;out.trimmed=!!s.trimmed;return out;
}
