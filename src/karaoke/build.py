"""Karaoke sayfalarını tek dosyaya indirir: python3 src/karaoke/build.py [hedef klasör]"""
import pathlib, re, shutil, subprocess, sys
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
    # dosyalar tek tek doğru olsa da birleşince iki ad çakışabilir, o zaman sayfa hiç açılmaz
    for js in re.findall(r'<script>(.*?)</script>', t, re.S) if shutil.which('node') else ():
        r = subprocess.run(['node', '--check', '-'], input=js, text=True, capture_output=True)
        assert r.returncode == 0, page + '.html: ' + r.stderr
    (dst / (page + '.html')).write_text(t, encoding='utf-8')
    print('wrote', dst / (page + '.html'), len(t.encode()), 'bytes')
