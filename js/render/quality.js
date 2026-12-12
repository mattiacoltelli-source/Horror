export const QUALITY = {
  high: { pr: 1.5, aa: true, an: 4 },
  mid: { pr: 1.15, aa: false, an: 2 },
  low: { pr: 0.8, aa: false, an: 1 },
};

export function chooseQuality(saved, { touch = false, memory = 0, cores = 0 } = {}) {
  if (Object.hasOwn(QUALITY, saved)) return saved;
  return touch || (memory > 0 && memory <= 4) || (cores > 0 && cores <= 4) ? 'mid' : 'high';
}

// Usa il tempo reale dei frame, separato dal passo limitato delle collisioni.
// Una finestra evita di abbassare la qualita' per un singolo scatto isolato.
export function createAdaptiveResolution(initial, minimum = 0.7) {
  const ceiling=initial,floor=Math.min(minimum,initial);
  let ratio=initial,seconds=0,slowAtFloor=0,trimmed=false,fastSeconds=0,sinceResize=99,last=null;
  const samples=[];
  const reset=()=>{seconds=0;samples.length=0;slowAtFloor=0;fastSeconds=0;};
  return {
    reset,
    get stats(){return{ratio,ceiling,minimum:floor,trimmed,...last};},
    sample(elapsed) {
      if (!Number.isFinite(elapsed) || elapsed <= 0 || elapsed > 1) { reset(); return null; }
      seconds+=elapsed;sinceResize+=elapsed;samples.push(elapsed);
      if(seconds<1.5||samples.length<6)return null;
      const duration=seconds,fps=samples.length/duration,ordered=[...samples].sort((a,b)=>a-b),p95=ordered[Math.floor((ordered.length-1)*.95)],slowFraction=samples.filter(t=>t>1/40).length/samples.length;
      last={fps,p95Ms:p95*1000,slowFraction};seconds=0;samples.length=0;
      // Isolated CPU/GC stalls do not justify making every frame less sharp.
      const sustained=fps<38&&slowFraction>=.30||fps<28&&slowFraction>=.12;
      if(sustained&&ratio>floor){
        ratio=Math.max(floor,Math.round((ratio-(fps<24?.20:.15))*100)/100);
        slowAtFloor=fastSeconds=sinceResize=0;return{ratio,reason:'sustained-slowdown'};
      }
      slowAtFloor = sustained&&fps<28&&ratio<=floor?slowAtFloor+duration:0;
      if (!trimmed && slowAtFloor >= 3) { trimmed = true; return { trim: true }; }
      // Recovery is deliberately much slower and smaller than degradation.
      // Never exceed the user's chosen preset or the device's initial ratio.
      fastSeconds=fps>55&&p95<1/45?fastSeconds+duration:0;
      if(ratio<ceiling&&fastSeconds>=12&&sinceResize>=8){ratio=Math.min(ceiling,Math.round((ratio+.05)*100)/100);fastSeconds=sinceResize=0;return{ratio,reason:'stable-recovery'};}
      return null;
    },
  };
}
