// Four short, contextual voices on the existing subtitle track. No backlog:
// leaving the scene or entering a scare cancels the voice and its remaining text.
import { COSMIC_DIALOGUE } from './narrative-copy.js';

export function createCosmicDialogue({audio,say,speak}) {
  if(!say.dialogue)return {update(){},get active(){return false;}};
  const heard=new Set();let current=null,age=0,fractureUntil=-1,active=null,part=0,voice=null,token=null;
  const stop=()=>{voice?.stop();voice=null;if(token)say.cancelDialogue(token);token=null;active=null;};
  const valid=(id,s)=>{
    if(s.ended||s.story?.busy()||s.space?.active||s.dawn?.active||s.scare?.active)return false;
    const room=s.story?.current();
    if(id==='portal')return room==='tunnel'&&s.sideFold?.state==='explore'&&s.sideFold.group?.visible;
    if(id==='fracture')return room==='ward'&&!s.ward?.crossed&&(s.ward?.bend?.state==='run'||(s.ward?.bend?.state==='done'&&age<=fractureUntil))&&s.ward?.state!=='beat';
    if(id==='bridge')return room==='warehouse'&&s.wh?.state==='walk'&&(s.wh?.bridge?.state==='open'||s.wh?.afterBridgeQuiet);
    if(id==='sister')return room==='warehouse'&&s.wh?.state==='walk'&&s.wh.sec!==1&&!s.combat?.active&&
      s.wh?.sorella?.presence?.variant==='laya-sister-1'&&s.wh.sorella.state==='show'&&
      ['recognize','reach'].includes(s.wh.sorella.presence.phase);
    return room==='tower'&&!s.flags?.bladeEnding&&(!s.tower?.opened||(s.combat?.active&&s.combat.state==='fight'&&!s.combat.fin&&s.combat.turnedOnce));
  };
  const play=()=>{
    const text=COSMIC_DIALOGUE[active][part],ms=Math.max(3200,text.split(/\s+/).length*410+700);
    token=say.dialogue(text,ms,complete=>{voice?.stop();voice=null;token=null;if(complete)part++;else active=null;});
    if(!token)return false;
    audio.stopMotif?.();voice=speak?.(text,active==='fracture'||active==='agnese'?'agnese':'sister')||null;
    return true;
  };
  return {
    get active(){return !!active;},
    heard:cue=>heard.has(cue),
    update(dt,s){
      const room=s.story?.current();if(room!==current){stop();current=room;age=0;fractureUntil=-1;}age+=Math.max(0,dt);
      if(room==='ward'&&s.ward?.bend?.state==='run')fractureUntil=age+3;
      if(s.paused)return;
      if(active){
        if(!valid(active,s)){stop();return;}
        if(!token){if(part<COSMIC_DIALOGUE[active].length)play();else active=null;}
        return;
      }
      if(s.ended||s.story?.busy()||s.space?.active||s.dawn?.active||s.scare?.active||globalThis.speechSynthesis?.speaking||globalThis.speechSynthesis?.pending)return;
      let id=null;
      if(room==='tunnel'&&s.sideFold?.state==='explore'&&s.sideFold.t>2.2&&(s.sideFold.departurePending||s.sideFold.t>5))id='portal';
      if(room==='ward'&&s.ward?.bend?.t>5.5&&s.ward?.state!=='beat')id='fracture';
      if(room==='warehouse'&&((s.wh?.bridge?.state==='open'&&s.wh.bridge.time>1.8)||(s.wh?.afterBridgeQuiet&&s.wh.bridge?.done)))id='bridge';
      if(room==='warehouse'&&s.wh?.sorella?.recognizedAt>=0&&s.wh.sorella.t-s.wh.sorella.recognizedAt>.7&&valid('sister',s))id='sister';
      if(room==='tower'&&!s.flags?.bladeEnding&&((age>10.5&&age<30&&!s.tower?.opened)||(s.combat?.active&&s.combat.turnedOnce&&s.combat.t<4)))id='agnese';
      if(!id||heard.has(id)||!valid(id,s))return;
      active=id;part=0;if(play())heard.add(id);else active=null;
    },
  };
}
