"""Packs the rendered pictures, photo surfaces, people, bikes and sounds into assets/ in small web formats.
Run: python pack.py <folder with tiles/ people/ and dl/ (downloads)>   (needs pillow, numpy and ffmpeg)
Add the names of single parts (tiles ground tree sky people sound) to redo only those."""
import gzip, json, os, shutil, subprocess, sys
import numpy as np
from PIL import Image

SRC, *ONLY = sys.argv[1:]; do = lambda part: not ONLY or part in ONLY; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets'); os.makedirs(OUT, exist_ok=True)
DL = f'{SRC}/dl'; tex = lambda n, k='Diffuse': Image.open(f'{DL}/tex/{n}_{k}.jpg').convert('RGB')

# Windows, doors and shops: colour sheet and paint mask sheet, 6 across
if do('tiles'):
    names = sorted(f[:-9] for f in os.listdir(f'{SRC}/tiles') if f.endswith('_mask.png')); rows = -(-len(names) // 6)
    colour, mask = Image.new('RGB', (3072, 512 * rows)), Image.new('L', (3072, 512 * rows))
    for i, n in enumerate(names):
        at = (i % 6 * 512, i // 6 * 512); colour.paste(Image.open(f'{SRC}/tiles/{n}.png').convert('RGB'), at); mask.paste(Image.open(f'{SRC}/tiles/{n}_mask.png').convert('L'), at)
    colour.save(f'{OUT}/tiles.webp', quality=84, method=6); mask.save(f'{OUT}/tiles-mask.webp', quality=70, method=6)
    json.dump(names, open(f'{OUT}/tiles.json', 'w'))

# Ground: photographed surfaces with their bump maps
if do('ground'):
    # `grey` takes colour out and `level` sets the average brightness, to match photos of Hanoi's pale tarmac and grey-pink paving
    for name, src, size, grey, level in (('road', 'asphalt_04', 1024, .5, 118), ('paving', 'square_concrete_pavers', 1024, .62, 150), ('grass', 'leafy_grass', 1024, 0, 105)):
        t = tex(src).resize((size, size), Image.LANCZOS); t = Image.blend(t, t.convert('L').convert('RGB'), grey); t = t.point([min(255, int(v * level / np.asarray(t).mean())) for v in range(256)] * 3); t.save(f'{OUT}/{name}.webp', quality=80, method=6); tex(src, 'nor_gl').resize((size, size), Image.LANCZOS).save(f'{OUT}/{name}-bump.webp', quality=82, method=6)
    # Dirt and rain stains for house walls: only light and dark, around a middle grey of 128
    a = np.asarray(tex('worn_mossy_plasterwall').convert('L').resize((512, 512), Image.LANCZOS), 'f4'); b = np.asarray(tex('white_plaster_02').convert('L').resize((512, 512), Image.LANCZOS), 'f4')
    w = lambda x: (x - x.mean()) / x.std(); Image.fromarray(np.clip(128 + 26 * w(a) + 14 * w(b), 0, 255).astype('u1')).save(f'{OUT}/stains.webp', quality=78, method=6)

# Leaves and bark on one sheet: a clump of about 330 photographed leaves on the left, bark on the right
if do('tree'):
    rng = np.random.default_rng(5); S = 1024; clump = Image.new('RGBA', (S, S)); cut = []
    for n, (nx, ny) in (('LeafSet004', (3, 2)), ('LeafSet024', (3, 3))):
        c = Image.open(f'{DL}/leaf/{n}/{n}_1K-JPG_Color.jpg').convert('RGB'); o = Image.open(f'{DL}/leaf/{n}/{n}_1K-JPG_Opacity.jpg').convert('L'); c.putalpha(o)
        for i in range(nx * ny):
            q = c.crop((i % nx * 1024 // nx, i // nx * 1024 // ny, (i % nx + 1) * 1024 // nx, (i // nx + 1) * 1024 // ny)); q = q.crop(q.getchannel('A').point(lambda v: 255 * (v > 128)).getbbox()); cut.append(q)
    for i in range(330):
        q = cut[rng.integers(len(cut))]; k = rng.uniform(95, 135) / q.height; q = q.resize((max(1, int(q.width * k * rng.uniform(.6, 1))), int(q.height * k)), Image.LANCZOS).rotate(rng.uniform(0, 360), expand=True, resample=Image.BICUBIC)
        n = np.asarray(q).astype('f4'); lum = n[..., :3].mean(2); lum = lum / lum[n[..., 3] > 128].mean() * 170 * (.5 + .6 * i / 330); q = Image.fromarray(np.dstack([np.clip(lum[..., None] * [1.02, 1, .94], 0, 255), n[..., 3]]).astype('u1'), 'RGBA')  # nearly grey: each tree brings its own green
        a = rng.uniform(0, 7); d = rng.uniform(0, 1) ** .5 * (330 + 130 * np.sin(a * 5) ** 2); clump.alpha_composite(q, (int(np.clip(512 + np.cos(a) * d - q.width / 2, 0, S - q.width)), int(np.clip(512 + np.sin(a) * d - q.height / 2, 0, S - q.height))))
    n = np.asarray(clump).astype('f4'); clump = Image.fromarray(np.dstack([np.where(n[..., 3:] > 40, n[..., :3], 105), n[..., 3]]).astype('u1'), 'RGBA')
    sheet = Image.new('RGBA', (1024, 512)); sheet.paste(clump.resize((512, 512), Image.LANCZOS), (0, 0)); bark = tex('japanese_hackberry_bark').resize((512, 512), Image.LANCZOS); sheet.paste(Image.blend(bark, bark.convert('L').convert('RGB'), .75), (512, 0)); sheet.save(f'{OUT}/tree.webp', quality=82, method=6, exact=True)

# Sky: upper half of a photographed panorama, bright sun squeezed into a normal picture
if do('sky'):
    h = np.load(f'{DL}/hdr/sky.hdr.npy'); h = h * .62; h = h / (1 + h * .45) * 1.12; h = np.clip(h, 0, 1); s = np.where(h < .0031, h * 12.92, 1.055 * h ** (1 / 2.4) - .055); im = Image.fromarray((s * 255).astype('u1')); print('sky', im.size); im.resize((4096, 1024), Image.LANCZOS).save(f'{OUT}/sky.webp', quality=86, method=6); im.resize((2048, 512), Image.LANCZOS).save(f'{OUT}/sky-small.webp', quality=84, method=6)

# People and bikes: shapes are gzipped, the browser unpacks them
if do('people'):
    for f in os.listdir(f'{SRC}/people'):
        if f.endswith('.bin'): open(f'{OUT}/{f}.gz', 'wb').write(gzip.compress(open(f'{SRC}/people/{f}', 'rb').read(), 9, mtime=0))
        elif f.endswith('.png'): Image.open(f'{SRC}/people/{f}').save(f'{OUT}/{f[:-4]}.webp', quality=82, method=6, exact=True)
    json.dump({**json.load(open(f'{SRC}/people/people.json')), 'bikes': json.load(open(f'{SRC}/people/bikes.json'))}, open(f'{OUT}/people.json', 'w'), separators=(',', ':'))

# Street sound. Loops are cross-faded into themselves so they repeat without a click.
if do('sound'):
    def loop(src, out, start, length, fade, volume):
        d = f'{DL}/snd/{src}'; subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(start), '-t', str(length + fade), '-i', d, '-filter_complex', f'[0:a]aformat=channel_layouts=stereo,asplit[a][b];[a]atrim=0:{fade},asetpts=PTS-STARTPTS[h];[b]atrim={fade}:{length + fade},asetpts=PTS-STARTPTS[t];[t][h]acrossfade=d={fade}:c1=qsin:c2=qsin,loudnorm=I={volume}:TP=-2', '-ar', '44100', '-b:a', '96k', f'{OUT}/{out}.mp3'], check=True)
    loop('842036_16719305.mp3', 'street', 2, 25, 2.5, -20); loop('854365_16878885.mp3', 'calm', 20, 32, 3, -22)
    for out, start, length in (('pass1', 2.6, 5.4), ('pass2', 20, 5.4)):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(start), '-t', str(length), '-i', f'{DL}/snd/450702_612689.mp3', '-af', f'highpass=f=60,volume=6dB,alimiter=limit=0.8,afade=t=in:d=0.7,afade=t=out:st={length - 1.4}:d=1.4', '-ac', '1', '-ar', '44100', '-b:a', '80k', f'{OUT}/{out}.mp3'], check=True)
    lines = json.load(open(f'{DL}/voice/out/lines.json', encoding='utf8'))
    for l in lines: shutil.copy(f"{DL}/voice/out/{l['id']}.mp3", f"{OUT}/say-{l['id']}.mp3")
    json.dump(lines, open(f'{OUT}/lines.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))

print(round(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) / 1e6, 1), 'MB in', len(os.listdir(OUT)), 'files')
