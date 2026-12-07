import cv2
import numpy as np
from analyze_colors import analyze
# Transparent background and uniform synthetic garment region.
for rgb, expected in [((32,32,32),"черный"),((68,110,170),"синий"),((245,245,242),"белый")]:
    im=np.zeros((200,160,4),dtype=np.uint8)
    im[15:185,25:135,:3]=rgb[::-1]
    im[15:185,25:135,3]=255
    result=analyze(im,"shirt")
    assert result["color"]==expected,result
# No foreground and invalid image must be rejected.
assert analyze(np.zeros((200,160,4),dtype=np.uint8))["color"] is None
assert analyze(None)["color"] is None
print("5 synthetic color checks passed")
