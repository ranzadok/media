import json,base64,time
from playwright.sync_api import sync_playwright
Q={"b":"אבי שיפוצים","n":"1043","c":"יוסי","ci":"חולון","d":"30.12.2026","u":"13.1.2027","t":2537,"s":2150,"vt":387,"dp":0,
   "l":[["ברז מטבח","",1,350,0,350],["ניאגרה","",2,900,0,1800]]}
h="j"+base64.urlsafe_b64encode(json.dumps(Q,ensure_ascii=False).encode()).decode().rstrip("=")
with sync_playwright() as p:
  b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=3,locale='he-IL')
  c.route("**/config.js",lambda r:r.fulfill(body="",content_type="text/javascript"))
  pg=c.new_page();pg.on("pageerror",lambda e:print("E",str(e)[:300]))
  pg.goto("http://127.0.0.1:8766/q/index.html#"+h);pg.wait_for_timeout(1500)
  pg.screenshot(path='shots/q_full.png',full_page=True)
  pg.locator("section.card").first.screenshot(path='shots/q_card.png')
  sig=pg.evaluate("""()=>{const c=document.createElement('canvas');c.width=600;c.height=200;const x=c.getContext('2d');x.lineWidth=6;x.lineCap='round';x.strokeStyle='#10131A';x.beginPath();
   x.moveTo(60,140);x.bezierCurveTo(100,40,140,40,150,130);x.bezierCurveTo(170,60,210,50,230,120);x.bezierCurveTo(260,170,300,60,340,100);x.bezierCurveTo(380,140,430,80,520,90);x.stroke();return c.toDataURL()}""")
  key="tagid-approved:"+Q["b"]+":"+Q["n"]
  pg.evaluate("([k,v])=>localStorage.setItem(k,v)",[key,json.dumps({"name":"יוסי","at":int(time.time()*1000),"sig":sig,"up":[]})])
  pg.reload();pg.wait_for_timeout(1500)
  pg.screenshot(path='shots/q_done_full.png',full_page=True)
  pg.locator("section.card.done").screenshot(path='shots/q_done.png')
  b.close()
