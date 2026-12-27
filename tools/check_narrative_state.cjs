// node --experimental-vm-modules tools/check_narrative_state.cjs
// Execute real checkpoint/shortcut code and personal ending copy with mocked services.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), main = fs.readFileSync(path.join(root, 'js/main.js'), 'utf8');
const ckSource = main.slice(main.indexOf("const CK = 'ng_ckpt'"), main.indexOf('let restoreCk ='));
assert.ok(ckSource.includes('function saveCkpt'), 'checkpoint implementation is extracted from the actual game');
const makeCheckpoint = new Function('localStorage', 'flags', 'notes', 'q', ckSource + ';return {saveCkpt,loadCkpt,loadRooms,CK_ST,CK_ORDER};');
function checkpoint(seed = {}) {
  const data = new Map(Object.entries(seed)), flags = { turned: true, door: 'breath', weapon: 'axe', noGun: false, filmKey: true, filmDoorOpen: true }, notes = { found: new Set([0, 2, 4]) };
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  return { ...makeCheckpoint(storage, flags, notes, new URLSearchParams()), data, flags, notes };
}
const rooms = ['cellar', 'ward', 'morgue', 'warehouse', 'tower'];
{
  const ck = checkpoint();
  assert.deepEqual(ck.CK_ORDER, rooms);
  for (const room of rooms) {
    ck.saveCkpt(room);
    const saved = ck.loadCkpt(room);
    assert.deepEqual(saved, { room, turned: true, door: 'breath', weapon: 'axe', noGun: false, notes: [0, 2, 4] });
    assert.equal('filmKey' in saved, false); assert.equal('filmDoorOpen' in saved, false);
  }
  assert.deepEqual(Object.keys(ck.loadRooms()), rooms, 'all reached rooms remain selectable');
  assert.equal(ck.loadCkpt().room, 'tower');
  const count = ck.data.size; ck.saveCkpt('unknown'); assert.equal(ck.data.size, count);
}
{
  const old = { room: 'morgue', turned: false, door: null, weapon: null, noGun: true, notes: [1, 3] };
  const ck = checkpoint({ ng_ckpt: JSON.stringify(old) });
  assert.deepEqual(ck.loadCkpt('morgue'), old);
  assert.deepEqual(ck.loadCkpt('ward'), { ...old, room: 'ward' }, 'legacy morgue checkpoint restores the ward option');
  assert.equal(ck.loadCkpt('cellar'), null);
  const broken = checkpoint({ ng_ckpt: '{', ng_rooms: '{' });
  assert.deepEqual(broken.loadRooms(), {}); assert.equal(broken.loadCkpt(), null);
}

