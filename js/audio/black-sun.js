// A quiet, steady spatial bed. No heartbeat, whispers, shocks or timed events.
export function createBlackSunAudio(ctx,noise,output,reverb,position){
 const pan=ctx.createPanner(),mix=ctx.createGain(),tone=ctx.createOscillator(),toneGain=ctx.createGain(),air=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),airGain=ctx.createGain();
 pan.panningModel='equalpower';pan.distanceModel='inverse';pan.refDistance=45;pan.rolloffFactor=.65;pan.positionX.value=position[0];pan.positionY.value=position[1];pan.positionZ.value=position[2];
 mix.gain.value=0;mix.connect(pan);pan.connect(output);
 tone.frequency.value=48;toneGain.gain.value=.009;tone.connect(toneGain);toneGain.connect(mix);tone.start();
 air.buffer=noise;air.loop=true;air.playbackRate.value=.5;filter.type='lowpass';filter.frequency.value=130;airGain.gain.value=.004;air.connect(filter);filter.connect(airGain);airGain.connect(mix);air.start();
 mix.gain.setTargetAtTime(.42,ctx.currentTime,.5);let live=true;
 return{update(){},stop(fade=.4){if(!live)return;live=false;mix.gain.cancelScheduledValues(ctx.currentTime);mix.gain.setTargetAtTime(0,ctx.currentTime,Math.max(.01,fade/3));tone.stop(ctx.currentTime+fade+.1);air.stop(ctx.currentTime+fade+.12);air.onended=()=>{for(const n of[pan,mix,tone,toneGain,air,filter,airGain])n.disconnect();};}};
}
