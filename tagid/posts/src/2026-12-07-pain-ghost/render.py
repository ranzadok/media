import asyncio, pathlib, sys
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).parent
out = sys.argv[1]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width":1080,"height":1350}, device_scale_factor=1)
        await pg.goto(here.joinpath("index.html").as_uri())
        await pg.evaluate("document.fonts.ready")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=out, type="jpeg", quality=92)
        await b.close()
asyncio.run(main())
