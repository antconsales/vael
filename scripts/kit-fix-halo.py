# Toglie l'alone scuro attorno a un pezzo del kit (resto dello sfondo del dipinto): i pixel scuri entro 15 pixel
# dal bordo trasparente, raggiungibili dal fuori passando solo per pixel scuri. Da rifare dopo ogni kit-build.py.
# Uso: python scripts/kit-fix-halo.py felce   (una volta sola per pezzo: rifarlo due volte mangia il bordo)
import sys
from collections import deque
import numpy as np
from PIL import Image, ImageFilter
path = 'public/assets/kit/%s.webp' % sys.argv[1]
im = Image.open(path).convert('RGBA'); a = np.array(im).astype(np.float32)
H, W = a.shape[:2]
lum = 0.3 * a[..., 0] + 0.59 * a[..., 1] + 0.11 * a[..., 2]
outside = a[..., 3] < 8
passable = outside | (lum < 78) | (a[..., 3] < 200)
depth = np.full((H, W), -1, int); q = deque()
for y in range(H):
    for x in range(W):
        if outside[y, x]: depth[y, x] = 0; q.append((y, x))
while q:
    y, x = q.popleft()
    if depth[y, x] >= 15: continue
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ny, nx = y + dy, x + dx
        if 0 <= ny < H and 0 <= nx < W and depth[ny, nx] < 0 and passable[ny, nx]: depth[ny, nx] = depth[y, x] + 1; q.append((ny, nx))
alpha = a[..., 3].copy(); alpha[depth > 0] = 0
soft = np.array(Image.fromarray(alpha.astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32)
out = np.array(im); out[..., 3] = np.minimum(soft, alpha).astype(np.uint8)
Image.fromarray(out, 'RGBA').save(path, quality=90, method=6)
print(path, 'pixel tolti:', int((depth > 0).sum()))