const dispatch = main.slice(main.indexOf("  if (requestedStart === 'piega')"), main.indexOf('  controls.enabled = !story.busy(); started'));
assert.ok(dispatch.includes('restoreCk ? loadCkpt'), 'actual main-menu route dispatcher is exercised');
const runDispatch = new Function('restoreCk', 'restoreRoom', 'loadCkpt', 'q', 'CK_ST', 'flags', 'notes', 'glassEvent', 'doorEvent', 'dawn', 'story', 'combat', 'setTimeout', 'player', 'ENDINGS', 'Z_END', 'requestedStart', 'ensureCombat', dispatch);
function route(query, saved = null, override = undefined) {
  const calls = [], flags = { filmKey: true, filmDoorOpen: true }, notes = { found: new Set() }, glass = {}, door = {}, tasks = [];
  const player = { pos: { set: (...p) => calls.push(['position', ...p]) } };
  notes.restore = ids => { if (Array.isArray(ids) && ids.includes(1)) notes.found.add(1); flags.notes = notes.found.size; };
  runDispatch(!!saved, saved?.room, () => saved, new URLSearchParams(query), checkpoint().CK_ST, flags, notes, glass, door,
    { start: t => calls.push(['dawn', t]) }, { goto: name => calls.push(['goto', name]) }, { giveAxe: () => calls.push(['axe']) },
    (fn, ms) => tasks.push({ fn, ms }), player, { A: 'ending-A', B: 'ending-B', BLADE: 'ending-blade' }, -50, override === undefined ? new URLSearchParams(query).get('start') : override, () => ({giveAxe:()=>calls.push(['axe'])}));
  return { calls, flags, notes, glass, door, tasks, player };
}
for (const [start, target] of [['cantina', 'cellar'], ['reparto', 'ward'], ['obitorio', 'morgue'], ['magazzino', 'warehouse'], ['torre', 'tower']]) {
  const r = route('start=' + start + '&turned=1&door=red');
  assert.deepEqual(r.calls.find(c => c[0] === 'goto'), ['goto', target]);
  assert.equal(r.glass.done, true); assert.equal(r.door.state, 'over');
  assert.equal(r.flags.turned, true); assert.equal(r.flags.door, 'red');
  assert.equal(r.flags.filmKey, false); assert.equal(r.flags.filmDoorOpen, false);
}
for (const room of rooms) {
  const saved = { room, turned: true, door: 'breath', weapon: 'axe', noGun: true, notes: [0, 1, 3] }, r = route('', saved);
  assert.deepEqual(r.calls.find(c => c[0] === 'goto'), ['goto', room]);
  for (const field of ['turned', 'door', 'weapon', 'noGun']) assert.equal(r.flags[field], saved[field]);
  assert.deepEqual([...r.notes.found], [1]); assert.equal(r.flags.notes, 1);
  assert.equal(r.flags.filmKey, false); assert.equal(r.flags.filmDoorOpen, false);
}
for (const ids of [undefined, null, [0, 3, 4], ['1']]) {
  const restored = route('', { room: 'tower', notes: ids });
  assert.equal(restored.flags.notes, 0, 'retired or missing note IDs do not unlock the bonus');
}
assert.deepEqual(route('start=porta').calls.find(c => c[0] === 'position'), ['position', .1, 1.62, -40]);
assert.deepEqual(route('start=piega').calls.find(c => c[0] === 'position'), ['position', .1, 1.62, .5]);
assert.deepEqual(route('start=epilogo').calls.find(c => c[0] === 'dawn'), ['dawn', 'ending-A']);
assert.deepEqual(route('start=cappella').calls.find(c => c[0] === 'dawn'), ['dawn', 'ending-A']);
assert.deepEqual(route('start=epilogo&turned=1').calls.find(c => c[0] === 'dawn'), ['dawn', 'ending-B']);
assert.deepEqual(route('start=torre', null, 'cantina').calls.find(c => c[0] === 'goto'), ['goto', 'cellar'], 'an explicit room choice overrides a shortcut URL');
assert.equal(route('start=torre', null, null).calls.some(c => c[0] === 'goto'), false, 'choosing the beginning clears a shortcut URL');
for (const start of ['cantina', 'reparto', 'obitorio', 'magazzino', 'torre']) assert.ok(route('', null, start).calls.some(c => c[0] === 'goto'), 'fresh menu entry without any snapshot: ' + start);
assert.ok(route('start=torre&weapon=axe').calls.some(c => c[0] === 'axe'));
const mirror = route('start=cantina&specchio=1'); assert.equal(mirror.tasks.length, 1); mirror.tasks[0].fn();
assert.deepEqual(mirror.calls.at(-1), ['position', -1.3, 1.62, -210]);

