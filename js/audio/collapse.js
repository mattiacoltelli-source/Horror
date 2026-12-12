// Bounded, owned Web Audio voices. Buffer reuse and gain envelopes avoid
// downloads, repeated decoding and clicks on retry/cancel.
export function createCollapseAudio(ctx,noise,output,reverb,position){
 const owned=new Set(),voices=[],bus=ctx.createGain(),pan=ctx.createPanner();let stopped=false;
 bus.gain.value=.8;pan.panningModel='equalpower';pan.distanceModel='inverse';pan.refDistance=5;pan.rolloffFactor=.45;
 const xyz=position||[0,1,0];pan.positionX.value=xyz[0];pan.positionY.value=xyz[1];pan.positionZ.value=xyz[2];bus.connect(pan);pan.connect(output);
 const bed=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),bedGain=ctx.createGain();bed.buffer=noise;bed.loop=true;bed.playbackRate.value=.63;filter.type='lowpass';filter.frequency.value=170;bedGain.gain.value=.035;bed.connect(filter);filter.connect(bedGain);bedGain.connect(bus);bed.start();owned.add(bed);
 const tones=[67,103].map((f,i)=>{const s=ctx.createOscillator(),g=ctx.createGain();s.frequency.value=f;g.gain.value=i?.012:.018;s.connect(g);g.connect(bus);s.start();owned.add(s);s.onended=()=>{s.disconnect();g.disconnect();owned.delete(s);};return s;});
 bed.onended=()=>{bed.disconnect();filter.disconnect();bedGain.disconnect();owned.delete(bed);};

 return{
  level(value,cosmic=false){if(stopped)return;bedGain.gain.setTargetAtTime(.025+.065*value,ctx.currentTime,.15);filter.frequency.setTargetAtTime(cosmic?125:230,ctx.currentTime,.22);tones[0].frequency.setTargetAtTime(cosmic?51:67,ctx.currentTime,.3);},
  impact(power=.7,metal=false){
   if(stopped||voices.length>=4)return;
   const t=ctx.currentTime,g=ctx.createGain(),f=ctx.createBiquadFilter(),s=ctx.createBufferSource(),low=ctx.createOscillator(),lg=ctx.createGain();
   s.buffer=noise;s.playbackRate.value=metal?.9:.62;f.type='lowpass';f.frequency.value=metal?2600:950;f.Q.value=.7;
   g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.22*power,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+.65);
   s.connect(f);f.connect(g);g.connect(bus);if(reverb)g.connect(reverb);
   low.frequency.setValueAtTime(metal?125:87,t);low.frequency.exponentialRampToValueAtTime(38,t+.32);lg.gain.setValueAtTime(.0001,t);lg.gain.linearRampToValueAtTime(.10*power,t+.012);lg.gain.exponentialRampToValueAtTime(.0001,t+.46);low.connect(lg);lg.connect(bus);
   const v={g,sources:[s,low],done:false};voices.push(v);for(const n of v.sources)owned.add(n);s.start(t,.2,.72);low.start(t);low.stop(t+.5);
   let ended=0;const done=()=>{if(++ended!==2)return;for(const n of[s,f,g,low,lg])n.disconnect();for(const n of v.sources)owned.delete(n);const i=voices.indexOf(v);if(i>=0)voices.splice(i,1);};s.onended=low.onended=done;
  },
  stop(seconds=.18){if(stopped)return;stopped=true;bus.gain.setTargetAtTime(.0001,ctx.currentTime,Math.max(.01,seconds/3));for(const s of owned)try{s.stop(ctx.currentTime+seconds);}catch(_){};setTimeout(()=>{bus.disconnect();pan.disconnect();},Math.ceil(seconds*1000)+100);},
  get voices(){return owned.size;},
 };
}
