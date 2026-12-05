import subprocess
from playwright.sync_api import sync_playwright
FPS=30; DUR=22.5; N=int(FPS*DUR)
ff=subprocess.Popen(["ffmpeg","-y","-loglevel","error","-f","image2pipe","-framerate",str(FPS),"-c:v","mjpeg","-i","-","-c:v","libx264","-preset","veryfast","-crf","18","-pix_fmt","yuv420p","-movflags","+faststart","tagid-pain-evening.tmp.mp4"],stdin=subprocess.PIPE)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1080,"height":1920})
    pg.goto("file:///home/claude/vid1/index.html"); pg.wait_for_timeout(800)
    for i in range(N):
        pg.evaluate(f"frame({i/FPS})")
        ff.stdin.write(pg.screenshot(type="jpeg",quality=92))
    b.close()
ff.stdin.close(); assert ff.wait()==0
