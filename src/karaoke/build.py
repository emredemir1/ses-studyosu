"""Karaoke sayfalarını tek dosyaya indirir: python3 src/karaoke/build.py [hedef klasör]"""
import pathlib, sys
here = pathlib.Path(__file__).parent
root = here.parent
dst = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else root.parent)
dst.mkdir(parents=True, exist_ok=True)
read = lambda p: p.read_text(encoding='utf-8')
parts = {'/*DSP*/': read(root / 'dsp.js'), '/*SES*/': read(here / 'ses.js')}
for page, own in (('kulaklik', {'/*KULAKLIK*/': 'kulaklik.js'}), ('karaoke', {'/*NOTA*/': 'nota.js', '/*KAYIT*/': 'kayit.js', '/*KARAOKE*/': 'karaoke.js'})):
    f = here / (page + '.html')
    if not f.exists():
        continue
    t = read(f)
    for k, v in {**parts, **{k: read(here / n) for k, n in own.items()}}.items():
        if k in t:
            assert '</script' not in v, k
            t = t.replace(k, v)
    (dst / (page + '.html')).write_text(t, encoding='utf-8')
    print('wrote', dst / (page + '.html'), len(t.encode()), 'bytes')
