// VERSIONE PERSONALIZZATA: aperta con ?per=<nome> (es. ?per=elisa) cambia nome, genere e dettagli nella trama. Senza il parametro il gioco è identico a quello di tutti.
// Niente si salva e niente va in rete: i dati sono qui dentro, il link serve solo a scegliere il profilo.
// name: nome; hair: aggettivo dei capelli; hairHex: colore dei capelli della sorella (bruciati); joke: riga della nota 1 (battuta leggera); detail: tratto per la nota 2
const PRESETS = {
  elisa: { name: 'Elisa', hair: 'rossi', f: true, hairHex: 0x6a1708, joke: 'capelli rossi. molto carina, annota suor Agnese, e lo sottolinea due volte.', detail: 'quei capelli rossi non sono i suoi', sister: 'quella con i capelli come i suoi' },
  yana: { name: 'Yana', hair: 'biondi', f: true, hairHex: 0x8c7440, joke: 'capelli biondi, occhi azzurri. molto carina, annota suor Agnese. il turno di notte, da allora, lo chiedono tutti.', detail: 'quegli occhi azzurri non sono i suoi', sister: 'quella con i capelli biondi come i suoi',
    lang: 'uk-UA', whisper: ['Яно.', 'Спи, Яно.'], turn: 'Обернись, Яно.', nurse: 'ogni sera le dice «добраніч», buonanotte, come vuole lei.' },   // ucraina: sussurri in ucraino (se il telefono ha la voce), buonanotte nella nota dell\'infermiera
};
PRESETS.alice = { name: 'Alice', f: true, hair: '', hairHex: 0x3a2412, joke: 'molto carina e prosperosa, annota suor Agnese, e lo sottolinea due volte.', detail: 'quella faccia non è la sua', sister: 'quella con la sua stessa faccia' };   // link pulito: ?per=alice (femmina, senza capelli nominati)
PRESETS.rebecca = { name: 'Rebecca', f: true, hair: '', hairHex: 0x14100c, joke: 'molto carina e atletica, annota suor Agnese. in reparto la chiamano Reb, e lo sottolinea due volte.', detail: 'quella faccia non è la sua', sister: 'quella con la sua stessa faccia' };   // link pulito: ?per=rebecca (femmina, capelli scuri, senza nominarli)
PRESETS.laya = { name: 'Laya', f: true, hair: '', hairHex: 0x14100c, joke: 'molto carina e prosperosa, annota suor Agnese, e lo sottolinea due volte.', detail: 'quella faccia non è la sua', sister: 'quella con la sua stessa faccia' };   // link pulito: ?per=laya (femmina; scritte thailandesi nel tunnel)
PRESETS.steve = { name: 'Steve', f: false, hair: '', hairHex: 0x7a4e2a, frase: "F. MERDA", joke: 'elegante anche in reparto, annota suor Agnese.', detail: 'quella faccia non è la sua', sister: 'quella con la sua stessa faccia' };   // link pulito: ?per=steve (maschio, Bologna, 23/4/88, foto col volto bruciato)
PRESETS.tommy = { name: 'Tommy', f: false, hair: '', hairHex: 0x3a2412, joke: 'non si lamenta mai, annota suor Agnese. mangia tutto e chiede solo che la luce resti accesa.', detail: 'quella faccia non è la sua', sister: 'quella con la sua stessa faccia' };   // link pulito: ?per=tommy (maschio, senza capelli nominati)
PRESETS.gabriele = { name: 'Gabriele', f: false, hair: '', hairHex: 0x3a2412, joke: 'non si lamenta mai, annota suor Agnese. mangia tutto e chiede solo che la luce resti accesa.', detail: 'quella faccia non è la sua', sister: 'quella con la sua stessa faccia' };   // link pulito: ?per=gabriele
PRESETS.matilde = { name: 'Matilde', f: true, hair: 'biondi', hairHex: 0x8c7440, joke: 'capelli biondi. molto carina, annota suor Agnese. in reparto la chiamano Mati.', detail: 'quei capelli biondi non sono i suoi', sister: 'quella con i capelli biondi come i suoi', whisper: ['Mati.', 'Mati.'] };
PRESETS.mati = PRESETS.matilde;   // Entrambi i link aprono la stessa versione di Matilde.
// Built only when the hidden picker is opened; aliases share one entry.
export function personalVersions() {
  const seen=new Set(),versions=[];
  for(const [key,profile] of Object.entries(PRESETS)){
    if(seen.has(profile))continue;seen.add(profile);versions.push({key,name:profile.name});
  }
  return versions.sort((a,b)=>a.name.localeCompare(b.name,'it'));
}
const qs = new URLSearchParams(location.search), raw = (qs.get('per') || '').trim(), key = raw.toLowerCase();
// profilo generico: basta il nome (?per=gabriele). Opzionali: &g=m|f (genere, default f), &capelli=biondi|rossi|castani|neri|grigi (default castani) oppure &capelli=no per non nominarli mai
const HAIR = { biondi: 0x8c7440, rossi: 0x6a1708, castani: 0x3a2412, neri: 0x14100c, grigi: 0x777777 };
function generic() {
  const f = (qs.get('g') || 'f').toLowerCase() !== 'm', hk = (qs.get('capelli') || '').toLowerCase(), none = /^(no|nessuno|calvo|calva|senza)$/.test(hk), hair = none ? '' : HAIR[hk] ? hk : 'castani', name = raw.charAt(0).toUpperCase() + raw.slice(1);
  return { name, f, hair, hairHex: HAIR[hair || 'castani'], joke: f ? (hair ? 'capelli ' + hair + '. ' : '') + 'molto carina, annota suor Agnese, e lo sottolinea due volte.' : 'non si lamenta mai, annota suor Agnese. mangia tutto e chiede solo che la luce resti accesa.', detail: 'quella faccia non è la sua', sister: hair ? 'quella con i capelli ' + hair + ' come i suoi' : 'quella con la sua stessa faccia' };
}
export const P = PRESETS[key] || (/^[a-zàèéìòù' -]{2,14}$/i.test(raw) ? generic() : null);
export const PKEY = P ? key : '';
// città: i profili già fatti sono di Bologna; un link può cambiarla con &citta=Nome (il modulo del link normale la chiede). Vuota = nessuna menzione.
const _c = (qs.get('citta') || (PRESETS[key] ? 'Bologna' : '')).trim();
export const CITY = P && /^[A-Za-zÀ-ÖØ-öø-ÿ' -]{2,20}$/.test(_c) ? _c.toLowerCase().replace(/(^|[ '-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase()) : '';   // 'elisa' | 'yana' | altro nome | ''

// data di nascita (g/m/aa): dai profili o da ?nasc=g-m-aa; stringa vuota se non c'e'
const _BD = { steve: '23/4/88', rebecca: '20/6/97', tommy: '1/11/90', gabriele: '31/12/90', elisa: '2/8/90', alice: '5/9/93' }, _qn = /^(\d{1,2})-(\d{1,2})-(\d{2})$/.exec(qs.get('nasc') || '');
export const BDAY = P ? (_qn ? _qn[1] + '/' + _qn[2] + '/' + _qn[3] : (_BD[key] || '')) : '';
// foto con il viso coperto (solo i profili che ne hanno una)
export const PHOTO = { elisa: 'pic_elisa.jpg', alice: 'pic_alice.jpg', rebecca: 'pic_rebecca.jpg', laya: 'pic_laya.jpg', yana: 'pic_yana.jpg', steve: 'pic_steve.jpg', matilde: 'pic_mati_altar_burnt.webp', mati: 'pic_mati_altar_burnt.webp' }[key] || '';
// Stesso altarino per tutti. Nessuna immagine di un'altra persona come ripiego.
export const ALTAR_PHOTO = !P || !PHOTO ? null : key === 'elisa'
  ? { file: 'pic_elisa_altar_burnt.webp', aspect: (0.74 * 0.545 + 0.05) / 0.79, baked: true }
  : key === 'matilde' || key === 'mati' ? { file: PHOTO, aspect: 0.8, baked: true }
  : { file: PHOTO, aspect: { alice: 0.788, rebecca: 0.562, laya: 0.572, yana: 0.741, steve: 0.762 }[key] * 0.93 / 0.946, baked: false };

// sussurro con la voce sintetica del telefono: basso, lento, una o due volte in tutta la partita.
// Se il profilo ha una lingua (es. ucraino) e il telefono ha quella voce, parla in quella lingua; altrimenti dice il nome in italiano (e, per le altre frasi, tace: il testo e' gia' sullo schermo).
function speak(text, lang, fallback) {
  try {
    const s = window.speechSynthesis; if (!s) return; let use = text, lg = lang || 'it-IT';
    if (lang && lang !== 'it-IT') { const has = (s.getVoices() || []).some((v) => (v.lang || '').toLowerCase().startsWith(lang.slice(0, 2).toLowerCase())); if (!has) { if (!fallback) return; use = fallback; lg = 'it-IT'; } }
    const u = new SpeechSynthesisUtterance(use); u.lang = lg; u.volume = 0.5; u.pitch = 0.05; u.rate = 0.5; s.cancel(); s.speak(u);
  } catch (_) {}
}
let whispers = 0;
export function whisperName() {
  if (!P) return; const w = P.whisper ? P.whisper[Math.min(whispers, P.whisper.length - 1)] : P.name; whispers++;
  speak(w, P.lang, P.name);
}
// "girati" sussurrato nella sua lingua (solo se il telefono ha la voce)
export function whisperTurn() { if (P && P.turn) speak(P.turn, P.lang, null); }
export function stopWhispers() { try { window.speechSynthesis?.cancel(); } catch (_) {} }
// Same device speech system as the personal whispers. Story voices never
// enqueue behind another utterance or request a network-only voice.
export function whisperLine(text, speaker) {
  try {
    const s=window.speechSynthesis;if(!s||s.speaking||s.pending)return null;
    const voices=s.getVoices().filter(v=>v.localService&&/^it(?:-|$)/i.test(v.lang||''));
    if(!voices.length)return null; // The complete subtitle remains available offline.
    const u=new SpeechSynthesisUtterance(text);u.voice=voices[speaker==='sister'&&voices.length>1?1:0];u.lang=u.voice.lang;
    u.volume=speaker==='sister'?.28:.34;u.rate=.94;u.pitch=speaker==='sister'?.9:.65;
    let live=true;u.onend=u.onerror=()=>{live=false;};s.speak(u);
    return {stop(){if(!live)return;live=false;try{s.cancel();}catch(_){}}};
  }catch(_){return null;}
}
// Some browsers populate the local voice list asynchronously on first access.
whisperLine.prepare=()=>{try{window.speechSynthesis?.getVoices();}catch(_){}};
// Scheduled by the story's game clock, after the room's protected moments.
const done = new Set();
export function onRoom(name, schedule) {
  const delay = { morgue: 9, warehouse: 21 }[name];
  if (!P || done.has(name) || !delay || !schedule) return;
  schedule(delay, () => { if (done.has(name)) return; done.add(name); whisperName(); });
}
