"""Writes the app icons (stdlib only): one course line with a finished stop, the next stop (ring) and a locked stop. Anti-aliased by 3x3 supersampling.
Run: py -I make-icons.py   (from this folder). Maskable icons keep the art inside the centre circle (radius 40%)."""
import struct, zlib, os, sys

BG, AMBER, GREY = (0x0E, 0x14, 0x20), (0xF5, 0xBC, 0x4E), (0x73, 0x83, 0x9B)
SS = 3

def png(size, scale):
    c = size / 2
    R = size * scale              # half the height of the art
    def hit(x, y):                # colour at a point; the line runs top to bottom, the next stop is in the middle
        x, y = (x - c) / R, (y - c) / R
        d = (x * x + y * y) ** .5
        if d <= .36: return BG if d <= .17 else AMBER
        d = (x * x + (y + .8) ** 2) ** .5
        if d <= .2: return AMBER
        d = (x * x + (y - .8) ** 2) ** .5
        if d <= .2: return BG if d <= .11 else GREY
        if abs(x) <= .1 and -.8 <= y <= 0: return AMBER
        if abs(x) <= .05 and 0 < y <= .8: return GREY
        return BG
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            px = [hit(x + (i + .5) / SS, y + (j + .5) / SS) for i in range(SS) for j in range(SS)]
            row += bytes(round(sum(p[k] for p in px) / len(px)) for k in range(3))
        rows.append(bytes(row))
    raw = b''.join(rows)
    def chunk(t, data):
        c = struct.pack('>I', len(data)) + t + data
        return c + struct.pack('>I', zlib.crc32(t + data) & 0xFFFFFFFF)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')

out = os.path.join(os.path.dirname(os.path.abspath(sys.argv[0])), 'icons')
os.makedirs(out, exist_ok=True)
for size in (192, 512):
    open(os.path.join(out, f'icon-{size}.png'), 'wb').write(png(size, 0.36))       # any: art fills most of the square
    open(os.path.join(out, f'maskable-{size}.png'), 'wb').write(png(size, 0.31))   # maskable: art inside the 40% safe circle
print('icons written to', out)
