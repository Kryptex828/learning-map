"""Writes the app icons (stdlib only): a progress ring (10 of 14) with a centre dot, teal on the dark background. Anti-aliased by 3x3 supersampling.
Run: py -I make-icons.py   (from this folder). Maskable icons keep the art inside the centre circle (radius 40%)."""
import struct, zlib, os, sys, math

BG = (0x0D, 0x11, 0x17)
TEAL = (0x5F, 0xD3, 0xC6)
SS = 3

def png(size, scale):
    cx = cy = size / 2
    R = size * scale              # outer radius of the progress ring
    T = R * .30                   # ring thickness
    sweep = 360 * 10 / 14         # 10 of 14 sessions, like the app's ring
    def cover(x, y):
        d = ((x - cx) ** 2 + (y - cy) ** 2) ** .5
        if d <= R * .26: return 1                      # centre dot
        if not (R - T <= d <= R): return 0
        ang = (math.degrees(math.atan2(x - cx, cy - y)) + 360) % 360   # clockwise from 12 o'clock
        return 1 if ang <= sweep else .22                # done arc solid, rest faint
    def hit(x, y): return cover(x, y)
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            n = sum(hit(x + (i + .5) / SS, y + (j + .5) / SS) for i in range(SS) for j in range(SS)) / (SS * SS)
            row += bytes(round(BG[k] + (TEAL[k] - BG[k]) * n) for k in range(3))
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