(async () => {
  const source = fs.readFileSync(path.join(root, 'js/narrative-copy.js'), 'utf8');
  const endings = [];
  for (const query of ['', '?per=mati', '?per=matilde', '?per=steve', '?per=yana', '?per=alice', '?per=laya', '?per=elisa', '?per=rebecca', '?per=tommy', '?per=gabriele', '?per=Marco&g=m', '?per=Anna', '?per=%3Cbad%3E']) {
    const context = vm.createContext({ URLSearchParams, location: { search: query } });
    const personal = new vm.SourceTextModule(fs.readFileSync(path.join(root, 'js/personal.js'), 'utf8'), { context });
    await personal.link(() => { throw Error('Unexpected personal import'); }); await personal.evaluate();
    const mod = new vm.SourceTextModule(source, { context });
    await mod.link(spec => { assert.equal(spec, './personal.js'); return personal; }); await mod.evaluate();
    const e = mod.namespace.ENDINGS, p = personal.namespace.P;
    const copy = mod.namespace;
    assert.equal(copy.MIRROR_NOTE_ID, 1);
    assert.deepEqual(Object.keys(copy.NOTE_TEXT), ['1']);
    assert.match(copy.ROOM_LINES.ward.join(' '), /incendio in casa.*sorella non è uscita/);
    assert.match(copy.ROOM_LINES.warehouse.join(' '), /secondo incendio.*cancello era chiuso da dentro/);
    assert.match(copy.ROOM_LINES.tower.join(' '), /fuoco.*guasto elettrico.*Non lo era.*girati in sedici/);
    assert.match(copy.NOTE_TEXT[1], /era già chiusa/);
    assert.match(copy.NOTE_TEXT[1],/serratura.*chiave/);
    assert.equal(Object.keys(copy.WALL_TEXT).length,7);
    for(const text of Object.values(copy.WALL_TEXT))assert.ok(text.length>0&&!/undefined|\[object Object\]/.test(text));
    assert.match(copy.WALL_TEXT.w4,/NON SEI[ \n]SOL[OA]/);
    assert.match(copy.WALL_TEXT.m,personal.namespace.PKEY==='yana'?/НЕМАЄ/:/NON C'È/);   // muri originali ripristinati: il testo di trama sta nei fogli e nei dialoghi
    assert.ok(copy.noteReadingMs(copy.NOTE_TEXT[1],5000)>=7000,'long optional paper has time to read');
    assert.equal(copy.noteReadingMs('breve'),7000);assert.equal(copy.noteReadingMs('parola '.repeat(200)),18000);
    assert.ok(e && typeof e.A === 'string' && typeof e.B === 'string' && typeof e.BLADE === 'string');
    const suffix = p?.f === true ? 'a' : 'o';
    assert.ok(e.A.startsWith('non ti sei girat' + suffix), query);
    assert.ok(e.B.startsWith('ti sei girat' + suffix), query);
    assert.notEqual(e.A, e.B); assert.notEqual(e.BLADE, e.A);
    for (const text of Object.values(e)) { assert.ok(!/undefined|\[object Object\]/.test(text)); assert.ok(text.length < 650); }
    for(const door of ['red','breath',null])for(const weapon of ['axe','pistol',null])for(const notes of [0,1])for(const noGun of [false,true])for(const base of [e.A,e.B]){
      const flags=Object.freeze({door,weapon,notes,noGun}),text=mod.namespace.agneseEnding(base,flags);
      assert.equal(text.split('\n')[0],base.split('\n')[0],'A/B label and personalized prefix are preserved');
      assert.ok(text.endsWith(base.split('\n').slice(1).join('\n')),'the original ambiguous conclusion remains last');
      assert.ok(text.length<650&&!/undefined|\[object Object\]/.test(text));
      if(door==='red')assert.ok(text.includes('Non ti hanno voluto'));if(door==='breath')assert.ok(text.includes('respiro è passato'));
      if(noGun)assert.ok(text.includes('lasciato l’arma'));else if(weapon)assert.ok(text.includes(weapon==='axe'?'ascia è rimasta':'pistola è rimasta'));
      assert.equal(text.includes('arrivat'+suffix+' fino alla mia firma'), notes===1);
    }
    const final=mod.namespace.agneseEnding(e.A,{});assert.ok(final.startsWith(e.A.split('\n')[0]+'\n'));for(const line of mod.namespace.COSMIC_DIALOGUE.agnese)assert.ok(final.includes(line),'the final ambiguity is readable even when its optional voice was missed');assert.ok(final.endsWith(e.A.split('\n').slice(1).join('\n')));assert.equal(mod.namespace.agneseEnding(e.BLADE,{notes:1,door:'red'}),e.BLADE,'alternate ending stays unchanged');
    endings.push({ query: query || 'standard', gender: suffix, alternate: !!e.BLADE });
  }
  const tower = fs.readFileSync(path.join(root, 'js/events/tower.js'), 'utf8');
  assert.ok(tower.includes('ENDINGS.BLADE'), 'existing alternate ending uses the shared copy');
  const endingAlias = /const TEXT\s*=\s*ENDINGS\s*;/.test(tower) ? 'TEXT' : 'ENDINGS';
  assert.ok(new RegExp('flags\\.turned\\s*\\?\\s*' + endingAlias + '\\.B\\s*:\\s*' + endingAlias + '\\.A').test(tower), 'the crowd choice still selects standard A/B');
  assert.ok(main.includes("q.get('allunga') === '1'"), 'rejected elongation experiment remains opt-in');
  // Real collectible code and vendored geometry; stub only the canvas drawing.
  const canvas = new Proxy({}, { get: (_, key) => key === 'createRadialGradient'
    ? () => ({ addColorStop() {} }) : () => {} });
  const context = vm.createContext({ URLSearchParams, location: { search: '' },
    document: { createElement: () => ({ getContext: () => canvas }) } });
  const moduleAt = file => new vm.SourceTextModule(fs.readFileSync(path.join(root, file), 'utf8'), { context });
  const three = moduleAt('vendor/three/three.module.min.js'), personal = moduleAt('js/personal.js');
  const copy = moduleAt('js/narrative-copy.js'), papers = moduleAt('js/events/notes.js');
  await papers.link(spec => ({ three, '../narrative-copy.js': copy, './personal.js': personal })[spec]);
  await papers.evaluate();
  const { Group, Vector3 } = three.namespace, parent = new Group();
  const flags = {}, heard = [], camera = { position: new Vector3(0, 1.5, 0) };
  const player = { forward: new Vector3(1, 0, 0) };
  let room = 'tunnel', canRead = true;
  const say = (...args) => heard.push(args); say.canRead = () => canRead;
  const note = papers.namespace.createNotes({ camera, player, audio: {}, story: { current: () => room, busy: () => false },
    say, flags, def: { room: 'cellar', parent, p: [2, 1.5, 0], ry: -Math.PI / 2 } });
  assert.equal(parent.children.length, 1);
  assert.deepEqual(Array.from(note.list, n => n.i), [1]);
  note.update(.4); assert.equal(heard.length, 0, 'not readable from another room');
  room = 'cellar'; canRead = false;
  note.update(.4); assert.equal(heard.length, 0, 'waits for the existing narration window');
  canRead = true; note.update(.01); note.update(1);
  assert.equal(heard.length, 1, 'one optional paper, discovered once');
  assert.match(heard[0][0], /era già chiusa/); assert.equal(heard[0][2], 'note');
  assert.equal(flags.notes, 1);
  note.restore([0, 3, 4]); assert.equal(flags.notes, 0);
  note.restore([0, 1, 2, 3, 4]); assert.deepEqual([...note.found], [1]); assert.equal(flags.notes, 1);
  note.restore(undefined); assert.equal(flags.notes, 0);
  const bonusSource = tower.match(/flags\.noGun \? 9\.2 : .*?(?=, null,)/)?.[0];
  const duration = new Function('flags', 'return ' + bonusSource);
  assert.equal(duration({ turned: false, notes: 0 }), 21);
  assert.equal(duration({ turned: false, notes: 1 }), 27);
  assert.equal(duration({ turned: true, notes: 0 }), 16);
  assert.equal(duration({ turned: true, notes: 1 }), 22);
  assert.equal(duration({ noGun: true, notes: 1 }), 9.2, 'unarmed outcome stays unchanged');
  console.log(JSON.stringify({ result: 'PASS', checkpoints: rooms, debugStarts: 8, restorePaths: 5, legacyMigration: true, endings }, null, 2));
})().catch(e => { console.error(e); process.exitCode = 1; });
