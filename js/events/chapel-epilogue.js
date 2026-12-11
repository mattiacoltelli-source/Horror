// Same ending interface as the legacy outdoor epilogue, with no second sky,
// resources or timers. The already prepared chapel owns movement and the fade.
export function createChapelEpilogue({chapel,story,camera,player,audio,lights,instab,onStart,finish}){
  const D={active:false,ended:false,text:'',kind:'chapel',get t(){return chapel.time;}};
  D.start=text=>{
    if(D.active)return false;
    if(!chapel.enterFinale(()=>{if(D.ended)return;D.ended=true;finish(D.text,true);}))return false;
    D.active=true;D.ended=false;D.text=text||'';
    onStart?.();story.silence();story.seamless('chapel');
    camera.children.forEach(o=>{if(o.isPoints)o.visible=false;});
    player.speedMul=player.lookMul=1;player.speedNow=0;player.frozen=true;
    lights.setTorch(false);lights.override=0;instab.hide();audio.unmute?.();
    return true;
  };
  D.update=()=>{if(D.active&&!chapel.occupied)D.active=false;};
  return D;
}
