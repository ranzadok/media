import sys,subprocess,os
from playwright.sync_api import sync_playwright
d=sys.argv[1]; DUR=float(sys.argv[2]); FPS=30; N=int(FPS*DUR)
tmp=f"/home/claude/vid2/{d}/video.tmp.mp4"
ff=subprocess.Popen(["ffmpeg","-y","-loglevel","error","-f","image2pipe","-framerate",str(FPS),"-c:v","mjpeg","-i","-","-c:v","libx264","-preset","veryfast","-crf","18","-pix_fmt","yuv420p","-movflags","+faststart",tmp],stdin=subprocess.PIPE)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1080,"height":1920})
    pg.goto(f"file:///home/claude/vid2/{d}/index.html"); pg.wait_for_timeout(800)
    for i in range(N):
        pg.evaluate(f"frame({i/FPS})"); ff.stdin.write(pg.screenshot(type="jpeg",quality=92))
    b.close()
ff.stdin.close(); assert ff.wait()==0
os.rename(tmp,f"/home/claude/vid2/{d}/video.mp4")
