import sys
from playwright.sync_api import sync_playwright
from PIL import Image
ts=[float(x) for x in sys.argv[1:]]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1080,"height":1920})
    errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto("file:///home/claude/vid1/index.html"); pg.wait_for_timeout(800)
    ims=[]
    for t in ts:
        pg.evaluate(f"frame({t})"); pg.screenshot(path=f"/tmp/f.jpg",type="jpeg",quality=85); ims.append(Image.open("/tmp/f.jpg").resize((360,640)).copy())
    print(errs)
    b.close()
sheet=Image.new("RGB",(360*len(ims),640))
for i,im in enumerate(ims): sheet.paste(im,(i*360,0))
sheet.save("/home/claude/vid1/sheet.jpg",quality=85)
