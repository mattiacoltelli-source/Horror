// Laya-only art trial. Reuse the shipped encounter, stamp, 128 instances and
// fixed grate; change only the cloud shader and the eye's visual envelope.
// The normal encounter module stays byte-identical for every other profile.
const smooth=(x,a,b)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};

export function refineLayaDrain(drain) {
  if(drain.variant==='laya-flow-1')return drain;
  const cloud=drain.group.getObjectByName('fumo-istanzato'),eyes=drain.group.getObjectByName('occhi-nel-fumo');
  if(!cloud||!eyes)throw Error('Laya smoke: unsupported encounter layout');
  const material=cloud.material,uniforms=material.uniforms,reduced=uniforms.uMotion.value===0;
  material.vertexShader=`attribute vec3 aTarget, aOrigin; attribute float aRadius, aAlpha, aPhase;
    uniform float uTime, uForm, uDissolve, uMotion; varying vec2 vUv; varying float vAlpha;
    #include <fog_pars_vertex>
    void main() {
      float rise=smoothstep(0.0,1.0,uForm),height=clamp(aTarget.y/2.1,0.0,1.0);
      vec3 p=mix(aOrigin,aTarget,rise);
      // Independent, low-frequency curls: no shared whole-body sway or pulse.
      // The centre of each wisp stays in world space while the small quad turns.
      float curl=sin(aTarget.y*3.1-uTime*.63+aPhase);
      float eddy=sin(uTime*.37+aPhase*1.7);
      p.x+=(curl*.075+eddy*.035)*rise*uMotion;
      p.y+=(sin(uTime*.39+aPhase)*.026+sin(uTime*.17+aPhase*1.9)*.018)*rise*uMotion;
      p.z+=cos(aTarget.y*2.1-uTime*.49+aPhase*.7)*.055*rise*uMotion;
      // Uneven erosion starts around the upper outline and shoulders. Every
      // wisp reaches zero alpha at the original encounter's completion time.
      float edge=clamp(abs(aTarget.x)/.6,0.0,1.0);
      float delay=clamp(.035+aPhase*.022-height*.075-edge*.025,0.0,.17);
      float spread=smoothstep(0.0,1.0,clamp((uDissolve-delay)/(1.0-delay),0.0,1.0));
      p.x+=spread*(sin(aPhase*1.7)*.14+curl*.18)*(1.0+height*.4)*uMotion;
      p.y+=spread*(.14+height*.16+.055*sin(aPhase))*uMotion;
      p.z+=spread*cos(aPhase*1.3)*.22*uMotion;
      float scale=mix(.035,aRadius,rise);
      float density=.67+.09*sin(uTime*.45+aPhase*1.7+aTarget.y*2.2);
      vAlpha=aAlpha*smoothstep(0.0,.18,uForm)*density*pow(1.0-spread,1.55);
      vUv=uv;
      // Different rates, slight elongation and expanding wisps during breakup.
      float spin=(aPhase-3.14159)*.16+uTime*(.045+.03*sin(aPhase))*uMotion;
      vec2 quad=position.xy*vec2(1.0+spread*.85,1.0+spread*.4)*scale;
      float cs=cos(spin),sn=sin(spin);
      vec4 mvPosition=modelViewMatrix*vec4(p,1.0);
      mvPosition.xy+=mat2(cs,-sn,sn,cs)*quad;
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`;
  material.needsUpdate=true;
  const loss={value:0},originalCompile=eyes.material.onBeforeCompile;
  eyes.material.onBeforeCompile=function(shader,renderer){
    originalCompile.call(this,shader,renderer);shader.uniforms.uLayaEyeLoss=loss;
    shader.fragmentShader='uniform float uLayaEyeLoss;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float leftLoss=smoothstep(.26,.64,uLayaEyeLoss);
      float rightLoss=smoothstep(.33,.72,uLayaEyeLoss);
      diffuseColor.a*=1.0-mix(leftLoss,rightLoss,step(.5,vMapUv.x));`);
  };
  eyes.material.customProgramCacheKey=()=> 'drain-laya-eye-flow-1';
  eyes.material.needsUpdate=true;
  eyes.material.userData.layaEyeLoss=loss;
  const update=drain.update;let eyeAge=0;
  drain.update=dt=>{
    const rising=drain.state==='wait'||drain.state==='rising';
    update(dt);
    if(!drain.group.visible)return;
    // Keep the delayed eye reveal, including a frame that finishes the rise.
    if(drain.formed===1&&!rising)eyeAge+=dt;
    const face=smooth(eyeAge,.15,.75),time=uniforms.uTime.value;
    const breathe=reduced?.7:.56+.16*Math.sin(time*.83);
    eyes.position.set(.08,1.91,0);
    eyes.material.opacity=face*breathe*(1-smooth(drain.dissolved,.18,.95));
    loss.value=drain.dissolved;
  };
  drain.variant='laya-flow-1';
  return drain;
}
