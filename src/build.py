import pathlib, sys
root = pathlib.Path(__file__).parent
t = (root/'template.html').read_text()
dsp = (root/'dsp.js').read_text()
app = (root/'app.js').read_text()
kar = (root/'kar.js').read_text()
assert '/*DSP*/' in t and '/*APP*/' in t and '/*KAR*/' in app
app = app.replace('/*KAR*/', kar)
out = t.replace('/*DSP*/', dsp).replace('/*APP*/', app)
dst = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else root.parent)
dst.mkdir(parents=True, exist_ok=True)
(dst/'index.html').write_text(out)
print('wrote', dst/'index.html', len(out.encode()), 'bytes')
