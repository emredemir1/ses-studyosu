import pathlib, sys
root = pathlib.Path(__file__).parent
t = (root/'template.html').read_text()
dsp = (root/'dsp.js').read_text()
app = (root/'app.js').read_text()
kar = (root/'kar.js').read_text()
calis = (root/'calis.js').read_text()
pv = (root/'pv.js').read_text()
ezgi = (root/'ezgi.js').read_text()
dinle = (root/'dinle.js').read_text()
sende = (root/'sende.js').read_text()
assert '/*DSP*/' in t and '/*APP*/' in t and '/*PV*/' in t and '/*KAR*/' in app and '/*CALIS*/' in app and '/*DINLE*/' in app and '/*SENDE*/' in app and '/*EZGI*/' in t and '</script' not in pv
app = app.replace('/*DINLE*/', dinle).replace('/*SENDE*/', sende).replace('/*KAR*/', kar).replace('/*CALIS*/', calis)
out = t.replace('/*PV*/', pv).replace('/*EZGI*/', ezgi).replace('/*DSP*/', dsp).replace('/*APP*/', app)
dst = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else root.parent)
dst.mkdir(parents=True, exist_ok=True)
(dst/'index.html').write_text(out)
print('wrote', dst/'index.html', len(out.encode()), 'bytes')
