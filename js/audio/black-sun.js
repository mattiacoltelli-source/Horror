// Bounded procedural spatial bed: three oscillators and one filtered noise loop.
// Every transient stops/disconnects; the returned owner stops the entire graph.
export function createBlackSunAudio(ctx,noise,output,reverb,position){
 const pan=ctx.createPanner(),mix=ctx.createGain(),body=ctx.createGain(),whispers=ctx.createGain(),filter=ctx.createBiquadFilter();
 pan.panningModel='equalpower';pan.distanceModel='inverse';pan.refDistance=45;pan.rolloffFactor=.65;pan.positionX.value=position[0];pan.positionY.value=position[1];pan.positionZ.value=position[2];
 mix.gain.value=0;mix.connect(pan);pan.connect(output);const send=ctx.createGain();send.gain.value=.32;pan.connect(send);send.connect(reverb);
 body.gain.value=.045;body.connect(mix);const oscillators=[28,43.2,86.5].map((f,i)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=f;g.gain.value=i===2?.35:.6;o.connect(g);g.connect(body);o.start();return{o,g};});
 const hiss=ctx.createBufferSource();hiss.buffer=noise;hiss.loop=true;hiss.playbackRate.value=.41;filter.type='bandpass';filter.frequency.value=620;filter.Q.value=1.8;whispers.gain.value=.009;hiss.connect(filter);filter.connect(whispers);whispers.connect(mix);hiss.start();
 let live=true,last=-1;const transient=new Set();
 function oneShot(wave){
  if(!live)return;const t=ctx.currentTime,g=ctx.createGain(),s=ctx.createBufferSource(),f=ctx.createBiquadFilter();s.buffer=noise;f.type=wave?'lowpass':'bandpass';f.frequency.setValueAtTime(wave?330:1900,t);f.frequency.exponentialRampToValueAtTime(wave?55:400,t+(wave?2.4:.35));f.Q.value=wave?.7:1.4;
  const duration=wave?3.2:.38;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(wave?.18:.025,t+(wave?.16:.015));g.gain.exponentialRampToValueAtTime(.0001,t+duration);s.connect(f);f.connect(g);g.connect(mix);s.start(t,0,duration);
  let o=null,og=null;if(wave){o=ctx.createOscillator();og=ctx.createGain();o.frequency.setValueAtTime(88,t);o.frequency.exponentialRampToValueAtTime(25,t+2.7);og.gain.setValueAtTime(.15,t);og.gain.exponentialRampToValueAtTime(.0001,t+3);o.connect(og);og.connect(mix);o.start(t);o.stop(t+3.1);}
  const stop=()=>{try{s.stop();o?.stop();}catch(_){}};transient.add(stop);s.onended=()=>{transient.delete(stop);for(const n of[s,f,g,o,og])n?.disconnect();};
 }
 return{
  update(near,beat,judgement,time){if(!live||ctx.currentTime-last<.09)return;last=ctx.currentTime;const t=ctx.currentTime;mix.gain.setTargetAtTime(.44+near*.5,t,.2);body.gain.setTargetAtTime(.028+near*.018+beat*.013+judgement*.035,t,.12);whispers.gain.setTargetAtTime((.004+near*.008)*(1+.25*Math.sin(time*.23)),t,.35);filter.frequency.setTargetAtTime(510+130*Math.sin(time*.19),t,.4);},
  judgement(){oneShot(true);},discharge(){oneShot(false);},
  stop(fade=.35){if(!live)return;live=false;mix.gain.cancelScheduledValues(ctx.currentTime);mix.gain.setTargetAtTime(0,ctx.currentTime,Math.max(.01,fade/3));for(const{o}of oscillators)try{o.stop(ctx.currentTime+fade+.1);}catch(_){}try{hiss.stop(ctx.currentTime+fade+.12);}catch(_){}for(const stop of transient)stop();transient.clear();hiss.onended=()=>{for(const n of[pan,mix,body,whispers,filter,send,hiss,...oscillators.flatMap(({o,g})=>[o,g])])n.disconnect();};}
 };
}
