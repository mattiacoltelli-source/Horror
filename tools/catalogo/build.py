#!/usr/bin/env python3
"""Scrive labs/catalogo/catalogo.json leggendo il repository, e le miniature delle immagini.
Uso (dalla radice):  python3 -I tools/catalogo/build.py  poi  node tools/catalogo/foto.cjs  (miniature 3D e dei banchi).
Le foto delle persone e le scritte con i loro nomi (versioni personalizzate del gioco) restano fuori."""
import glob, json, os, re
from PIL import Image

HOME = 'labs/catalogo'
PERSONALI = re.compile(r'(elisa|alice|rebecca|yana|mati|laia)', re.I)
voci, visti = [], set()


def voce(sezione, gruppo, tipo, nome, ident=None, **altro):
    ident = ident or re.sub(r'[^a-z0-9]+', '-', (altro.get('file') or nome).lower()).strip('-')
    while ident in visti:
        ident += '-2'
    visti.add(ident)
    v = dict(id=ident, sezione=sezione, gruppo=gruppo, tipo=tipo, nome=nome, **altro)
    if tipo not in ('audio', 'synth'):
        v.setdefault('thumb', f'thumbs/{ident}.webp')
    voci.append(v)
    return v


def kb(p):
    return max(1, os.path.getsize(p) // 1024)


def leggibile(p):
    n = os.path.splitext(os.path.basename(p))[0]
    return n.replace('_', ' ').replace('-', ' ').strip().capitalize()


# ---------------------------------------------------------------- personaggi
P = 'personaggi'
voce(P, 'Protagonisti e boss', 'badessa', 'Suor Agnese, la Badessa', 'badessa', file='assets/models/badessa/badessa.glb', banco='labs/spada/', inquadra=[1.0, 5.2])
voce(P, 'Protagonisti e boss', 'boia', 'Il boia', 'boia', modulo='js/world/boia/boia.js', banco='labs/boia/', inquadra=[1.1, 6.2])
voce(P, 'Protagonisti e boss', 'valchiria', 'La Valchiria', 'valchiria', modulo='labs/valchiria/valchiria.js', banco='labs/valchiria/', inquadra=[1.1, 6.4])
voce(P, 'Protagonisti e boss', 'voidblade', 'The Voidblade', 'voidblade', modulo='labs/voidblade/voidblade.js', banco='labs/voidblade/', inquadra=[1.05, 5.0])
voce(P, 'Protagonisti e boss', 'titano', "L'avatar del Voidblade", 'voidblade-avatar', modulo='labs/voidblade/titan.js', banco='labs/voidblade/')
for f, n, b in [('assets/models/agnese/suor-agnese.glb', 'Suor Agnese, prima versione', 'labs/agnese/'), ('assets/models/sorella.glb', 'La sorella', 'labs/sorella/'), ('assets/models/whisperer.glb', 'Il sussurratore (animato)', None)]:
    voce(P, 'Protagonisti e boss', 'glb', n, file=f, kb=kb(f), **({'banco': b} if b else {}))
CREATURE = {'m_bell': 'Creatura: campana', 'm_diver': 'Creatura: palombaro', 'm_nurse': 'Creatura: infermiera', 'm_occ': 'Creatura: occultista', 'm_pirate': 'Creatura: pirata',
            'm_root': 'Creatura: radici', 'm_varka': 'Creatura: varka', 'm_whisperer': 'Creatura: sussurratore', 'c_nurse': 'Infermiera (variante)', 'c_occ': 'Occultista (variante)'}
for k, n in CREATURE.items():
    f = f'assets/models/{k}.glb'
    voce(P, 'Creature', 'glb', n, file=f, kb=kb(f))

# ---------------------------------------------------------------- oggetti
NOMI = {'ammo': 'Munizioni', 'axe': 'Ascia', 'bin': 'Bidone', 'cabinet': 'Armadietto', 'cam': 'Telecamera', 'can': 'Tanica', 'cart': 'Carrello', 'chair': 'Sedia', 'door': 'Porta',
        'gate': 'Cancello', 'hlamp': 'Lampada da soffitto', 'hs_bed': "Letto d'ospedale", 'hw_door_1': 'Porta di reparto', 'hw_wheel_chair': 'Sedia a rotelle', 'kit_cables': 'Kit: cavi',
        'kit_fence': 'Kit: recinzioni', 'kit_gutter': 'Kit: grondaie', 'kit_ind': 'Kit: industriale', 'kit_manhole': 'Kit: tombini', 'kit_pipes': 'Kit: tubi', 'lamp': 'Lampada',
        'mask_arm': 'Braccio con maschera', 'mg_chair': 'Sedia da magazzino', 'mg_tool1': 'Attrezzo 1', 'mg_tool3': 'Attrezzo 3', 'mg_tool4': 'Attrezzo 4', 'mg_wall': 'Pannello a muro',
        'pistol': 'Pistola', 'rack': 'Scaffalatura', 'rim': 'Cerchio di ferro', 'seclight': 'Faro di sicurezza', 'shelf': 'Scaffale', 'slamp1': 'Lampione 1', 'slamp2': 'Lampione 2',
        'stool': 'Sgabello', 'stove': 'Stufa', 'tank': 'Serbatoio', 'wall_hand': 'Mano dal muro', 'wlamp': 'Lampada a muro', 'x_basket': 'Cesto', 'x_bust': 'Busto', 'x_clock': 'Orologio',
        'x_gnome': 'Nano da giardino', 'x_lion': 'Testa di leone', 'x_micro': 'Microscopio', 'x_rat': 'Topo', 'x_screen': 'Schermo', 'x_spray': 'Bomboletta', 'x_tv': 'Televisore', 'x_watch': 'Orologio da tasca',
        'maschera': 'Maschera della Badessa', 'custodian': 'Custode della cappella', 'sculpted-wailing': 'Rilievo scolpito: lamento', 'sealed-hands': 'Rilievo scolpito: mani'}
for f in sorted(glob.glob('assets/models/**/*.glb', recursive=True)):
    if any(v.get('file') == f for v in voci):
        continue
    k = os.path.basename(f)[:-4]
    voce('oggetti', 'Modelli (.glb)', 'glb', NOMI.get(k, leggibile(f)), file=f, kb=kb(f))
CREATURE_CODICE = {'creatura-vetro', 'coro', 'angelo-caduto', 'pacman', 'demone-pacman', 'entita', 'occhio'}
EXTRA = {'angelo-caduto': dict(attesa=9), 'entita': dict(attesa=6, inquadra=[2.0, 9.0], az=0), 'pacman': dict(az=0), 'demone-pacman': dict(az=0), 'creatura-vetro': dict(az=0), 'portale': dict(attesa=4, el=.6), 'patibolo': dict(az=.5), 'casa-graticcio': dict(az=.45), 'casa-lunga': dict(az=.45), 'insegna-corvo': dict(az=0), 'stendardo': dict(az=0), 'bando': dict(az=0), 'casa-rovina': dict(az=.4, attesa=3), 'casa-bruciata': dict(az=.4, attesa=3), 'travi-ardenti': dict(attesa=3, el=.4), 'braciere': dict(attesa=3), 'torre-rovina': dict(az=.55, attesa=3), 'catasta-in-fiamme': dict(attesa=3), 'trave-portante': dict(az=.2, attesa=3), 'carro-sponde': dict(az=.6), 'casa-in-fiamme': dict(az=.4, attesa=3), 'chiesa-rovina': dict(az=.25, attesa=3), 'arco-crollato': dict(az=.25), 'nicchia': dict(az=1.9), 'cornice-porta': dict(az=.3), 'sigillo': dict(az=0, el=.6), 'rose': dict(az=1.57), 'specchio': dict(az=.3), 'ascensore': dict(az=3.6)}
src = open(f'{HOME}/codice.js').read()
for ident, nome, mod in re.findall(r"^  \['([a-z-]+)', '((?:[^'\\]|\\.)*)', '((?:world|labs/[a-z]+)/[a-z-]+\.js)'", src, re.M):
    c = ident in CREATURE_CODICE
    kit = mod.startswith('labs/')
    voce(P if c else 'oggetti', 'Creature' if c else 'Kit del villaggio' if kit else 'Costruiti dal codice', 'codice', nome, ident, codice=ident, modulo=mod if kit else f'js/{mod}', **EXTRA.get(ident, {}))
for k, n in [('angelo', 'angelo'), ('santo', 'santo'), ('senzatesta', 'senza testa'), ('suora', 'suora')]:
    voce('oggetti', 'Costruiti dal codice', 'codice', f'Statua: {n}', f'statua-{k}', codice=f'statua-{k}', modulo='js/world/statue-relief.js', az=0)

# ---------------------------------------------------------------- texture e immagini
files = sorted(f for f in sum((glob.glob(p, recursive=True) for p in ('assets/**/*.*', 'tex-lib/*.*', 'js/**/*.*', 'labs/voidblade/*.*', 'labs/valchiria/*.*', 'labs/patibolo/tex/*.*')), []) if f.lower().endswith(('.jpg', '.png', '.webp')))
files = [f for f in files if not PERSONALI.search(os.path.basename(f))]
stem = {os.path.splitext(f)[0]: f for f in files}
usati = set()
MATERIALI = {'brick': 'Mattoni', 'stone': 'Pietra', 'tstone': 'Pietra della torre', 'floorA': 'Pavimento A', 'floorB': 'Pavimento B', 'cellar_wall': 'Muro di cantina', 'cellar_floor': 'Pavimento di cantina',
             'cellar_ceil': 'Soffitto di cantina', 'cellar_pillar': 'Pilastro di cantina', 'rust': 'Ruggine', 'plaster': 'Intonaco', 'wfloor': 'Pavimento del reparto', 'wceil': 'Soffitto del reparto',
             'belfry_wall': 'Muro del campanile', 'belfry_planks': 'Assi del campanile'}
for base_n, fn in list(stem.items()):
    if not base_n.endswith('_n'):
        continue
    base = base_n[:-2]
    colore = stem.get(base + '_c') or stem.get(base)
    if not colore:
        continue
    mappe = {'colore': colore, 'normale': fn}
    if base + '_orm' in stem:
        mappe['orm'] = stem[base + '_orm']
    usati.update(mappe.values())
    short = os.path.basename(base)
    cartella = os.path.basename(os.path.dirname(base))
    nome = MATERIALI.get(short) or (leggibile(short) + ('' if cartella == 'tex' else f' ({cartella})'))
    if base.startswith('labs/patibolo/'):
        nome = f'{leggibile(short)} (villaggio)'
    voce('texture', 'Materiali completi (colore + rilievo)', 'materiale', nome, 'mat-' + re.sub(r'[^a-z0-9]+', '-', base.lower()), file=colore, mappe=mappe)

GRUPPI = [  # (cartella o prefisso, sezione, gruppo)
    (r'^tex-lib/', 'texture', 'Libreria Poly Haven (libere, CC0)'),
    (r'^assets/tex/chapel/', 'texture', 'Cappella'), (r'^assets/tex/cattedrale/', 'texture', 'Cattedrale'), (r'^assets/tex/reliquary/', 'texture', 'Reliquiari'),
    (r'^assets/tex/organ/', 'texture', 'Carne e organi'), (r'^assets/tex/(occhio|abisso|angelo)/|^assets/tex/(eye_iris|coro_pelle|maw_flesh|creatura_vetro)', 'texture', 'Creature (pelli)'),
    (r'^labs/patibolo/', 'texture', 'Villaggio del patibolo'), (r'^assets/models/', 'texture', 'Pelli e superfici dei modelli'), (r'^labs/|^js/world/boia/', 'texture', 'Pelli dei personaggi'),
    (r'^assets/tex/(cellar_|floor|pacman_rock|crypt_|morgue_|rust|ward_|cosmic_ground|cosmic_lava|planet_ground|mg_|wallpaper|alt_stone|agnese_linen|pt_)', 'texture', 'Superfici'),
    (r'^assets/tex/statue/', 'immagini', 'Statue (sagome)'), (r'^assets/tex/pic_mural', 'immagini', 'Murales'), (r'^assets/tex/(pic_|tv_)', 'immagini', 'Quadri e fotografie'),
    (r'^assets/tex/(wr_|sym_|blood_)', 'immagini', 'Scritte e simboli di sangue'), (r'^assets/tex/(sky_|cosm|planet_|night_bg|hall_bg|bath_bg|space_)', 'immagini', 'Cieli e sfondi'),
    (r'^assets/tex/(mani|hand|foot)|^assets/tex/hand', 'immagini', 'Mani e impronte'), (r'^assets/tex/(hall_|eclisse|elevator|sign_|xray)|^js/events/|^assets/tex/film', 'immagini', 'Effetti, cartelli e varie'),
    (r'.', 'immagini', 'Altro'),
]
for f in files:
    if f in usati:
        continue
    sezione, gruppo = next((s, g) for p, s, g in GRUPPI if re.search(p, f))
    voce(sezione, gruppo, 'immagine', leggibile(f), file=f)

# ---------------------------------------------------------------- suoni
for f in sorted(glob.glob('assets/audio/**/*.mp3', recursive=True)):
    voce('suoni', 'File audio', 'audio', leggibile(f), file=f)
for metodo, nome, *arg in [('scare', 'Spavento'), ('sword', 'Spada: estrazione', 'draw'), ('sword', 'Spada: fendente', 'swing'), ('sword', 'Spada: taglio', 'cut'), ('sword', 'Spada: rinfodero', 'sheath'),
                           ('heartbeat', 'Battito'), ('breath', 'Respiro'), ('whisper', 'Sussurro'), ('swell', 'Crescendo'), ('step', 'Passo'), ('heavyStep', 'Passo pesante', {'x': 0, 'y': 1.4, 'z': -1.5}), ('shuffle', 'Strascichio'),
                           ('dash', 'Scatto'), ('doorBang', 'Porta che sbatte', {'x': 0, 'y': 1.4, 'z': -1.5}), ('glassHit', 'Colpo sul vetro', {'x': 0, 'y': 1.4, 'z': -1.5}), ('clatter', 'Ferraglia'), ('squeak', 'Cigolio'), ('rustle', 'Fruscio'),
                           ('scurry', 'Zampette', {'x': 0, 'y': 1.4, 'z': -1.5}), ('swish', 'Sibilo'), ('shot', 'Sparo'), ('dry', 'Grilletto a vuoto'), ('lightOn', 'Luce che si accende'), ('bell', 'Campana'), ('wind', 'Vento'),
                           ('crowdDrone', 'Folla'), ('space', 'Spazio'), ('tinkle', 'Tintinnio'), ('tvStatic', 'TV senza segnale'), ('keypad', 'Tastierino'), ('keypadOk', 'Codice giusto'), ('keypadBad', 'Codice sbagliato')]:
    voce('suoni', 'Suoni fatti dal codice (tocca per sentire)', 'synth', nome, 'synth-' + metodo + '-' + str(len(voci)), metodo=metodo, argomenti=arg, modulo='js/audio/audio.js')

# ---------------------------------------------------------------- banchi di prova
for f in sorted(glob.glob('labs/*/index.html')):
    d = os.path.dirname(f)
    if d == HOME:
        continue
    t = re.search(r'<title>([^<]*)', open(f, encoding='utf-8').read())
    nome = re.sub(r'^Laboratorio\s*·\s*', '', t.group(1).strip()) if t and t.group(1).strip() else leggibile(d)
    voce('banchi', 'Scene ed effetti da provare', 'banco', nome, 'banco-' + os.path.basename(d), file=d + '/')

# ---------------------------------------------------------------- miniature delle immagini
os.makedirs(f'{HOME}/thumbs', exist_ok=True)
for v in voci:
    if v['tipo'] not in ('immagine', 'materiale'):
        continue
    p = v['file']
    im = Image.open(p)
    v['misure'] = f'{im.width} × {im.height} px'
    v['kb'] = kb(p)
    v['sotto'] = f'{im.width}×{im.height}'
    out = f"{HOME}/{v['thumb']}"
    if not os.path.exists(out) or os.path.getmtime(out) < os.path.getmtime(p):
        small = im.convert('RGBA')
        small.thumbnail((220, 220))
        small.save(out, 'WEBP', quality=72)

# via le miniature che non servono piu'
servono = {f"{HOME}/{v['thumb']}" for v in voci if v.get('thumb')}
for f in glob.glob(f'{HOME}/thumbs/*.webp'):
    if f not in servono:
        os.remove(f)
json.dump({'voci': voci}, open(f'{HOME}/catalogo.json', 'w'), ensure_ascii=False, separators=(',', ':'))
conta = {}
for v in voci:
    conta[v['sezione']] = conta.get(v['sezione'], 0) + 1
print(conta, len(voci), 'voci')
