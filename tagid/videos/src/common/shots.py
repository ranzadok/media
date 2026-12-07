import sys
from playwright.sync_api import sync_playwright
d=sys.argv[1]; ts=[float(x) for x in sys.argv[2].split(',')]
from PIL import Image
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1080,"height":1920})
    pg.goto(f"file:///home/claude/vid2/{d}/index.html"); pg.wait_for_timeout(700)
    ims=[]
    for t in ts:
        pg.evaluate(f"frame({t})"); pg.screenshot(path=f"/tmp/s.png"); ims.append(Image.open("/tmp/s.png").convert("RGB").resize((360,640)))
    b.close()
W=Image.new("RGB",(360*len(ims),640),"white")
for i,im in enumerate(ims): W.paste(im,(360*i,0))
W.save(f"/home/claude/vid2/{d}_sheet.jpg",quality=85)
