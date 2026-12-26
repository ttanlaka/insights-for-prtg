# Packs the rendered pictures into one small file for the app.
# python pack.py <folder with the PNG files> <art3d.ts>
import base64, glob, io, json, os, sys
from PIL import Image

src, target = sys.argv[1], sys.argv[2]
lights, rows = json.load(open(src + '/lights.json')), []
for p in sorted(glob.glob(src + '/*.png')):
    kind = os.path.basename(p)[:-4]
    b = io.BytesIO()
    Image.open(p).resize((184, 184), Image.LANCZOS).save(b, 'WEBP', quality=82, method=6)
    rows.append(f"  {kind}: ['{base64.b64encode(b.getvalue()).decode()}', {json.dumps(lights[kind])}],\n")
text = "// Made by art/devices.py and art/pack.py. Do not edit.\n/** A picture for each kind of device, and where its status lights are. */\nexport const ART3D: Record<string, [string, [number, number][]]> = {\n" + ''.join(rows) + "};\n"
open(target, 'w', newline='\n').write(text)
print(len(rows), 'pictures,', len(text) // 1024, 'KB')
