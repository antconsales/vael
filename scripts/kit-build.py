# F5: prepara i pezzi dipinti del mondo grande (docs/ARTE.md).
# Uso: python scripts/kit-build.py <cartella dei dipinti> [cartella di uscita = public/assets/kit]
# - oggetti: toglie la foschia quasi trasparente attorno, ritaglia, riduce, salva in WebP con trasparenza
# - fondi: quadrato centrale, ridotto, reso ripetibile senza giunte (miscela con la copia sfalsata di mezzo lato)
import os, sys
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

src = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join('public', 'assets', 'kit')
os.makedirs(out, exist_ok=True)

# pezzo -> parte del nome del file dipinto che lo riconosce (la prima che combacia vince)
MATCH = [
    ('Fiamma pastello', 'fiamma-1'), ('Fiamma multicolore', 'fiamma-2'), ('albero bruciato', 'ceppo-bruciato'), ('Arbusto Carbonizzato', 'arbusto-bruciato'),
    ('Cenere ardente', 'suolo-bruciato'), ('Pozza', 'pozza'), ('fango', 'suolo-fango'), ('Vortici di neve', 'suolo-neve'),
    ('Mucchio di neve', 'neve'), ('Nuvola', 'nuvola'), ('Crater', 'fulmine'),
    ('Ceppo', 'tronco'), ('Cielo', 'cielo'), ('Ciuffo di foglie luminose', 'canneto'), ('Collina Fantastica', 'collina'),
    ('Collina fiorita', 'collina-2'), ('Felce', 'felce'), ('Fungo fantasy', 'fungo-1'), ('Fungo luminescente', 'fungo-2'),
    ('Fungo luminoso tra foglie verdi', 'fungo-3'), ('Loto', 'ninfea'), ('Bocciolo', 'ninfea-2'), ('Ninfea luminosa', 'ninfea-3'),
    ('Luminose foglie', 'foglie-acqua'), ('Luna', 'luna'), ('Pianta lanterna', 'lampada'), ('Pianta ornamentale', 'cespuglio'),
    ('Cespo', 'cespuglio-2'), ('Cespuglio Teal', 'cespuglio-3'), ('Pila', 'sassi'), ('Ramoscello', 'arbusto'), ('Ramo Fiabesco', 'fiori'),
    ('muschio incantato', 'masso'), ('Boulder', 'masso-2'), ('muschio verde smeraldo', 'masso-3'), ('muschio e fungo', 'masso-4'),
    ('erba turchese', 'erba'), ('Pianta di bacche', 'bacche'), ('Alghetta', 'alga'), ('Cristalli', 'cristalli'),
    ('erba ornamentale', 'erba-alta'), ('Albero', 'albero'), ('Vene Luminose', 'gigante'),
    ('Ghiaccio', 'ghiaccio'), ('Superficie', 'acqua'), ('Texture di prato', 'suolo-erba'), ('Texture di terra', 'suolo-povero'),
]
# fondi non trasparenti da togliere: nero (la luce diventa trasparenza), bianco, finta scacchiera
BG = {'cristalli': 'black', 'albero': 'white', 'cespuglio-2': 'checker', 'nuvola': 'soft'}
# pezzi arrivati con una foschia densa attorno: soglie di trasparenza piu alte
HAZE = {'alga': (120, 220), 'erba-alta': (120, 220), 'arbusto': (120, 220)}
TILES = {'ghiaccio', 'acqua', 'suolo-erba', 'suolo-povero', 'suolo-bruciato', 'suolo-fango', 'suolo-neve'}
# lato lungo in pixel dei pezzi salvati
SIZE = {'collina': 768, 'collina-2': 768, 'tronco': 512, 'fungo-1': 512, 'fungo-2': 512, 'fungo-3': 512, 'masso': 512, 'masso-2': 512, 'masso-3': 512, 'masso-4': 512, 'luna': 384, 'albero': 640, 'gigante': 512, 'erba': 128, 'bacche': 160, 'alga': 128, 'cristalli': 256, 'fiamma-1': 192, 'fiamma-2': 256, 'ceppo-bruciato': 256, 'arbusto-bruciato': 256, 'pozza': 384, 'neve': 384, 'nuvola': 640, 'fulmine': 320}
TILE = 512


def clean_alpha(im, lo=38, hi=110):
    """La foschia quasi trasparente attorno all'oggetto sparisce; i bordi veri restano morbidi."""
    r, g, b, a = im.split()
    a = a.point(lambda v: 0 if v <= lo else 255 if v >= hi else int((v - lo) * 255 / (hi - lo)))
    return Image.merge('RGBA', (r, g, b, a))


