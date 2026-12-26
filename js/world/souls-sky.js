// IL MARE DELLE ANIME, il cielo: nebulosa quasi nera dalla tavola, buco nero disegnato dallo shader (nitido, con la luce che gli si piega attorno) sopra l'asse della porta.
import * as THREE from 'three';
import { SOULS_GLSL } from './souls-ground.js';

export const HOLE = new THREE.Vector3(Math.cos(.47), Math.sin(.47), .02).normalize(), HOLE_R = .098;
export function createSoulsSky({ map, U, low }) {
  map.wrapS = THREE.MirroredRepeatWrapping; map.wrapT = THREE.ClampToEdgeWrapping; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
  const material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: true, depthWrite: false, fog: false, uniforms: { ...U, uTex: { value: map }, uBrightness: { value: 1 }, uHole: { value: HOLE } },
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.999999;}',
    fragmentShader: `varying vec3 vD;uniform sampler2D uTex;uniform float uBrightness;uniform vec3 uHole;${SOULS_GLSL}
      vec3 nebula(vec3 d){float az=atan(d.z,d.x),el=asin(clamp(d.y,-1.,1.));vec2 q=vec2(az/2.6+.394,(el-.47)/1.12+.66);vec3 c=texture2D(uTex,q).rgb;c*=c;return c*smoothstep(1.02,.80,q.y)*smoothstep(-.02,.2,q.y);}
      void main(){vec3 d=normalize(vD);float r=acos(clamp(dot(d,uHole),-1.,1.));const float R=${HOLE_R.toFixed(3)};
        vec3 side=normalize(d-uHole*dot(d,uHole)+1e-6),b=normalize(uHole*cos(r-R*R*.85/max(r,R))+side*sin(r-R*R*.85/max(r,R)));   // lente: la nebulosa si piega attorno al disco
        vec3 c=nebula(b);c=max(vec3(0.),c-.020)*.62;c*=.55+c*4.5;float disc=smoothstep(-.02,.012,(r-R)/R);
        float x=(r-R)/R;
        if(x<2.4){vec3 e1=normalize(cross(uHole,vec3(0.,1.,0.))),e2=cross(e1,uHole);float a=atan(dot(side,e2),dot(side,e1)),t=uTime*.035;
          float w=sNoise(vec2(a*2.2+x*2.6-t*2.,x*3.+t))*.6+sNoise(vec2(a*5.1+x*5.-t*3.,x*7.-t))*.4,seam=smoothstep(3.14,2.5,abs(a));w=mix(.5,w,seam);
          float lit=.62+.38*sin(a*1.+.7),ring=exp(-pow(max(x,0.)/.035,2.))*step(0.,x)+.42*exp(-max(x,0.)/.16)*step(0.,x),wisp=pow(w,2.6)*exp(-max(x,0.)*1.9)*smoothstep(0.,.10,x)*smoothstep(2.4,1.6,x);
          c+=(vec3(.86,.90,1.)*ring*.85+vec3(.42,.46,.62)*wisp*.62)*lit;}
        c=(c+hazeColor(d))*disc;gl_FragColor=vec4(c*uBrightness+dither(gl_FragCoord.xy),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(48, low ? 16 : 24, low ? 10 : 12), material); dome.name = 'cosmo-cielo-portale'; dome.renderOrder = 1;   // dopo terra e pietre, alla distanza massima: si calcola solo il cielo che si vede davvero
  dome.frustumCulled = false; return dome;
}
