import { ESCAPE_STAGES, ESCAPE_INDEX, escapeRate } from './hybrid-escape-state.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const seconds=stage=>(stage.duration+(stage.action?.2:0))/escapeRate(stage);
const harmonic=(a,b)=>a*b>0?2*a*b/(a+b):0;

// Monotone cubic travel preserves the authored route. Matching tangents carry
// motion through stage boundaries; short button windows never move an endpoint.
function span(from,to,velocity,endVelocity,duration){
 const distance=to-from,limit=3*Math.abs(distance)/duration,sign=Math.sign(distance);
 return{from,to,duration,a:sign*clamp(sign*velocity,0,limit)*duration,b:sign*clamp(sign*endVelocity,0,limit)*duration};
}
function sampleSpan(s,time,out,key,velocity){
 const u=clamp(time/s.duration,0,1),u2=u*u,u3=u2*u;
 out[key]=(2*u3-3*u2+1)*s.from+(u3-2*u2+u)*s.a+(-2*u3+3*u2)*s.to+(u3-u2)*s.b;
 velocity[key]=time>=s.duration? s.b/s.duration:((6*u2-6*u)*s.from+(3*u2-4*u+1)*s.a+(-6*u2+6*u)*s.to+(3*u2-2*u)*s.b)/s.duration;
}

export function createEscapeMotion({z0,eye=1.62}){
 const velocity={x:0,y:0,z:0};let active=null,xSpan,zSpan,ySpan,duration=1;
 const motion={velocity,speed:0,
  reset(){active=null;velocity.x=velocity.y=velocity.z=motion.speed=0;},
  enter(stage,position){
   active=stage;duration=seconds(stage);
   const next=ESCAPE_STAGES[ESCAPE_INDEX[stage.id]+1],endX=stage.lane??0,endZ=z0-stage.z;
   const nextZ=next?((z0-next.z)-endZ)/seconds(next):0;
   const nextX=next?((next.lane??0)-endX)/seconds(next):0;
   // The dodge must establish its safe lane before reaching the structural
   // joint. A longer .76 authored-second slide softens the rapid lane change
   // while retaining clearance at both existing collision thresholds.
   const lateral=stage.id==='past-left-debris'||stage.id==='past-right-debris';
   const lateralSeconds=lateral?Math.min(duration,.76/escapeRate(stage)):duration;
   xSpan=span(position.x,endX,velocity.x,harmonic((endX-position.x)/lateralSeconds,nextX),lateralSeconds);
   zSpan=span(position.z,endZ,velocity.z,harmonic((endZ-position.z)/duration,nextZ),duration);
   // Remain fully crouched while passing the beam, then rise during the next
   // approach. A sine jump had a nonzero landing velocity and a visible snap.
   const crouch=stage.id==='under-beam',height=crouch?eye-.56:eye;
   const settle=crouch?Math.min(.15,duration*.42):Math.min(.42,duration);
   ySpan=span(position.y,height,velocity.y,0,settle);
  },
  sample(stage,elapsed,position){
   if(active!==stage)motion.enter(stage,position);
   const time=elapsed/escapeRate(stage),u=clamp(time/duration,0,1);
   sampleSpan(xSpan,time,position,'x',velocity);
   sampleSpan(zSpan,time,position,'z',velocity);
   sampleSpan(ySpan,time,position,'y',velocity);
   if(stage.height){position.y+=stage.height*16*u*u*(1-u)*(1-u);velocity.y+=stage.height*32*u*(1-u)*(1-2*u)/duration;}
   motion.speed=Math.hypot(velocity.x,velocity.z);return motion;
  },
 };
 return motion;
}
