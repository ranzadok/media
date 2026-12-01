import sys, os, asyncio
from playwright.async_api import async_playwright

# usage: shoot.py stills | shoot.py full
mode = sys.argv[1]
PAGE = sys.argv[2] if len(sys.argv)>2 else "index.html"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "frames" if mode == "full" else "stills")
os.makedirs(OUT, exist_ok=True)
FPS = 30

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1080, "height": 1920})
        await pg.goto("file://" + os.path.join(HERE, PAGE))
        await pg.evaluate("document.fonts.ready")
        dur = await pg.evaluate("window.DUR")
        if mode == "stills":
            for t in [0, 2.0, 5.5, 9.8, 13.2, 16.8, 20.5]:
                await pg.evaluate(f"render({t})")
                await pg.screenshot(path=os.path.join(OUT, f"s_{t}.jpg"), type="jpeg", quality=80)
        else:
            n = int(dur * FPS)
            for i in range(n):
                await pg.evaluate(f"render({i/FPS})")
                await pg.screenshot(path=os.path.join(OUT, f"f_{i:04d}.jpg"), type="jpeg", quality=92)
            print(n)
        await b.close()

asyncio.run(main())
