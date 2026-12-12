"""Writes placeholder PNG icons (stdlib only): accent square with a light ring. Replace with real art per app.
Run: py -I make-icons.py   (from this folder). Maskable icons keep the art inside the centre circle (radius 40%)."""
import struct, zlib, os, sys

ACCENT = (0x2F, 0x5B, 0xEA)
LIGHT = (0xF5, 0xF2, 0xEC)

def png(size, ring_frac):
    cx = cy = size / 2
    r_out, r_in = size * ring_frac, size * ring_frac * 0.62
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            d = ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2) ** .5
            row += bytes(LIGHT if r_in <= d <= r_out else ACCENT)
        rows.append(bytes(row))
    raw = b''.join(rows)
    def chunk(t, data):
        c = struct.pack('>I', len(data)) + t + data
        return c + struct.pack('>I', zlib.crc32(t + data) & 0xFFFFFFFF)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')

out = os.path.join(os.path.dirname(os.path.abspath(sys.argv[0])), 'icons')
os.makedirs(out, exist_ok=True)
for size in (192, 512):
    open(os.path.join(out, f'icon-{size}.png'), 'wb').write(png(size, 0.42))       # any: art fills most of the square
    open(os.path.join(out, f'maskable-{size}.png'), 'wb').write(png(size, 0.34))   # maskable: art inside the 40% safe circle
print('icons written to', out)
