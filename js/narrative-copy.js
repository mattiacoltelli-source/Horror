// La storia in breve (tutta in docs/narrative-cohesion.md): sotto l'ospedale c'e' la Bocca. Chiama per nome con la voce di chi hai perso;
// chi si gira viene riconosciuto e preso. I sedici si sono girati, Agnese fa la guardia, «non girarti» lo diceva la sorella.
// The register remains a witness, never an explanation of the hospital.
// Personal details share the same story and never borrow another person's photo.
import { P, PKEY, CITY, PACMAN_STORY } from './personal.js';

const o = P?.f === false || !P ? 'o' : 'a';
const N = P?.name || 'paziente n. 17';
const SIG = '— suor Agnese';
export const ROOM_LINES = {
  tunnel: ['registro notturno, 3 novembre. cartella 17.', 'nuovo ingresso: ' + N + '.', 'le suole sono pulite. i vestiti sanno di fumo.', 'dalla grata il fumo chiama per nome, ogni notte alla stessa ora.', 'regola di reparto: non girarsi.', SIG],
  hall: PACMAN_STORY
    ? ['all’appello mancavano in sedici.', 'a ogni nome si accendevano degli occhi.', 'la bocca sul muro del tunnel non l’ho disegnata io.', 'si apre quando ha fame.', SIG]   // Alice: annuncia il Pac-Man da disegnare
    : ['all’appello mancavano in sedici.', 'ho letto ugualmente i nomi.', 'dietro la porta nessuno ha risposto.', 'a ogni nome si accendevano degli occhi.', SIG],
  cellar: ['ho sostituito il vetro. l’impronta è tornata.', 'nello specchio si guarda dietro senza girarsi.', 'è così che ha preso i primi.', SIG],
  ward: ['incendio in casa, prima del ricovero.', 'sua sorella non è uscita.', 'continua a chiedere di prepararle un letto.', 'di notte, dal corridoio, risponde una voce identica.', SIG],
  morgue: ['due vie. sulla pianta, una sola uscita.', 'in fondo a quella rossa li ho contati dalle mani: sedici.', 'cantano ancora. non lasciano passare.', 'dietro l’altra ho sentito il suo respiro.', SIG],
  warehouse: ['il secondo incendio è stato appiccato qui,', 'per chiudere quello che c’è sotto.', 'il cancello era chiuso da dentro.', 'nel verbale ho lasciato vuoto il nome.', SIG],
  tower: ['«Ti ho tirat' + o + ' fuori dal fuoco.', 'Ho scritto “guasto elettrico”. Non lo era.', 'Quella notte si sono girati in sedici. Tu no.', 'Non so più se proteggo te, o gli altri da te.»', SIG],
};

// The same clues on physical walls in every version. Names and the existing
// Ukrainian passages remain personal; the core story never changes by profile.
const name = P?.name.toUpperCase();
// Restore only the original blood messages; papers/dialogue retain the revised story.
export const WALL_TEXT = {
  t1: name ? name + ',\nMORIRAI QUI' : 'MORIRAI\nQUI',
  t3: name ? 'NON È LA TUA\nFACCIA, ' + name : 'NON È LA TUA\nFACCIA',
  c2: name ? name + ',\nGIRATI' : 'DIETRO\nDI TE',
  h: name ? 'TI STAVANO\nASPETTANDO,\n' + name : 'TI STAVANO\nASPETTANDO',
  o: name ? name + ',\nQUI TI HANNO ' + (P.f === false ? 'LEGATO' : 'LEGATA') : 'QUI TI HANNO\nLEGATO',
  m: name ? "NON C'È VIA\nD'USCITA, " + name : "NON C'È\nUSCITA",
  w4: name ? 'NON SEI ' + (P.f === false ? 'SOLO' : 'SOLA') + ',\n' + name : 'NON SEI\nSOLO',
};
if(PKEY==='yana'){
  WALL_TEXT.c2='ОБЕРНИСЬ,\nЯНО';
  WALL_TEXT.h='ТЕБЕ\nЧЕКАЛИ,\nЯНО';
  WALL_TEXT.m='НЕМАЄ\nВИХОДУ, ЯНО';
}

// Reading stays on the existing game clock and never freezes exploration.
// Longer personalized papers get enough time without an unbounded text queue.
export function noteReadingMs(text,minimum=7000){
  return Math.max(minimum,Math.min(18000,1200+String(text).trim().split(/\s+/).length*280));
}

// Keep the old cellar paper's ID so existing checkpoints still recognize it.
export const MIRROR_NOTE_ID = 1;
const nickname = PKEY === 'mati' || PKEY === 'matilde' ? 'Mati' : PKEY === 'rebecca' ? 'Reb' : '';
const noteHeading = [N, nickname && '«' + nickname + '» in reparto', CITY].filter(Boolean).join(' · ');
export const NOTE_TEXT = {
  [MIRROR_NOTE_ID]: [
    P && noteHeading,
    'ricorda il fumo, ma non il primo allarme.',
    'della porta dice soltanto: «era già chiusa».',
    'quando disegno la serratura, indica il lato della chiave.',
    'dice che di là c’era sua sorella. poi si corregge: la sua voce.',
    P?.nurse,
    SIG,
  ].filter(Boolean).join('\n'),
};

const address = P ? ', ' + P.name : '';
export const COSMIC_DIALOGUE = {
  portal: ['Quelli laggiù si sono girati. Tu non farlo.'],
  fracture: ['Non è il corridoio che si piega.', 'È la porta che ti sente passare.'],
  bridge: ['Quello che hai sotto i piedi ha fame.', 'Adesso capisci perché non potevo lasciarti uscire?'],
  agnese: ['Hai sempre pensato che ti tenessi prigionier' + o + '.', 'Non hai mai pensato che tenessi fuori qualcos’altro?', 'Adesso quella porta sei tu.'],
};
export const ENDINGS = {
  A: 'non ti sei girat' + o + address + '.\n«Non girarti», diceva tua sorella.\nquella notte non era una minaccia.\nera un addio.',
  B: 'ti sei girat' + o + address + '.\n«La porta l’hai chiusa tu.»\naveva la voce di tua sorella.\nnon era lei.',
  BLADE: 'Agnese è scomparsa nella luce.\nla porta è rimasta senza guardia.\nora non c’è più nessuno\na dirti di non girarti.',
};

// Last page of the register, only after the two standard endings. It fills the blank
// left in the warehouse entry; the blade ending keeps that name unknown.
export const CODA = ['il cancello era chiuso da dentro.', 'nel verbale ho lasciato vuoto il nome.', 'era il mio.'];

// Agnese acknowledges choices already made. Keep the original A/B prefix and
// ambiguous final lines; no score, new ending or explanation of the smoke.
export function agneseEnding(base, flags = {}) {
  if (base === ENDINGS.BLADE) return base;
  const reply = [];
  if (flags.door === 'red') reply.push('Non ti hanno voluto.');
  else if (flags.door === 'breath') reply.push('Quel respiro è passato con te.');
  if (flags.noGun) reply.push('Hai lasciato l’arma.');
  else if (flags.weapon === 'axe') reply.push('L’ascia è rimasta dentro.');
  else if (flags.weapon === 'pistol') reply.push('La pistola è rimasta dentro.');
  if (flags.notes >= 1) reply.push('Questa volta sei arrivat' + o + ' fino alla mia firma.');
  reply.push(...COSMIC_DIALOGUE.agnese);
  const [first, ...last] = base.split('\n');
  return first + '\n«' + reply.join('\n') + '»\n\n' + last.join('\n');
}
