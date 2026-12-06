import base64, pathlib, re
SRC = pathlib.Path('/workspace/horror-game')
VENDOR = pathlib.Path('/tmp/vendor')
js = (SRC / 'game.js').read_text(encoding='utf-8')
html = (SRC / 'index.html').read_text(encoding='utf-8')
assert '</script' not in js, '</script trouvé dans game.js'

def b64(data):
    return base64.b64encode(data).decode()

def fileuri(path):
    return 'data:text/javascript;base64,' + b64(pathlib.Path(path).read_bytes())

def modeluri(path):
    return 'data:model/gltf-binary;base64,' + b64(pathlib.Path(path).read_bytes())

# bundle addons : BufferGeometryUtils + GLTFLoader (imports 'three' fusionnés, import relatif retiré)
bg = (VENDOR / 'BufferGeometryUtils.js').read_text(encoding='utf-8')
gl = (VENDOR / 'GLTFLoader.js').read_text(encoding='utf-8')
gl = gl.replace("import { toTrianglesDrawMode } from '../utils/BufferGeometryUtils.js';", '')
assert 'BufferGeometryUtils' not in gl

def split_three_import(src):
    m = re.search(r"import\s*\{([^}]*)\}\s*from\s*'three';", src, re.S)
    names = [n.strip() for n in m.group(1).split(',') if n.strip()]
    return names, src[:m.start()] + src[m.end():]

bg_names, bg_body = split_three_import(bg)
gl_names, gl_body = split_three_import(gl)
merged_names = list(dict.fromkeys(bg_names + gl_names))
assert len(merged_names) == len(set(merged_names))
bundle = 'import {\n  ' + ',\n  '.join(merged_names) + ",\n} from 'three';\n" + bg_body + '\n' + gl_body

three_b64 = b64((VENDOR / 'three.module.js').read_bytes())

AUDIO_MIME = {'.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg'}
sounds_dir = SRC / 'sounds'
sound_entries = []
for f in sorted(sounds_dir.iterdir()):
    if f.suffix in AUDIO_MIME:
        sound_entries.append(f"    {f.stem}: 'data:{AUDIO_MIME[f.suffix]};base64,{b64(f.read_bytes())}',")
sounds_js = 'sounds: {\n' + '\n'.join(sound_entries) + '\n  }'

embed = ('window.__EMBED__ = {\n'
         f"  gltfloader: 'data:text/javascript;base64,{b64(bundle.encode())}',\n"
         f"  skeletonutils: '{fileuri(VENDOR / 'SkeletonUtils.js')}',\n"
         f"  vestige2: '{modeluri(SRC / 'models' / 'vestige-rigged.glb')}',\n"
         f"  veilleur2: '{modeluri(SRC / 'models' / 'veilleur2.glb')}',\n"
         f"  lantern: '{modeluri(SRC / 'models' / 'lantern.glb')}',\n"
         f"  chair: '{modeluri(SRC / 'models' / 'chair.glb')}',\n"
         f"  vestige: '{modeluri(SRC / 'models' / 'CesiumMan.glb')}',\n"
         f"  crawler: '{modeluri(SRC / 'models' / 'Fox.glb')}',\n"
         f"  pistol: '{modeluri(SRC / 'models' / 'm1911-pistol.glb')}',\n"
         f"  shotgun: '{modeluri(SRC / 'models' / 'q-guns50-shotgun-1.glb')}',\n"
         f"  debris: '{modeluri(SRC / 'models' / 'debris-chunks.glb')}',\n"
         f"  wallbreach: '{modeluri(SRC / 'models' / 'wall-breach.glb')}',\n"
         f"  ammocrate: '{modeluri(SRC / 'models' / 'ammo-crate.glb')}',\n"
         f"  {sounds_js},\n"
         '};')

# importmap : three -> embarqué (les addons importent le bare specifier 'three')
standalone = re.sub(
    r'\{\s*"imports"\s*:\s*\{\s*"three"\s*:\s*"[^"]+"\s*\}\s*\}',
    '{ "imports": { "three": "data:text/javascript;base64,' + three_b64 + '" } }',
    html, count=1)
assert standalone != html, 'importmap non trouvé'

module = '<script type="module">\n' + js + '\n</script>'
standalone = standalone.replace('<script type="module" src="game.js"></script>',
                                '<script>\n' + embed + '\n</script>\n' + module)
assert module in standalone
out = SRC / 'asile-nuit-13.html'
out.write_text(standalone, encoding='utf-8')
print('standalone 100% autonome:', out.stat().st_size, 'octets')
