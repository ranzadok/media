import json,time,sys
from playwright.sync_api import sync_playwright
now=int(time.time()*1000);D=864e5
S={"biz":"דני אינסטלציה","name":"דני","pl":[{"n":"ברז מטבח","p":350},{"n":"ניאגרה","p":900}],"fuAuto":True,
 "quotes":[
 {"client":"יוסי","total":2537,"number":"1042","city":"חולון","phone":"0500000000","status":"sent","sentAt":now-4*D,"openedAt":time.strftime('%Y-%m-%dT%H:%M:%S',time.localtime(time.time()-40)),"fu":0,"date":"2026-12-22","inc":False,"items":[{"name":"ברז מטבח","price":350,"qty":1,"discount":0},{"name":"ניאגרה","price":900,"qty":2,"discount":0}]},
 {"client":"דנה","total":1180,"number":"1041","city":"בת ים","phone":"0500000001","status":"won","sentAt":now-6*D,"openedAt":"2026-12-20T09:00:00","date":"2026-12-20","inc":False,"items":[{"name":"ברז מטבח","price":1000,"qty":1,"discount":0}]},
 ]}
with sync_playwright() as p:
  b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=3,locale='he-IL')
  c.route("**/config.js",lambda r:r.fulfill(body="",content_type="text/javascript"))
  pg=c.new_page();pg.on("console",lambda m:print("C",m.type,m.text[:200]));pg.on("pageerror",lambda e:print("E",str(e)[:300]));pg.goto("http://127.0.0.1:8765/index.html");pg.wait_for_timeout(800)
  pg.evaluate("s=>{localStorage.setItem('tagid:data/users/local/tagid',JSON.stringify(s))}",S);pg.reload();pg.wait_for_timeout(1500)
  pg.screenshot(path='shots/home.png')
  pg.get_by_text("ההצעות (2)").click();pg.wait_for_timeout(2500);pg.wait_for_timeout(100);pg.screenshot(path="shots/list.png")
  pg.wait_for_timeout(4500)
  el=pg.locator(".qw.open").first;el.scroll_into_view_if_needed();pg.wait_for_timeout(300);el.screenshot(path="shots/row.png")
  pg.evaluate("document.querySelector('.qw.open').scrollIntoView({block:'center'})");pg.wait_for_timeout(300);pg.screenshot(path="shots/list2.png")
  b.close()
