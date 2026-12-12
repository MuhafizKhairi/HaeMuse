import asyncio, pathlib
from playwright.async_api import async_playwright

PROTO = pathlib.Path.home()/"workspace/haemuse/v4-design/prototipe-multiprovider.html"
OUT = pathlib.Path.home()/"workspace/haemuse/v4-design/shots"
OUT.mkdir(exist_ok=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=str(pathlib.Path.home()/".cache/ms-playwright/chromium-1248/chrome-linux64/chrome"), args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width":1240,"height":900})
        await pg.goto(PROTO.as_uri())
        await pg.wait_for_timeout(600)
        await pg.screenshot(path=str(OUT/"1-utama.png"))
        # kirim mention campuran
        await pg.fill("#input","@Opus Bansos @Gemini Hafiz bandingkan ide tema v0.4.0")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=str(OUT/"2-mention.png"))
        await pg.click(".send")
        await pg.wait_for_timeout(2600)
        await pg.screenshot(path=str(OUT/"3-balasan.png"))
        # modal tambah akun
        await pg.click(".add"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=str(OUT/"4-tambah.png"))
        await pg.click("text=Pakai API key"); await pg.wait_for_timeout(400)
        await pg.fill("#f-key","sk-contoh")
        await pg.click("text=Tes koneksi"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=str(OUT/"5-api.png"))
        await b.close()
        print("shots ok")
asyncio.run(main())