def key_black(im):
    """Oggetto luminoso su fondo nero: la luminosita diventa trasparenza, il colore torna pieno."""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32)
    a = rgb.max(axis=2)
    a = np.clip((a - 10) * 255 / 200, 0, 255)
    safe = np.maximum(rgb.max(axis=2, keepdims=True), 1)
    full = np.clip(rgb * 255 / safe, 0, 255) * 0.6 + rgb * 0.4
    out = np.dstack([full, a]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def key_soft(im):
    """Oggetto scuro e sfumato su fondo bianco (la nuvola): lo scuro diventa opacita, il colore si separa dal bianco."""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32)
    a = np.clip((236 - rgb.min(axis=2)) / 140, 0, 1)
    safe = np.maximum(a, 0.02)[..., None]
    col = np.clip((rgb - (1 - safe) * 255) / safe, 0, 255)
    return Image.fromarray(np.dstack([col, a * 255]).astype(np.uint8), 'RGBA')


def key_border(im, kind):
    """Toglie il fondo bianco o a scacchi collegato ai bordi; l'interno chiaro dell'oggetto resta."""
    rgb = np.asarray(im.convert('RGB')).astype(np.int16)
    mn = rgb.min(axis=2)
    mx = rgb.max(axis=2)
    cand = (mn > 232) if kind == 'white' else ((mx - mn < 16) & (mn > 180))
    # copy(): l'immagine nata da un array non e scrivibile, e il riempimento non farebbe niente
    mask = Image.fromarray((cand * 255).astype(np.uint8), 'L').copy()
    w, h = mask.size
    px = mask.load()
    for x in range(0, w, 8):
        for y in (0, h - 1):
            if px[x, y] == 255:
                ImageDraw.floodfill(mask, (x, y), 128)
    for y in range(0, h, 8):
        for x in (0, w - 1):
            if px[x, y] == 255:
                ImageDraw.floodfill(mask, (x, y), 128)
    bg = np.asarray(mask) == 128
    # sacche di fondo chiuse fra rami e foglie: bianco quasi puro e senza colore
    bg = bg | ((mn > 242) & (mx - mn < 10))
    alpha = Image.fromarray(((~bg) * 255).astype(np.uint8), 'L').filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
    out = im.convert('RGB').convert('RGBA')
    out.putalpha(alpha)
    return out


def seamless(im):
    w, h = im.size
    rolled = ImageChops.offset(im, w // 2, h // 2)
    mask = Image.new('L', (w, h))
    px = mask.load()
    edge = w // 4
    for y in range(h):
        for x in range(w):
            d = min(x, y, w - 1 - x, h - 1 - y)
            t = min(1.0, d / edge)
            px[x, y] = int(255 * t * t * (3 - 2 * t))
    # al centro l'immagine vera, ai bordi la copia sfalsata (i cui bordi sono il centro dell'originale: continui)
    return Image.composite(im, rolled, mask)


for f in sorted(os.listdir(src)):
    key = [n for k, n in MATCH if k in f]
    if not key:
        print('saltato:', f.encode('ascii', 'replace').decode())
        continue
    name = key[0]
    im = Image.open(os.path.join(src, f))
    if name in TILES:
        im = im.convert('RGB')
        w, h = im.size
        s = min(w, h)
        im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s)).resize((TILE, TILE), Image.LANCZOS)
        im = seamless(im)
        im.save(os.path.join(out, name + '.webp'), quality=86)
    elif name == 'cielo':
        im = im.convert('RGB')
        im.thumbnail((1536, 768), Image.LANCZOS)
        im.save(os.path.join(out, name + '.webp'), quality=84)
    else:
        if name in BG:
            im = key_black(im) if BG[name] == 'black' else key_soft(im) if BG[name] == 'soft' else key_border(im, BG[name])
        else:
            im = im.convert('RGBA')
            if name != 'luna':
                im = clean_alpha(im, *HAZE.get(name, (38, 110)))
            if name == 'alga':
                # l'alone scuro attorno all'alga: resta solo quello che e chiaro
                arr = np.asarray(im).astype(np.float32)
                lum = arr[..., :3].max(axis=2)
                arr[..., 3] *= np.clip((lum - 70) / 70, 0, 1)
                im = Image.fromarray(arr.astype(np.uint8), 'RGBA')
        bb = im.getbbox()
        im = im.crop(bb)
        side = SIZE.get(name, 384)
        im.thumbnail((side, side), Image.LANCZOS)
        im.save(os.path.join(out, name + '.webp'), quality=88, method=6)
    print(name, im.size, os.path.getsize(os.path.join(out, name + '.webp')) // 1024, 'KB')
