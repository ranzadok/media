/* נוצר אוטומטית מהאפליקציה (build-nlu.sh). לא לערוך ידנית. */
(function(){ "use strict"; const S={pl:[]};
/* Local parser: understands the common phrasing and matches ONLY the price list. Never invents a price. */
const NUMW={"אחד":1,"אחת":1,"שעתיים":2,"פעמיים":2,"שני":2,"שתי":2,"שניים":2,"שתיים":2,"שלוש":3,"שלושה":3,"ארבע":4,"ארבעה":4,"חמש":5,"חמישה":5,"שש":6,"שישה":6,"שבע":7,"שבעה":7,"שמונה":8,"תשע":9,"תשעה":9,"עשר":10,"עשרה":10,"עשרים":20,"שלושים":30,"ארבעים":40,"חמישים":50};
const WEAKW=new Set(["החלפת","החלפה","להחליף","התקנת","התקנה","להתקין","תיקון","לתקן","פתיחת","לפתוח","ניקוי","לנקות","צביעת","לצבוע","פירוק","לפרק","הוספת","להוסיף","עבודת","עבודה","חדש","חדשה","שעה","לשעה","למ״ר","מ״ר","מטר","למטר","ליחידה","יחידה"].map(w=>stem(w)));
const STOP=new Set(["צריך","צריכים","רוצה","גם","עוד","את","של","עם","פה","שם","לו","לה","להם","כל","זה","הזה","יש","היה","גם","אחד","אחת"]);
function stem(w){ w=w.replace(/[^\u05D0-\u05EA0-9]/g,""); if(w.length>3 && /^[והבלמש]/.test(w)) w=w.slice(1); if(w.length>3 && /^[הבל]/.test(w) && w.length>4) w=w.slice(1); if(w.length>4 && /(ים|ות)$/.test(w)) w=w.slice(0,-2); else if(w.length>3 && /ה$/.test(w)) w=w.slice(0,-1); return w.replace(/[ךםןףץ]$/,c=>({ך:"כ",ם:"מ",ן:"נ",ף:"פ",ץ:"צ"})[c]); }
/* אותה מילה גם כשנשארה אות שימוש בהתחלה (מדף/מדפים, מלצר/מלצרים) */
const sameW = (a,b) => { if(a===b) return true; const suf=x=>[x, x.replace(/(ימ|ות)$/,""), x.length>3 ? x.replace(/[תה]$/,"") : x].filter(y=>y.length>=2); const pre=x=>(x.length>2 && /^[מהבלושכ]/.test(x)) ? x.slice(1) : null; for(const x of suf(a)) for(const y of suf(b)){ if(x===y || pre(x)===y || x===pre(y)) return true; } return fuzzyW(a,b); };
/* התאמה סלחנית: "שנתי"="שנה", "חודשית"="חודש", "ניקיון"="נקיון", טעות הקלדה אחת במילה ארוכה. מספרים ("שני", "שתי") לא נחשבים מילה */
const NUMSET=new Set(["אחד","אחת","שני","שתי","שניים","שתיים","שלוש","שלושה","ארבע","ארבעה","חמש","חמישה","שש","שישה","שבע","שבעה","שמונה","תשע","תשעה","עשר","עשרה"]);
function coreW(x){ x=x.replace(/[ךםןףץ]/g,c=>({ך:"כ",ם:"מ",ן:"נ",ף:"פ",ץ:"צ"})[c]); for(let k=0;k<2 && x.length>2;k++){ const y=x.replace(/(יות|ית|יימ|ימ|ות|י|ה|ת)$/,""); if(y===x||y.length<2) break; x=y; } return x[0]+x.slice(1).replace(/[יו]/g,""); }
function fuzzyW(a,b){ if(a.length<3||b.length<3||NUMSET.has(a)||NUMSET.has(b)) return false;
  /* "סתימא" במקום "סתימה" */
  if(a.length>=4 && b.length>=4 && a.slice(0,-1)===b.slice(0,-1) && /[אה]$/.test(a) && /[אה]$/.test(b)) return true;
  /* אותו שורש: מותר שלאחת המילים יהיו אותיות י/ו נוספות ("ניקיון"/"נקיון"), אבל לא שלכל אחת תהיה אות אחרת ("עורכי"/"עריכה") */
  const fin=x=>x.replace(/[ךםןףץ]/g,c=>({ך:"כ",ם:"מ",ן:"נ",ף:"פ",ץ:"צ"})[c]); const strip=x=>{ x=fin(x); for(let k=0;k<2 && x.length>2;k++){ const y=x.replace(/(יות|ית|יימ|ימ|ות|י|ה|ת)$/,""); if(y===x||y.length<2) break; x=y; } return x; };
  const sub=(s,l)=>{ let i=0; for(const ch of l){ if(ch===s[i]) i++; } return i===s.length; };
  const sa=strip(a), sb=strip(b), ca=coreW(a), cb=coreW(b); if(ca.length>=2 && ca===cb && (sub(sa,sb)||sub(sb,sa))) return true;
  if(a.length>=6 && b.length>=6 && Math.abs(a.length-b.length)<=1){ let i=0,j=0,d=0; while(i<a.length&&j<b.length){ if(a[i]===b[j]){i++;j++;continue;} if(++d>1) return false; if(a.length>b.length) i++; else if(b.length>a.length) j++; else {i++;j++;} } return d+(a.length-i)+(b.length-j)<=1; }
  return false; }
const toks = t => t.split(/\s+/).map(stem).filter(w=>w.length>1 && !STOP.has(w));
function numIn(t){ const m=t.match(/\d+(?:\.\d+)?/); if(m) return Number(m[0]); for(const w of t.split(/\s+/)){ const k=w.replace(/^ו/,""); if(NUMW[k]) return NUMW[k]; } return null; }

/* ===== הבנת דיבור חופשי =====
   שמות פרטיים וערים נפוצים, כדי לזהות לקוח ועיר גם בלי מילת מפתח ("לשרה מנתניה", "דני צריך", "אצל חיים בפתח תקווה") */
const NAMES=new Set("אבי אברהם אהרון אודי אור אורי אורית אורנה אורן אושרת איגור איילת איל אילנה אילן איתי איתן אלי אליהו אליאור אלון אלונה אלכס אלעד אמיר אסף אסתר אפרת אריאל אריה בועז בן בני ברק בתיה גאיה גבי גדי גיא גיל גילה גלית דבורה דוד דורית דורון דין דן דנה דני דניאל דנית הדס הדר הילה הלל זיו זהבה חגית חוה חיים חן חנה חני טל טליה טובה יאיר יגאל יהודה יהונתן יואב יואל יובל יוני יוסי יוסף יעל יעקב יצחק ירון ישראל כרמית כרמל לאה ליאור ליאת לימור לירון ליה מאיר מור מוטי מורן מיכל מיכאל מירב מירי מלכה מנחם משה מתן נדב נועה נוי נועם ניר נחום נטע נעמה נתן סיגל סיון ספיר עדי עדן עומר עוז עידו עידן עינב עמית עמרי ענבל ענת עפרה פנינה צחי ציון קובי קרן רביד רבקה רוני רונית רונן רועי רז רחל רינה רון רותם רות רמי רן רפי שגיא שולה שחר שי שירה שירן שלום שלומי שלמה שמעון שמואל שני שרה שרון שרית תום תומר תמר תמי".split(" "));
/* שמות שהם גם מילים רגילות: נחשבים שם רק אחרי "אצל/של/לקוח" או עם ל' בתחילה */
const WORDY_NAMES=new Set(["אור","בן","בני","ברק","גיל","דן","טל","ליה","מור","נוי","עוז","רז","שי","שני","תום","ציון","שלום","ישראל","כרמל","עדן","זיו","שחר","הלל","מתן","דוד","חיים","אלון","הדר","גיא","ניר","תמר","אריה","מלכה","שלמה","רותם","הדס","יובל","עמית","נועם","מאיר","ספיר","עדי","עומר","חן","אורן","רן","אריאל"]);
const L_AMBIG=new Set(["בן","גיל","אור","שני","שי","רז","עוז","שלום","ציון","ישראל","כרמל","חיים","דן","טל","מור","נוי","תום","בני","ברק","ליה","חן","רן"]);
const SURN=/^(כהן|לוי|לוין|לביא|לנדאו|לפיד|לרנר|מזרחי|פרץ|ביטון|דהן|אברהם|פרידמן|אזולאי|כץ|יוסף|עמר|אוחיון|חדד|גבאי|שפירא|גולן|אלון|רוזן|נחום|אדרי|מלכה|ישראלי|שטרן|ברגר|מלול|אוחנה|סויסה|וקנין|בוזגלו|אלמוג|שרעבי|טייב|זכאי|חזן|סבג|עזרא|שלום|דוד|יעקב|חיים|משה|בן|בר|מור|שחר|גל|רוזנברג|גרינברג|קליין|וייס|שוורץ|גולדברג|אשכנזי|סעדה|זוהר|נגר|חיון|עטיה|טל|צדוק)$/;
const CITIES=["תל אביב","ירושלים","חיפה","ראשון לציון","ראשון","פתח תקווה","פתח תקוה","אשדוד","נתניה","באר שבע","חולון","בני ברק","רמת גן","רמת השרון","אשקלון","רחובות","בת ים","הרצליה","כפר סבא","חדרה","מודיעין","נצרת","לוד","רמלה","רעננה","רהט","גבעתיים","הוד השרון","קריית גת","קרית גת","קריית אתא","קרית אתא","נהריה","עכו","אילת","טבריה","צפת","כרמיאל","עפולה","דימונה","ערד","יבנה","אור יהודה","יהוד","נס ציונה","ראש העין","שדרות","נתיבות","אופקים","קריית שמונה","קרית שמונה","מעלות","בית שמש","בית שאן","אריאל","מעלה אדומים","ביתר עילית","גדרה","קריית מלאכי","קרית מלאכי","זכרון יעקב","פרדס חנה","קיסריה","טירת כרמל","נשר","קריית ביאליק","קרית ביאליק","קריית ים","קרית ים","קריית מוצקין","קרית מוצקין","יקנעם","מגדל העמק","שוהם","גבעת שמואל","קריית אונו","קרית אונו","אלעד","טייבה","אום אל פחם","באקה","כפר יונה","אבן יהודה","קדימה","תל מונד","גן יבנה","מבשרת ציון","מיתר","להבים","עומר","יבנאל","קצרין","גני תקווה","אזור","סביון","כפר שמריהו","מזכרת בתיה","קרית עקרון","באר יעקב","נתיבות","ירוחם","מצפה רמון","טבעון","קרית טבעון","נוף הגליל","עתלית","בנימינה","אור עקיבא","חריש","צור יגאל","כוכב יאיר","אלפי מנשה","אפרת","גבעת זאב"];
const CITY_SET=new Set(CITIES);
const CITY_RE=new RegExp("(^|\\s)([מב])?("+CITIES.slice().sort((a,b)=>b.length-a.length).map(c=>c.replace(/ /g,"\\s+")).join("|")+")(?=\\s|$|[,.])");
const MULTI=/^(פתח|ראשון|בני|רמת|באר|כפר|הוד|בית|קרית|קריית|ראש|נס|מעלה|בת|אור|גבעת|תל|זכרון|נווה|מגדל|גני|אבן|כרמי|מבשרת|פרדס|רמות|נוף|מצפה|שדה|גן|טירת|עין|קיבוץ|מושב)$/;
/* פועל → שם העבודה כמו שהוא נכתב במחירון */
const VERB_NOUN={"לשתול":["שתילת"],"לגזום":["גיזום"],"לרצף":["ריצוף"],"לאטום":["איטום"],"לנקות":["ניקוי","ניקיון"],"מנקה":["ניקוי","ניקיון"],"להתקין":["התקנת"],"לשים":["התקנת"],"להרכיב":["התקנת","הרכבת"],"להחליף":["החלפת"],"לצבוע":["צביעת","צבע"],"לסייד":["צביעת"],"לתקן":["תיקון"],"לסדר":["תיקון"],"לפרק":["פירוק"],"לפנות":["פינוי"],"לרצף":["ריצוף"],"לצלם":["צילום"],"לאפר":["איפור"],"לגזום":["גיזום"],"להדביר":["הדברה"],"לבדוק":["בדיקת"],"להוביל":["הובלת"],"להעביר":["הובלת","העתקת"],"לשפץ":["שיפוץ"],"ללכוד":["לכידת"],"לפתוח":["פתיחת"],"לארוז":["אריזה"],"לערוך":["עריכה"],"למלא":["מילוי"]};
/* מילים שאנשים אומרים במקום המילה שבמחירון */
const SYN_MAP={"מנורה":"תאורה","מנורות":"תאורה","נברשת":"תאורה","ספוט":"תאורה","ספוטים":"תאורה","שיער":"תסרוקת","סירוק":"תסרוקת","גוקים":"הדברה","מקקים":"הדברה","תיקנים":"הדברה","פשפשים":"הדברה","פן":"תסרוקת","צבע":"צביעת","נקיון":"ניקוי","ניקיון":"ניקוי","ניקוי":"ניקיון","הובלה":"הובלת","העברה":"הובלת","מנוי":"חבילה"};
/* סוגי אירועים: מתחברים לפריט "אירוע" במחירון, אבל רק כהקשר */
const UNIT_SYN={"אנשים":"אדם","איש":"אדם","סועדים":"אדם","אורחים":"אדם","משתתפים":"אדם"};
const EVENT_W=new Set(["חתונה","חתונת","ברמצווה","בתמצווה","ברית","בריתה","יומולדת","מסיבה","מסיבת","כנס","חינה","חגיגה","אירועים"]);
const DESC_U=/^(חדרים|חדר|קומות|קומה|ילדים|ילד|אנשים|איש|אורחים|שנים|שנה|נפשות|משתתפים|סועדים|מר|מטר|מטרים|קוב|ליטר|אינץ|כס|ימים|יום|פעמים|שעות|שעה|דקות|קילו|קג|טון)$/;
const exactW=(a,b)=>{ if(a===b) return true; const suf=x=>[x, x.replace(/(ימ|ות)$/,""), x.length>3 ? x.replace(/[תה]$/,"") : x].filter(y=>y.length>=2); const pre=x=>(x.length>2 && /^[מהבלושכ]/.test(x)) ? x.slice(1) : null; for(const x of suf(a)) for(const y of suf(b)){ if(x===y || pre(x)===y || x===pre(y)) return true; } return false; };
/* מספרים במילים → ספרות: "חמישה עשר" → 15, "ושני" → ו2, "לארבעה" → ל4, "שעתיים" → 2 שעות, "אלף חמש מאות" → 1500 */
const NU={"אחד":1,"אחת":1,"שניים":2,"שתיים":2,"שני":2,"שתי":2,"שלוש":3,"שלושה":3,"שלושת":3,"ארבע":4,"ארבעה":4,"ארבעת":4,"חמש":5,"חמישה":5,"חמשת":5,"חמישת":5,"שש":6,"שישה":6,"ששה":6,"ששת":6,"שבע":7,"שבעה":7,"שבעת":7,"שמונה":8,"שמונת":8,"תשע":9,"תשעה":9,"תשעת":9,"עשר":10,"עשרה":10,"עשרת":10};
const NT={"עשרים":20,"שלושים":30,"ארבעים":40,"חמישים":50,"שישים":60,"ששים":60,"שבעים":70,"שמונים":80,"תשעים":90};
const NBIG={"מאה":100,"מאתיים":200,"אלף":1000,"אלפיים":2000};
const NDUAL={"שעתיים":"2 שעות","פעמיים":"2 פעמים","יומיים":"2 ימים","חודשיים":"2 חודשים"};
const NORD={"ראשונה":1,"שנייה":2,"שניה":2,"שלישית":3,"רביעית":4,"חמישית":5,"שישית":6,"שביעית":7,"שמינית":8};
function numNorm(str){
  const ws=str.split(/\s+/).filter(Boolean), out=[];
  const split=w=>{ const tail=(w.match(/[,.;!?]+$/)||[""])[0]; return [w.slice(0,w.length-tail.length), tail]; };
  const isNum=k=>NU[k]!==undefined||NT[k]!==undefined||NBIG[k]!==undefined;
  let i=0;
  while(i<ws.length){
    let [k,tail]=split(ws[i]), pre="";
    if(k==="פעמיים" && /^חד$/.test(out[out.length-1]||"")){ out.push(ws[i]); i++; continue; }
    if(NDUAL[k]||(k.length>2 && /^[ולב]/.test(k) && NDUAL[k.slice(1)])){ if(!NDUAL[k]){ pre=k[0]; k=k.slice(1); } out.push(pre+NDUAL[k]+tail); i++; continue; }
    if(NORD[k]!==undefined && /^[בל]?קומה$/.test((out[out.length-1]||""))){ out.push(NORD[k]+tail); i++; continue; }
    if(!isNum(k) && k.length>2 && /^[ולבכמ]/.test(k) && isNum(k.slice(1))){ pre=k[0]; k=k.slice(1); }
    else if(!isNum(k) && k.length>3 && /^ו[לבכ]/.test(k) && isNum(k.slice(2))){ pre="ו"; k=k.slice(2); }
    if((k==="שנים"||k==="שתים") && /^עשרה?$/.test(split(ws[i+1]||"")[0])){ const t2=split(ws[i+1])[1]; out.push(pre+"12"+t2); i+=2; continue; }
    if(!isNum(k)){ out.push(ws[i]); i++; continue; }
    let j=i, tot=0, cur=0, kind="", endTail="", first=true;
    for(;;){
      if(j>=ws.length) break;
      let [w,tl]=split(ws[j]); if(first) w=k; else { if(kind==="unit") break; w=w.replace(/^ו/,""); }
      if(!isNum(w)) break;
      const nx=split(ws[j+1]||"")[0];
      if(NU[w]!==undefined){ const u=NU[w];
        if(u<10 && /^עשרה?$/.test(nx) && !tl){ if(kind==="unit"||kind==="tens") break; cur+=10+u; j+=2; kind="unit"; endTail=split(ws[j-1])[1]; }
        else if(nx==="מאות" && !tl){ cur+=u*100; j+=2; kind="hund"; endTail=split(ws[j-1])[1]; }
        else if((nx==="אלפים"||nx==="אלף") && !tl){ tot+=(cur+u)*1000; cur=0; j+=2; kind="thou"; endTail=split(ws[j-1])[1]; }
        else { if(kind==="unit") break; cur+=u; j++; kind="unit"; endTail=tl; }
      } else if(NT[w]!==undefined){ if(kind==="unit"||kind==="tens") break; cur+=NT[w]; j++; kind="tens"; endTail=tl; }
      else if(w==="מאה"||w==="מאתיים"){ if(kind==="unit"||kind==="tens"||kind==="hund") break; cur+=NBIG[w]; j++; kind="hund"; endTail=tl; }
      else { if(kind==="thou"||(kind && w==="אלפיים")) break; tot+= w==="אלף" ? (cur||1)*1000 : 2000; if(w==="אלף") cur=0; j++; kind="thou"; endTail=tl; }
      first=false; if(endTail) break;
    }
    out.push(pre+String(tot+cur)+endTail); i=j;
  }
  return out.join(" ");
}
/* מילון אישי: "מילים שאני אומר" לכל פריט במחירון → שם הפריט, לפני ההבנה */
const BUILT_AKA=[["מנות טבעוניות","מנה טבעונית"],["טבעוניות","מנה טבעונית"],["מנות","מנה לאדם"],["מקקים","הדברת מקקים"],["גוקים","הדברת מקקים"],["נמלים","טיפול בנמלים"],["טרמיטים","טיפול בטרמיטים"],["חולדות","לכידת חולדות"],["עכברים","לכידת חולדות"],["יונים","טיפול ביונים"],["נחש","לכידת נחש"],["סינטטי","דשא סינטטי למ״ר"]];
function applyAka(t){ const pairs=[], names=new Set((S.pl||[]).map(p=>String(p.name).replace(/[״"'׳]/g,"")));
  (S.pl||[]).forEach(p=>String(p.aka||"").split(/[,،]/).map(x=>cleanHe(x).replace(/[״"'׳]/g,"").trim()).filter(x=>x.length>1).forEach(a=>pairs.push([a,String(p.name).replace(/[״"'׳]/g,"")])));
  BUILT_AKA.forEach(([a,n])=>{ n=n.replace(/[״"'׳]/g,""); if(names.has(n)) pairs.push([a,n]); });
  pairs.sort((a,b)=>b[0].length-a[0].length);
  for(const [a,n] of pairs){ const rx=new RegExp("(^|[^\\u05D0-\\u05EA])(ו?)(?:[הבל])?"+a.replace(/[.*+?^${}()|[\]\\]/g,"\\$&").replace(/\s+/g,"\\s+")+"(?![\\u05D0-\\u05EA])","g");
    t=t.split(n).map(seg=>seg.replace(rx,(m,b,v)=>b+v+n)).join(n); }
  /* "ודק", "ומדף": ו' החיבור צמודה למילה קצרה מהמחירון */
  const plw=new Set(); names.forEach(n=>n.split(/\s+/).forEach(w=>{ if(w.length>=2) plw.add(w); }));
  t=t.replace(/(^|\s)ו([א-ת]{2})(?=[\s,.]|$)/g,(m,b,w)=>plw.has(w)&&!plw.has("ו"+w)?b+"ו "+w:m);
  /* "לנקות את הספה ואת השטיח" → הפועל חל על שניהם */
  t=t.replace(/(^|\s)(ל[א-ת]{3,})\s+את\s+ה([א-ת]{2,})\s+ואת\s+ה([א-ת]{2,})/g,"$1$2 $3 ו$2 $4");
  return t; }
/* תיקון תוך כדי דיבור: "500... בעצם עזוב, 650" → 650 · "שתי ניאגרות, לא רגע, שלוש" → שלוש. נשאר רק מה שנאמר אחרון */
const CORR_RE=/[\s,.]*(?:(?:לא\s+)?(?:רגע|בעצם|סליחה|טעות|עזוב|תתקן|יותר נכון)(?:\s+לא)?[\s,.]*)+(?:(?:תעשה|תעשי|תכתוב|תכתבי|תרשום|תרשמי|תשים|שים|תגיד|נגיד)\s+)?(?:(?:לו|לה)\s+)?/;
const NUM_TOK=new RegExp("^(\\d[\\d,.]*|"+Object.keys(NUMW).join("|")+")(?=\\s|$|[,.]|\\s*(?:שקל|ש״ח|₪))");
function fixSelfCorr(t){ for(let n=0;n<4;n++){ const m=t.match(CORR_RE); if(!m || !/\S/.test(m[0].replace(/[\s,.]/g,""))) return t;
    const before=t.slice(0,m.index), after=t.slice(m.index+m[0].length);
    if(!NUM_TOK.test(after.trim())){ return t; }
    const ws=before.split(/(\s+)/); let k=ws.length-1; for(;k>=0;k--){ const w=ws[k].replace(/[,.]/g,"").replace(/^ו/,""); if(/^\d[\d,.]*$/.test(w)||NUMW[w]) break; }
    if(k<0) return t;
    const tail=ws.slice(k+1).join("").trim().split(/\s+/).filter(Boolean), keepTail = tail.length && !/^(שקל|ש״ח|₪|לפני|כולל|פלוס)/.test(tail[0]) && !after.trim().split(/\s+/).slice(1).some(w=>sameW(stem(w),stem(tail[0]))) ? " "+tail.join(" ") : "";
    let head=ws.slice(0,k).join("").replace(/(?:^|\s)(?:תכתוב|תכתבי|תרשום|תרשמי|תעשה|תעשי|תשים|שים)\s*(?:לו|לה)?\s*$/,"");
    t=head+" "+after.trim()+keepTail+" "; }
  return t; }
/* "להעיף את הברז הישן ולשים חדש" → "החלפת ברז" */
function fixSwap(t){ return t.replace(/(^|\s)ו?(?:להעיף|להוריד|לפרק|לזרוק|לעקור|לפרוק)\s+(?:את\s+)?ה?(\S+)(?:\s+ה?(?:ישן|ישנה|ישנים|ישנות))?\s+ו?(?:לשים|להתקין|להרכיב|להכניס|לתלות)\s+(?:אחד\s+|אחת\s+)?(?:חדש(?:ה|ים|ות)?)?/g,"$1החלפת $2 "); }
/* טקסט מדיבור או מהדבקה: תווים בלתי נראים, ניקוד ורווחים מיוחדים יוצאים לפני ההבנה (לפי hebrew-text-in-practice) */
function cleanHe(x){ return String(x||"").normalize("NFC").replace(/[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/g,"").replace(/\u05BE/g,"-").replace(/[\u00AD\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g,"").replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000\u2028\u2029\t]/g," "); }
function parseLocal(text, prev){
  const q = prev ? JSON.parse(JSON.stringify(prev)) : {client:null,phone:null,city:null,items:[],valid_days:null,notes:null};
  let t = " "+cleanHe(text).replace(/[״"'׳`]/g,"").replace(/(\d),(\d{3})/g,"$1$2").replace(/[\n\r]+/g," , ").replace(/[–—]/g,"-").replace(/[:;!?]/g," , ")+" "; t=applyAka(fixSwap(fixSelfCorr(t)));
  /* ---- טלפון ---- */
  const PH=/(?:הטלפון של[וה]|הטלפון|טלפון|הנייד|נייד|מספר)?\s*(?<!\d)(0\d(?:[\s-]?\d){7,8})(?!\d)/;
  const phm=t.match(PH); if(phm){ q.phone=phm[1].replace(/[\s-]/g,"").replace(/^(05\d|0\d)(\d{3})(\d{4})$/,"$1-$2$3"); t=t.replace(phm[0]," "); }
  /* ---- מילים מהמחירון, כדי לא לבלבל בין שם לקוח לשם עבודה ---- */
  const PLN=S.pl.map(p=>String(p.name).replace(/[״"'׳]/g,""));
  const plTokAll=[]; PLN.forEach(n=>toks(n).forEach(w=>{ if(!plTokAll.includes(w)) plTokAll.push(w); }));
  const isPLword=w=>{ const b=w.replace(/^ו/,""); if(VERB_NOUN[b]||SYN_MAP[b]||EVENT_W.has(b)) return true; const s1=stem(w), s2=stem(b); return plTokAll.some(x=>exactW(x,s1)||exactW(x,s2)); };
  const NONNAME=/^(כתובת|הכתובת|רחוב|הטלפון|טלפון|צריך|צריכה|צריכים|רוצה|רוצים|מספר|שגר|גר|גרה|עם|של|גם|יש|את|זה|לו|לה|הוא|היא|שם|פה|כל|על|לא|כן|אז|או|אבל|כי|ביקש|ביקשה|מבקש|מבקשת|חדש|חדשה|בשם|תעשה|תכין|תן|נתתי|הנחה|תוקף|מחר|היום|דחוף|אמר|אמרה|התקשר|התקשרה|שאל|שאלה|בבית|בדירה|במשרד|הלקוח|לקוח)$/;
  const nameish=w=>/^[א-ת]{2,}$/.test(w) && !NONNAME.test(w) && NU[w]===undefined && NT[w]===undefined && !NBIG[w] && !NDUAL[w];
  const second=w=>SURN.test(w) || (NAMES.has(w) && !WORDY_NAMES.has(w)) || (nameish(w) && !/^[ובמל]/.test(w) && !isPLword(w) && !CITY_SET.has(w) && !/^(אחוז|אחוזים|שקל|שקלים|מטר|שעות|חדרים)$/.test(w));
  const cut=(words)=>{ if(!words.length) return; const re=new RegExp("(^|\\s)"+words.map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("\\s+")+"(?=\\s|$|[,.])"); t=t.replace(re,"  "); };
  /* עיר אחרי השם: "מרעננה", "בפתח תקווה", "מודיעין" */
  const cityAfter=(ws,i)=>{ if(q.city||!ws[i]) return 0; const rest=ws.slice(i).join(" "); const m=rest.match(CITY_RE); if(m && m.index===0){ q.city=m[3].replace(/\s+/g," "); return m[0].trim().split(/\s+/).length; }
    const w=ws[i].replace(/[,.]/g,""); if(/^מ[א-ת]{3,}$/.test(w) && !NAMES.has(w) && !isPLword(w) && !isPLword(w.slice(1)) && !NONNAME.test(w)){ let c=w.slice(1), n=1; if(MULTI.test(c) && ws[i+1] && /^[א-ת]+[,.]?$/.test(ws[i+1])){ c+=" "+ws[i+1].replace(/[,.]/g,""); n=2; } q.city=c; return n; } return 0; };
  t=t.replace(/(^|\s)(ה?כתובת|ברחוב|רחוב)\s+[א-ת]+(?:\s+[א-ת]+)?\s+\d+(?=\s|$|[,.])/," , ");
  /* ---- לקוח: אחרי מילת מפתח ---- */
  const cm=t.match(/(^|\s)(היה פה|היתה פה|הייתה פה|שם הלקוחה?|הלקוחה|הלקוח|ללקוחה|ללקוח|לקוחה|לקוח|בשביל|עבור|אצל|לכבוד|לגברת|גברת|לאדון|אדון|למר)\s+((?:(?:חדשה?|בשם|שקוראים ל[וה]|שנקראת?|הלקוחה?|לקוחה?|ה?גברת|מר|שלי|שלנו|קוראים ל[וה]|קוראים|ה?זוג|פה|זה|זאת|זו|הוא|היא|,)\s+)*)([א-ת]+)((?:\s+[א-ת]+[,.]?){0,3})/);
  if(cm && (nameish(cm[4]) || (cm[4]==="שני" && /לקוחה|גברת|בשם|קוראים/.test(cm[2]+" "+cm[3]))) && (NAMES.has(cm[4]) || (!isPLword(cm[4]) && !CITY_SET.has(cm[4])))){
    const after=cm[5].trim().split(/\s+/).filter(Boolean); const span=[...cm[2].split(/\s+/), ...cm[3].trim().split(/\s+/).filter(Boolean), cm[4]]; let name=cm[4], k=0;
    if(after[0] && !/[,.]$/.test(cm[4]) && second(after[0].replace(/[,.]/g,""))){ name+=" "+after[0].replace(/[,.]/g,""); span.push(after[0].replace(/[,.]/g,"")); k=1; if(/^(בן|בר|אבו|אבן)$/.test(after[0]) && after[1] && /^[א-ת]{2,}[,.]?$/.test(after[1]) && !isPLword(after[1].replace(/[,.]/g,""))){ name+=" "+after[1].replace(/[,.]/g,""); span.push(after[1].replace(/[,.]/g,"")); k=2; } }
    else if(after[0] && !/[,.]$/.test(cm[4]) && /^ו/.test(after[0]) && NAMES.has(after[0].replace(/[,.]/g,"").slice(1))){ name+=" "+after[0].replace(/[,.]/g,""); span.push(after[0].replace(/[,.]/g,"")); k=1; }
    q.client=name; const n=(/[,.]$/.test(after[k-1]||"")) ? 0 : cityAfter(after,k); for(let x=0;x<n;x++) span.push(after[k+x].replace(/[,.]/g,"")); cut(span);
  }
  /* ---- לקוח: "הצעה לX," / "לX מ<עיר>" / "ליום הולדת של X" בתחילת המשפט, גם כשהשם לא ברשימה ---- */
  if(!q.client){
    const lead=t.match(/^[\s,]*(?:(?:אהלן|היי|יאללה|אחי|אחשלי|נשמה|טוב|אוקיי|דחוף|תרשום|תרשמי|תכתוב|תכתבי|תעשה|תעשי|תכין|תכיני|לי|הצעה|הצעת|מחיר|חדשה)[\s,]+)*/)[0];
    const r=t.slice(lead.length);
    const EV="(?:יום\\s+ה?הולדת|יומולדת|חתונה|ה?חתונה|בר\\s+מצוו?ה|בת\\s+מצוו?ה|אירוע|ה?כנס|משרד|בניין|בת|בן|ברית|חינה|ה?מסיבה)";
    let m=r.match(new RegExp("^ל"+EV+"\\s+של\\s+([א-ת]{2,})(?:\\s+([א-ת]{2,}))?(?=[\\s,.]|$)"));
    let words=null;
    if(m && nameish(m[1]) && !isPLword(m[1])){ words=[m[1]]; if(m[2] && second(m[2]) && !/[,.]/.test(r.slice(m[0].indexOf(m[2])-1,m[0].indexOf(m[2])))) words.push(m[2]); }
    else { m=r.match(/^ל((?:ה?כלה|משפחת|מר|גברת)\s+)?([א-ת]{2,})(?:\s+([א-ת]{2,}))?/); if(m) m=[m[0],m[2],m[3],m[1]]; 
      if(m){ const w1=m[1], after=r.slice(m[0].length), nextCh=(r.slice(m[0].indexOf(w1)+w1.length).match(/^\s*([,.]|$|[מב])/)||[])[1];
        const ok=(nameish(w1) || (CITY_SET.has(w1) && NAMES.has(w1)) || (m[3] && NAMES.has(w1))) && !(/^[מב]/.test(w1) && ((" "+r.slice(r.indexOf(w1))).match(CITY_RE)||{}).index===0) && (!CITY_SET.has(w1) || (NAMES.has(w1) && /^\s*,/.test(r.slice(r.indexOf(w1)+w1.length)))) && !isPLword(w1) && !VERB_NOUN["ל"+w1] && !/^(כל|כולם|הלקוח|לקוח|העבודה|עבודה)$/.test(w1);
        if(!ok && m[3]){ t=" , "+r.slice(1+m[3].length); }
        if(ok){ words=[w1]; if(m[2] && !/^[,.]/.test(r.slice(m[0].indexOf(w1)+w1.length).trim()) && second(m[2]) && !CITY_SET.has(m[2])) words.push(m[2]); } } }
    if(words){ q.client=/^ל(משפחת)/.test(r)?"משפחת "+words.join(" "):words.join(" ");
      const endIdx=r.indexOf(words[words.length-1])+words[words.length-1].length; let rest=r.slice(endIdx);
      const W2=rest.trim().split(/\s+/); const n=/^\s*[,.]/.test(rest)?0:cityAfter(W2,0); if(n){ const cityTxt=W2.slice(0,n).join(" "); rest=rest.replace(cityTxt," "); }
      t=" , "+rest; }
  }
  /* ---- לקוח: שם פרטי מוכר בלי מילת מפתח ---- */
  if(!q.client){
    const W=t.split(/\s+/).filter(Boolean);
    for(let i=0;i<W.length && !q.client;i++){
      const raw=W[i].replace(/[,.]/g,""), pv=(W[i-1]||"").replace(/[,.]/g,""), nxRaw=W[i+1]||"", nx=nxRaw.replace(/[,.]/g,"");
      const marked=/^(של|בשם)$/.test(pv); let nm=null, lp=false;
      if(NAMES.has(raw)){ if(raw==="שני" ? pv==="בשם" : (marked || !WORDY_NAMES.has(raw) || (/^[מב]/.test(nx) && CITY_RE.test(" "+W.slice(i+1,i+4).join(" ").replace(/[,.]/g,"")) && !isPLword(raw)))) nm=raw; }
      else if(/^ל/.test(raw) && NAMES.has(raw.slice(1))){ const b=raw.slice(1); if(!L_AMBIG.has(b) || !nx || CITY_RE.test(" "+W.slice(i+1,i+4).join(" ")) && /^[מב]/.test(nx)) { nm=b; lp=true; } }
      if(!nm) continue;
      /* "שני ברזים": מספר ולא שם */
      const span=[W[i].replace(/[,.]/g,"")]; if(marked) span.unshift(pv); let j=i+1;
      if(!/[,.]$/.test(W[i]) && nx && /^(בן|בר|אבו|אבן)$/.test(nx) && W[i+2] && /^[א-ת]{2,}[,.]?$/.test(W[i+2]) && !isPLword(W[i+2].replace(/[,.]/g,"")) && NU[W[i+2].replace(/[,.]/g,"")]===undefined){ const w2=W[i+2].replace(/[,.]/g,""); nm+=" "+nx+" "+w2; span.push(nx,w2); j+=2; }
      else if(!/[,.]$/.test(W[i]) && nx && SURN.test(nx) && !isPLword(nx)){ nm+=" "+nx; span.push(nx); j++; }
      else if(!/[,.]$/.test(W[i]) && /^ו/.test(nx) && NAMES.has(nx.slice(1)) && !L_AMBIG.has(nx.slice(1))){ nm+=" ו"+nx.slice(1); span.push(nx); j++; }
      q.client=nm; const n=/[,.]$/.test(W[j-1]) ? 0 : cityAfter(W,j); for(let x=0;x<n;x++) span.push(W[j+x].replace(/[,.]/g,"")); cut(span);
    }
  }
  /* ---- עיר בכל מקום אחר: "בחולון", "מנתניה" ---- */
  if(!q.city){ const m=t.match(new RegExp("(^|\\s)(?<!יום\\s)([מב])("+CITIES.slice().sort((a,b)=>b.length-a.length).map(c=>c.replace(/ /g,"\\s+")).join("|")+")(?=\\s|$|[,.])")); if(m){ q.city=m[3].replace(/\s+/g," "); t=t.replace(m[0]," "); }
    else { const cc=t.match(/(?:גר ב|גרה ב|שגר ב|מהעיר |בעיר )([א-ת]+)(\s[א-ת]+)?/); if(cc){ q.city=cc[1]+((MULTI.test(cc[1])&&cc[2])?cc[2]:""); t=t.replace(cc[0]," "); } } }
  if(!q.city){ const m=t.match(new RegExp("([,.]\\s*)("+CITIES.slice().sort((a,b)=>b.length-a.length).map(c=>c.replace(/ /g,"\\s+")).join("|")+")\\s*(?=[,.]|$)")); if(m && !isPLword(m[2])){ q.city=m[2].replace(/\s+/g," "); t=t.replace(m[0]," , "); } }
  t=t.replace(/(^|\s)ב-?\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?(?=\s|$|[,.])/g," ").replace(/(^|\s)ב-?\d{1,2}\s+ל(חודש|ינואר|פברואר|מרץ|מרס|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)(?=\s|$|[,.])/g," ").replace(/(^|\s)(ביום|יום)\s+(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)(?=\s|$|[,.])/g," ");
  let body=numNorm(t.replace(/(^|\s)([לבה]?)(בר|בת)\s+מצוו?ה(?=\s|$|[,.])/g,"$1$2$3מצווה").replace(/(^|\s)([לבה]?)יום\s+ה?הולדת(?=\s|$|[,.])/g,"$1$2יומולדת"));
  body=body.replace(/(^|\s)([א-ת]{2,})\s+של\s+ה([א-ת]{2,})/g,"$1$2 $3").replace(/(^|\s)(?:ה?מזגן|ה?ברז|ה?דוד|ה?מקרר|ה?תנור|ה?אסלה)?\s*לא\s+(?:מקרר|מחמם|נדלק|עובד|עובדת|מתנקז|יורד|סוגר|נסגר)(?=\s|$|[,.])/g,"$1 ");
  body=body.replace(/(\d+(?:\.\d+)?)\s+(?:([א-ת]+)\s+)?(?:לא|סליחה|בעצם)\s+(\d+(?:\.\d+)?)(?=\s|$|[,.])/g,(m,a,w,b)=>b+(w?" "+w:"")).replace(/(יומולדת)\s+\d{1,2}(?=\s|$|[,.])/g,"$1");
  /* "שעה וחצי", "שלוש וחצי שעות", "כל אחד", "זוג ברזים" */
  body=body.replace(/(^|\s)שעה\s+וחצי(?=\s|$|[,.])/g,"$11.5 שעות").replace(/(^|\s)חצי\s+שעה(?=\s|$|[,.])/g,"$10.5 שעות").replace(/(\d+)\s+וחצי(?=\s|$|[,.])/g,"$1.5").replace(/(^|\s)שעה\s+1(?=\s|$|[,.])/g,"$11 שעות")
    .replace(/(^|\s)(?:כל\s+1|ל1|ליח|ליחידה אחת)(?=\s|$|[,.])/g,"$1ליחידה").replace(/(^|\s)(ו?)זוג(?=\s+[א-ת]{3,})/g,"$1$22");
  body=" "+body.replace(/(\d)\s*%/g,"$1 אחוז")+" ";
  /* ---- הנחה ---- */
  let disc=null;
  if(/(בלי|תוריד|תורידי|תבטל|להוריד|לבטל)\s+(את\s+)?ה?הנחה/.test(body)){ disc=0; body=body.replace(/(בלי|תוריד|תורידי|תבטל|להוריד|לבטל)\s+(את\s+)?ה?הנחה/," "); }
  else if(/הנחה|הנחת/.test(body)){
    const LEAD="(?:(?:נתתי|נותן|נותנת|תן|תני|תעשה|תעשי|עשיתי|עם|יש|מגיעה?|קיבלה?|סגרנו על|סיכמנו על)\\s+)?(?:(?:לו|לה|להם)\\s+)?";
    const d1=body.match(new RegExp(LEAD+"הנחה\\s*(?:של\\s*)?[ולב]?(\\d+(?:\\.\\d+)?)\\s*אחוז(?:ים)?")) || body.match(new RegExp(LEAD+"[ולב]?(\\d+(?:\\.\\d+)?)\\s*אחוז(?:ים)?(?:\\s*(?:של\\s*)?הנחה)?"));
    if(d1){ disc=Math.min(100,Number(d1[1])); body=body.replace(d1[0]," "); }
    body=body.replace(/(^|\s)ה?הנחה(?=\s|$|[,.])/g," ");
  }
  /* ---- תוקף ---- */
  const days=(u,n)=>/שבועיים/.test(u)?14:/חודשיים/.test(u)?60:/שבוע/.test(u)?7*(n||1):/חודש/.test(u)?30*(n||1):(n||null);
  const vr=body.match(/(?:ה?תוקף|בתוקף|תקף|תקפה)\s*(?:של|עד|-)?\s*(?:[לה])?(?:(\d+)\s*)?(שבועיים|שבועות|שבוע|חודשיים|חודשים|חודש|ימים|יום)/);
  if(vr){ const d=days(vr[2],vr[1]?Number(vr[1]):0); if(d) q.valid_days=d; body=body.replace(vr[0]," "); }
  else { const v2=body.match(/(^|\s)ל?(שבועיים|חודשיים)(?=\s|$|[,.])/); if(v2){ q.valid_days=days(v2[2]); body=body.replace(v2[0]," "); } }
  /* ---- בתיקון: "בלי X" / "תוריד X" ---- */
  for(const m of [...body.matchAll(/(^|\s)(בלי|ללא|תוריד|תורידי|להוריד|תמחק|תמחקי|לא צריך|לא צריכה|לא צריכים|לא רוצה|לא רוצים|אין צורך ב)\s*(?:את\s+)?([^,.]+?)(?=\s+ו(?:תעשה|תעשי|תוסיף|תוסיפי|תשים|תשימי|תן|תני|תשנה|גם|עוד)(?:\s|$)|[,.]|$)/g)]){ if(/^ה?(מעמ|מעלית|הנחה)/.test(m[3])) continue;
    const ws=m[3].trim().split(/\s+/); const t0=toks(ws[0]); if(!t0.length) continue;
    const hit=S.pl.filter(p=>toks(String(p.name).replace(/[״"'׳]/g,"")).some(x=>t0.some(w=>sameW(x,w)))); let n=1;
    if(hit.length){ while(ws[n] && !/^ו/.test(ws[n]) && hit.some(p=>toks(String(p.name).replace(/[״"'׳]/g,"")).some(x=>toks(ws[n]).some(w=>sameW(x,w))))) n++; } else if(prev && ws[1] && !/^ו/.test(ws[1])) n=2;
    if(!hit.length && !prev) continue;
    const tk=toks(ws.slice(0,n).join(" ")); q.items=q.items.filter(it=>{ const nn=toks(it.name|| (S.pl.find(p=>p.id===it.id)||{}).name||""); return !(n>1 ? tk.every(w=>nn.some(x=>sameW(x,w))) : tk.some(w=>nn.some(x=>sameW(x,w)))); });
    body=body.replace(m[0].trim().split(/\s+/).slice(0, m[0].trim().split(/\s+/).length-(ws.length-n)).join(" ")," , "); }
  /* ---- עבר → פועל ---- */
  const PAST={"אחליף":"להחליף","שאחליף":"להחליף","שיחליף":"להחליף","מחליף":"להחליף","אתקין":"להתקין","שאתקין":"להתקין","מתקין":"להתקין","אתקן":"לתקן","שאתקן":"לתקן","מתקן":"לתקן","אנקה":"לנקות","שאנקה":"לנקות","אצבע":"לצבוע","שאצבע":"לצבוע","צובע":"לצבוע","אפתח":"לפתוח","שאפתח":"לפתוח","אפרק":"לפרק","שאפרק":"לפרק","אבדוק":"לבדוק","שאבדוק":"לבדוק","אצלם":"לצלם","שאצלם":"לצלם","החלפתי":"להחליף","החלפנו":"להחליף","התקנתי":"להתקין","התקנו":"להתקין","תיקנתי":"לתקן","ניקיתי":"לנקות","ניקתי":"לנקות","פתחתי":"לפתוח","צבעתי":"לצבוע","פירקתי":"לפרק","הוספתי":"להוסיף","שמתי":"להתקין","הרכבתי":"להרכיב","צילמתי":"לצלם","גזמתי":"לגזום","ריצפתי":"לרצף"};
  body=body.replace(/(^|\s)(ו?)(החלפתי|החלפנו|התקנתי|התקנו|תיקנתי|ניקיתי|ניקתי|פתחתי|צבעתי|פירקתי|הוספתי|שמתי|הרכבתי|צילמתי|גזמתי|ריצפתי|שאחליף|אחליף|שיחליף|מחליף|שאתקין|אתקין|מתקין|שאתקן|אתקן|מתקן|שאנקה|אנקה|שאצבע|אצבע|צובע|שאפתח|אפתח|שאפרק|אפרק|שאבדוק|אבדוק|שאצלם|אצלם)(?=\s|$)/g,(m,a,v,w)=>a+v+PAST[w]);
  /* ---- מע״מ וסכום כולל ---- */
  const incVat=/(^|[^א-ת])כולל\s*ה?מעמ/.test(body) && !/לא\s+כולל\s*ה?מעמ/.test(body);
  const lm=body.match(/(?:תעשה|תעשי|תרשום|תשים|תכתוב|הכול|הכל|סהכ|סך הכל|ביחד|בסך)\s*(?:לו|לה|להם)?\s*(?:את\s+)?(?:הכול|הכל)?\s*(?:ב-?\s?)?(\d+)\s*(?:שקלים|שקל|שח|₪)?\s*(כולל\s*ה?מעמ)?(\s*(?:\+|פלוס|ועוד)\s*ה?מעמ|\s*לפני\s*ה?מעמ|\s*בלי\s*ה?מעמ|\s*לא כולל\s*ה?מעמ)?/);
  if(lm && Number(lm[1])>=50){ q.lump={amount:Number(lm[1]), inc: !!lm[2] || !lm[3]}; body=body.replace(lm[0]," , "); }
  else if(/(^|\s)כולל\s+(?!ה?מעמ)[^,.\d]+\s(\d+)\s*(?:שקלים|שקל|שח|₪)\s*$/.test(body.trim()) && Number(body.trim().match(/(\d+)\s*(?:שקלים|שקל|שח|₪)\s*$/)[1])>=50){ const mm=body.trim().match(/(\d+)\s*(?:שקלים|שקל|שח|₪)\s*$/); q.lump={amount:Number(mm[1]), inc:true}; body=body.replace(new RegExp(mm[0].replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\s*$")," "); }
  else { const l2=body.match(/(?:ב-?\s?)?(\d+)\s*(?:שקלים|שקל|שח|₪)?\s*(?:על\s+)?(?:הכול|הכל|סהכ|סך הכל|בסך הכל|ביחד|סופי|מחיר סופי|סגור)(?:\s+(?:כולל|ביחד|סופי))?(\s*ה?מעמ)?(?=\s|$|[,.])/); if(l2 && Number(l2[1])>=50){ q.lump={amount:Number(l2[1]), inc:true}; body=body.replace(l2[0]," , "); } }
  body=body.replace(/(?:\+|פלוס|ועוד|לפני|בלי|לא כולל|כולל)\s*ה?מעמ/g," ");
  /* ---- מילות דיבור שאינן חלק מהעבודה ---- */
  body=body.replace(/(^|\s)(?:תעשה|תעשי|תכין|תכיני|תבנה|תבני|תוציא|תשלח)\s+(?:לו|לה|להם|לי)?\s*(?:בבקשה\s+)?(?:הצעת מחיר|הצעה)(?=\s|$|[,.])/g," ");
  for(let k=0;k<2;k++) body=body.replace(/(^|\s)ו?(תעשה|תעשי|תשנה|תשני|תעדכן|תעדכני)(?=\s|$)/g,"$1").replace(/(^|\s)(אחי|אחשלי|אחלה|נשמה|גבר|מאמי|חביבי|כפרה|וואלה|אהלן|היי|הי|שלום|תעשה|תעשי|תשנה|תשני|תעדכן|תעדכני|תרשום|תרשמי|תכתוב|תכתבי|רציתי|רצינו|אני|אנחנו|מדבר|מדברת|תקשיב|תקשיבי|תשמע|תשמעי|בקיצור|יאללה|טוב|אז|אוקיי|אוקי|הוא|היא|הם|הן|הייתי|היתי|היינו|ככה|בערך|בבקשה|תודה|הצעת מחיר|הצעה|לא עובד|לא עובדת|נוזל|נוזלת|מטפטף|מטפטפת|דולף|דולפת|תקוע|תקועה|שבור|שבורה|יש|אצלו|אצלה|לו|לה|להם|שלו|שלה|שלהם|אותו|אותה|אותם|כל הזמן|דחוף|בעצם|עזוב|רגע|סליחה)(?=\s|$|[,.])/g,"$1");
  /* פרטים על המקום, לא כמות: "דירה של 4 חדרים", "ילד בן 6" */
  const placeD=[]; body=body.replace(/(דירה|דירת|בית|וילה|משרד|פנטהאוז)\s+(?:של\s+|בת\s+|עם\s+)?(\d+(?:\.\d+)?)\s+חדרים/g,(m,a,n)=>{ placeD.push([a,n]); return a; }).replace(/(^|\s)(בן|בת|גיל|בני|בגיל)\s+\d+(?!\s*(?:שעות|שעה|מטר|אחוז))(?=\s|$|[,.])/g," ");
  /* ---- המחירון: לכל פריט מילים חזקות, חלשות (פעלים ויחידות) ורשות (אחרי ו') ---- */
  const plT=S.pl.map((p,pi)=>{ const nm=PLN[pi]; const raws=nm.split(/\s+/).map(w=>w.replace(/[^א-ת0-9]/g,"")).filter(Boolean);
    const optS=new Set(nm.split(/\s+/).filter((w,i)=>i>0 && /^ו[א-ת]{3,}/.test(w) && !/^וי/.test(w) && !/^וו/.test(w)).map(w=>stem(w.replace(/[^\u05D0-\u05EA0-9]/g,""))));
    const tk=[]; for(const r of raws){ const s=stem(r); if(s.length>1 && !STOP.has(s) && !tk.some(x=>x.s===s)) tk.push({s, r, weak:WEAKW.has(s), opt:optS.has(s)}); }
    const strong=tk.filter(x=>!x.weak && !x.opt);
    return {p, nm, tk, strong, hasWeak:tk.some(x=>x.weak), key:strong.map(x=>x.s).sort().join("|")}; });
  const hasUnit=(it,u)=>{ u=u.replace(/^[הל]/,""); if(/^(מר|מטר|מטרים|מטרי)$/.test(u)) return /מר(\s|$)|מטר/.test(it.nm); const alt=UNIT_SYN[u]; return it.tk.some(x=>{ const r=x.r.replace(/^ל(?=[\u05D0-\u05EA]{3,})/,""); return r===u || fuzzyW(r,u) || (alt && (r===alt || x.r===alt)); }); };
  /* 0 = לא מתאים, 2 = אותה מילה, 1 = סוג אירוע */
  /* שתי מילים יכולות להיות אותה מילה רק אם הן מתחילות באותם שני עיצורים (אחרי אות שימוש אחת לכל היותר): "בועות" אינה "שעות" */
  const h2=x=>{ x=x.replace(/[ךםןףץ]/g,c=>({ך:"כ",ם:"מ",ן:"נ",ף:"פ",ץ:"צ"})[c]); return x[0]+(x.slice(1).replace(/[יו]/g,"")[0]||""); };
  const heads=x=>(x.length>3 && /^[והבלמשכ]/.test(x)) ? [h2(x),h2(x.slice(1))] : [h2(x)];
  const akin=(a,b)=>{ const A=heads(a), B=heads(b); return A.some(x=>B.includes(x)); };
  const mt=(tok,w)=>{ if(w.num!==null||w.skip) return 0;
    if(w.c && !akin(tok.r,w.c)){ if(w.extra.some(x=>tok.weak?exactW(tok.s,x):sameW(tok.s,x))) return 2; if(!tok.weak && w.ev && sameW(tok.s,stem("אירוע"))) return 1; return 0; }
    if(tok.weak){ if(w.forms.some(x=>exactW(tok.s,x)) || w.extra.some(x=>exactW(tok.s,x))) return 2; return 0; }
    if(w.forms.some(x=>sameW(tok.s,x)) || fuzzyW(tok.r,w.c) || w.extra.some(x=>sameW(tok.s,x))) return 2;
    if(w.ev && sameW(tok.s,stem("אירוע"))) return 1; return 0; };
  const itemsFor=w=>plT.filter(it=>it.tk.some(tok=>mt(tok,w)===2)).length;
  const segs=body.split(/[,;!?]|\.(?!\d)|\sועוד\s|\sוגם\s|\sפלוס\s|\s(?=ו(?:עוד|גם)\s)/).map(x=>x.trim()).filter(Boolean);
  const subs=[]; segs.forEach((sg,si)=>sg.split(/\s(?=ו(?!ידאו|ילון|ילה|יטרינ|ושט|ואלה)[א-ת]{3,})|\s(?=ו\d)/).forEach((x,i)=>{ x=x.trim(); if(x) subs.push({x,cont:i>0,si}); }));
  const acc=[]; /* כל מה שזוהה, לפי הסדר */
  let prevItem=null, lastM=null;
  const VERBRE=/להחליף|להתקין|לתקן|לפתוח|לצבוע|לפרק|להוסיף|לנקות|להרכיב|לרצף|לגזום|להוביל|להעביר|לצלם|החלפת|התקנת|תיקון|פירוק|צביעת|ניקוי/;
  for(const {x:sg,cont,si} of subs){
    if(/^(ה?טלפון|ה?נייד)(\s|$)/.test(sg)) continue;
    const W=sg.split(/\s+/).filter(Boolean).map((raw,i)=>{ const c0=raw.replace(/[^א-ת0-9.\-]/g,"").replace(/\.$/,""); const nm=c0.match(/^([ולבכמ])?-?(\d+(?:\.\d+)?)$/);
      if(nm) return {raw,c:c0,num:Number(nm[2]),pre:nm[1]||"",forms:[],extra:[],ev:false,lp:false,skip:false};
      const c=c0.replace(/[^א-ת]/g,""); const b=c.replace(/^ו(?=[א-ת]{3,})/,""); const forms=[...new Set([stem(c),stem(b)])].filter(x=>x.length>1 && !STOP.has(x)); const extra=[]; let ev=false, lp=false;
      const tryW=x=>{ if(VERB_NOUN[x]) VERB_NOUN[x].forEach(y=>extra.push(stem(y))); if(SYN_MAP[x]) extra.push(stem(SYN_MAP[x])); if(EVENT_W.has(x)) ev=true; };
      tryW(b); if(VERB_NOUN[b]) forms.length=0; if(/^[לבה]/.test(b) && b.length>3){ const b2=b.slice(1); const had=extra.length, hadEv=ev; if(SYN_MAP[b2]||EVENT_W.has(b2)){ tryW(b2); if(b[0]==="ל" && (ev&&!hadEv)) lp=true; } }
      return {raw,c:b,num:null,pre:"",forms,extra,ev,lp,skip:!forms.length && !extra.length && !ev}; });
    if(!W.length) continue;
    /* מחיר: "500 שקל", "ב 2500", "במחיר 300" */
    let price=null, pricePos=-1, perMark=false;
    const PERW=x=>/^ל[א-ת]{2,}$/.test(x) && (/^(מטר|מר|מנה|שעה|יחידה|חדר|נקודה|פריט|אדם|איש|ראש|יום|קומה|חלון|חודש|שבוע|ביקור|פעם|לילה|מוצר|קילו|קג)$/.test(x.slice(1)) || plT.some(it=>it.tk.some(tok=>!tok.opt && exactW(tok.s,stem(x.slice(1))))));
    W.forEach((w,i)=>{ if(w.num===null||price!==null) return; const nx=(W[i+1]||{}).c||"", pv=(W[i-1]||{}).raw||"";
      const cur=/^(שקלים|שקל|שח|₪)$/.test(nx) || /₪/.test((W[i+1]||{}).raw||"") || /₪/.test(w.raw);
      const per=w.num>=10 && PERW(nx), per2=cur && W[i+2] && W[i+2].num===null && PERW(W[i+2].c);
      if(cur || per || ((w.pre==="ב" || /^(ב|ב-|במחיר|מחיר|עולה|תמורת|בעלות|לקחתי|גביתי|יצא|עלה|סגרנו|סיכמנו)$/.test(pv)) && w.num>=10 && !DESC_U.test(nx.replace(/^[הל]/,"")))){ price=w.num; pricePos=i; w.isPrice=true; if(per){ perMark=true; W[i+1].skip=true; W[i+1].per=true; } if(per2){ perMark=true; W[i+2].skip=true; W[i+2].per=true; } if(/^(לקחתי|גביתי|יצא|עלה|סגרנו|סיכמנו)$/.test(pv)) W[i-1].skip=true; if(cur && W[i+1] && W[i+1].num===null) W[i+1].skip=true; if(/^(ב|ב-|במחיר|מחיר|עולה|תמורת|בעלות)$/.test(pv)) W[i-1].skip=true; } });
    if(price && incVat) price=Math.round(price/1.18*100)/100;
    /* מילה שבאה אחרי מספר והיא יחידת מידה אינה שם של פריט */
    W.forEach((w,i)=>{ const n=W[i+1]; if(w.num!==null && !w.isPrice && n && n.num===null && DESC_U.test(n.c.replace(/^[הל]/,"")) && !plT.some(it=>it.tk.some(tok=>!tok.weak && mt(tok,n)===2))) n.unit=true; });
    /* ---- כל האזכורים האפשריים של פריטים מהמחירון ---- */
    const cands=[];
    for(const it of plT){
      const anchors=[]; W.forEach((w,i)=>{ if(w.unit) return; for(const tok of it.tk){ if(tok.weak && it.strong.length) continue; if(mt(tok,w)){ anchors.push(i); break; } } });
      for(const a of anchors){
        const pos={}, lit=[]; let score=0, hitS=0, hitW=0, hitO=0, ctx=true, lp=false, order=0;
        it.tk.forEach((tok,ti)=>{ let bi=-1, bk=0; for(let d=0;d<=5;d++){ for(const i of (d?[a-d,a+d]:[a])){ if(i<0||i>=W.length||W[i].unit) continue; if(Object.values(pos).includes(i)) continue; const k=mt(tok,W[i]); if(k>bk){ bk=k; bi=i; } } if(bi>=0) break; }
          if(bi<0) return; pos[ti]=bi; if(tok.weak){ hitW++; score+=1; } else if(tok.opt){ hitO++; score+=1.5; if(bk===2) ctx=false; } else { hitS++; score+= bk===2?2:1.2; if(bk===2) lit.push(bi); if(bk===2) ctx=false; else if(W[bi].lp) lp=true; } });
        const P=Object.values(pos); if(!P.length) continue;
        const S_=it.strong.length; let ok=false, partial=false, pfx=false;
        /* "8 שעות צילום": המילה יחד עם יחידת המידה מזהות את הפריט שנמכר לפי שעה */
        const unitHit = hitS>0 && it.hasWeak && W.some((u,j)=>u.unit && lit.some(x=>Math.abs(x-j)<=1) && hasUnit(it,u.c) && plT.filter(o=>o.hasWeak && hasUnit(o,u.c) && o.strong.some(a=>it.strong.some(b=>a.s===b.s && lit.some(x=>mt(b,W[x])===2)))).length===1);
        const evUnit = !unitHit && hitS>0 && !lit.length && it.hasWeak && it.strong.some(b=>sameW(b.s,stem("אירוע"))) && W.some((u,j)=>u.unit && P.some(x=>Math.abs(x-j)<=3) && hasUnit(it,u.c)) && plT.filter(o=>o.hasWeak && o.strong.some(b=>sameW(b.s,stem("אירוע")))).length===1;
        if(!S_) ok = hitO>0 || hitW>0;
        else if(unitHit || evUnit) ok=true;
        else if(hitS>=(S_>=3?S_-1:S_)) ok=true;
        else if(hitO>0) ok=true;
        else if(S_===2 && hitS===1){ const ti=it.tk.findIndex((tok,i)=>!tok.weak&&!tok.opt&&pos[i]!==undefined); const w=W[pos[ti]]; if(mt(it.tk[ti],w)===2 && itemsFor(w)===1 && !(/^ו?ב[\u05D0-\u05EA]{3,}/.test(w.raw) && !it.tk[ti].r.startsWith("ב"))){ ok=true; partial=true; pfx=/^ו?ל[\u05D0-\u05EA]{3,}/.test(w.raw) && !it.tk[ti].r.startsWith("ל"); } }
        if(!ok) continue;
        if(partial){ const pi=Math.min(...P)-1; if(pi>=0 && W[pi].num===null && /^ו?(שבירת|בניית|הריסת|הזזת|העתקת|החלפת|התקנת|תיקון|ניקוי|בדיקת|פירוק|צביעת|הרכבת|הוספת|איטום|חיפוי)$/.test(W[pi].c) && !it.tk.some(t=>mt(t,W[pi])===2)) continue; }
        if(hitW===0 && hitO===0 && !ctx) ctx=false;
        /* "מזגן" לבד, כשבמחירון יש התקנת/ניקוי/תיקון מזגן: לא מנחשים */
        /* נאמר "החלפת לוח חשמל" ובמחירון יש רק "בדיקת לוח חשמל": זו עבודה אחרת */
        const ACTG=x=>/^ו?(החלפ|להחליף|התקנ|להתקין|הרכב|להרכיב)/.test(x)?1:/^ו?(תיקו|לתקן)/.test(x)?2:/^ו?(בדיק|לבדוק)/.test(x)?3:/^ו?(ניקו|ניקי|לנקות)/.test(x)?4:/^ו?(פירוק|לפרק)/.test(x)?5:0;
        if(S_>0){ const mine=it.tk.filter((t,ti)=>pos[ti]===undefined).map(t=>ACTG(t.r)).filter(Boolean); const said=W.filter((w,i)=>w.num===null && !P.includes(i) && P.some(x=>Math.abs(x-i)<=2)).map(w=>ACTG(w.c)).filter(Boolean); if(mine.length && said.length && !said.some(g=>mine.includes(g))) continue; }
        const ambig = S_>0 && it.hasWeak && hitW===0 && plT.some(o=>o!==it && o.key===it.key && o.hasWeak);
        if(hitS===S_ && S_) score+=0.5; if(P.length===it.tk.length) score+=0.5;
        const wi=it.tk.findIndex((tok,i)=>tok.weak&&pos[i]!==undefined), sii=it.tk.findIndex((tok,i)=>!tok.weak&&pos[i]!==undefined); if(wi>=0&&sii>=0&&((wi<sii)===(pos[wi]<pos[sii]))) score+=0.25;
        if(unitHit) score+=3.5;
        const onlyOpt = hitS===0 && hitO>0;
        const key=it.p.id+":"+P.slice().sort((x,y)=>x-y).join(",");
        if(!cands.some(c=>c.key===key)) cands.push({it,P,pos,score,partial,pfx,ambig,ctx:ctx&&hitS>0,lp,onlyOpt,key,first:Math.min(...P),last:Math.max(...P),qty:null});
      }
    }
    cands.sort((x,y)=>y.score-x.score || (x.last-x.first)-(y.last-y.first) || x.first-y.first);
    const got=[], used=new Set();
    for(const c of cands){ if(c.ambig) continue;
      if(c.P.some(i=>used.has(i))){ /* המילה המשותפת כבר נלקחה: נשאר רק אם המילה שנשארה שייכת לפריט הזה בלבד */
        if(c.it.strong.length!==2 || got.some(g=>g.it===c.it)) continue; const rem=c.it.tk.map((tok,ti)=>({tok,i:c.pos[ti]})).filter(x=>x.i!==undefined && !used.has(x.i) && !x.tok.weak && !x.tok.opt);
        if(rem.length!==1 || mt(rem[0].tok,W[rem[0].i])!==2 || itemsFor(W[rem[0].i])!==1 || (/^ו?[בלשמ][\u05D0-\u05EA]{3,}/.test(W[rem[0].i].raw) && !/^[בלשמ]/.test(rem[0].tok.r))) continue; if(cands.some(o=>o!==c && o.it===c.it && !o.P.some(i=>used.has(i)))) continue;
        c.P=[rem[0].i]; c.first=c.last=rem[0].i; c.partial=true; c.forced=true; }
      if(c.partial && !c.forced && got.some(g=>!g.partial && (c.pfx || g.it.tk.some(a=>c.it.strong.some(b=>sameW(a.s,b.s)))))) continue;
      got.push(c); c.P.forEach(i=>used.add(i)); }
    got.sort((x,y)=>x.first-y.first);
    /* "ולנקות שניים" אחרי "להתקין מזגן": פועל בלי שם, משלימים מהפריט הקודם */
    const lastAcc=got[got.length-1] || lastM;
    if(lastAcc){ W.forEach((w,i)=>{ if(used.has(i)||w.num!==null||w.skip||w.unit) return; const base=lastAcc.it; if(!base.key) return;
        const alt=plT.find(o=>o.key===base.key && o!==base && o.tk.some(tok=>tok.weak && mt(tok,w)===2)); const same=!alt && base.tk.some(tok=>tok.weak && mt(tok,w)===2) && !got.some(g=>g.it===base) ? base : null; const pick=alt||same;
        if(pick && !got.some(g=>g.it===pick)){ const c={it:pick,P:[i],score:1,partial:false,ctx:false,lp:false,onlyOpt:false,first:i,last:i,qty:null,carry:true}; got.push(c); used.add(i); } }); got.sort((x,y)=>x.first-y.first); }
    /* ---- כמויות: כל מספר הולך לפריט שלידו ---- */
    const at=i=>got.find(g=>g.P.includes(i));
    let freeNum=null;
    W.forEach((w,i)=>{ if(w.num===null||w.isPrice) return; if(w.num>99999 || w.num<=0) return; const nx=W[i+1], pv=W[i-1]; let m=null;
      if(nx && nx.num===null && at(i+1) && !nx.unit) m=at(i+1);
      else if(nx && nx.unit){ const u=nx.c; const c1=got.filter(g=>hasUnit(g.it,u)); if(c1.length) m=c1.sort((x,y)=>Math.min(Math.abs(x.first-i),Math.abs(x.last-i))-Math.min(Math.abs(y.first-i),Math.abs(y.last-i)))[0];
        else { const c2=acc.filter(g=>g.it && hasUnit(g.it,u)); if(c2.length){ const g=c2[c2.length-1]; if(!g.hadNum){ g.item.qty=w.num; g.hadNum=true; } return; }
          if(prev){ const pi=q.items.find(it=>{ const t=plT.find(o=>o.p.id===it.id); return t && t.hasWeak && hasUnit(t,u); }); if(pi){ pi.qty=w.num; w.done=true; return; } }
          /* "3 שעות" בלי פריט שנמכר לפי שעה: השעות שייכות לעבודה שנאמרה לידן */
          if(/^פעמים$/.test(u)){ const near=got.filter(g=>g.first<i).pop(); if(near){ near.qty=w.num; near.hadNum=true; } return; }
          if(/^ה?שעו?ת?$|^שעה$/.test(u)){ const near=got.filter(g=>g.first<i).pop() || got[0]; if(near) m=near; else return; } else return; } }
      else if(nx && nx.num===null && DESC_U.test(nx.c)) return;
      else if(nx && nx.num===null && !nx.skip && got.filter(g=>g.it.strong.some(t=>mt(t,nx)===2)).length===1) m=got.find(g=>g.it.strong.some(t=>mt(t,nx)===2));
      else { let k=i-1; while(k>=0 && W[k].num===null && /^(של|ב|כ)$/.test(W[k].raw)) k--; if(k>=0 && at(k)) m=at(k); else if(nx && at(i+2) && !(W[i+1]&&W[i+1].unit)) m=at(i+2); }
      if(!m && (w.pre==="ו" || (pv && /^ו?(עוד|גם)$/.test(pv.raw)))){ const b=got.filter(g=>g.last<i).pop(); if(b){ b.qty=b.hadNum ? (b.qty||1)+w.num : w.num; b.hadNum=true; return; } }
      /* "ברז מטבח 450": מספר גדול אחרי שם של עבודה שלא נמכרת לפי מטר/שעה/מנה הוא מחיר שנאמר, לא כמות */
      if(!m && w.num>=50 && !(nx && nx.unit) && price===null){ const b=got.filter(g=>g.last<i).pop(); if(b && b.ownPrice===undefined){ b.ownPrice=incVat ? Math.round(w.num/1.18*100)/100 : w.num; return; } }
      if(m && i>m.last && w.num>=50 && !(nx && nx.unit) && (!/מר(\s|$)|מטר|שעה|אדם|מנה|יחיד|קג|קילו/.test(m.it.nm) || (m.hadNum && price===null))){ if(m.ownPrice===undefined) m.ownPrice=incVat ? Math.round(w.num/1.18*100)/100 : w.num; return; }
      if(m){ m.qty=(m.qty&&m.sum)?m.qty+w.num:w.num; m.hadNum=true; } else if(freeNum===null) freeNum=w.num; });
    /* אירוע כהקשר ("לחתונה") עם שעות: מקבל את השעות */
    const leftover=W.filter((w,i)=>!used.has(i) && w.num===null && !w.skip && !w.unit && w.forms.length);
    /* ---- מחיר שנאמר ליד פריט מהמחירון: מחיר מיוחד להצעה הזאת ---- */
    let priced=null; if(price!==null && got.length){ priced=got.filter(g=>g.first<pricePos).pop() || got[0]; }
    const beforeNew=prevItem; let firstNew=null;
    for(const g of got){
      const qty=g.qty||1;
      /* "ביקור ואבחון": החצי השני של אותו שם, לא פריט נוסף */
      const ex=acc.find(a=>a.it===g.it);
      if(ex && g.P.length===1 && W[g.first-1] && W[g.first-1].raw==="של" && !g.hadNum) continue;
      if(ex){ if(prev && ex.fromPrev){ if(g.hadNum) ex.item.qty=qty; continue; }
        if(g.ctx || g.onlyOpt && cont) continue;
        if(ex.si===si && !g.carry){ ex.item.qty = (!ex.hadNum && g.hadNum && !/(^|\s)ו?(עוד|גם)(\s|$)/.test(sg)) ? qty : (ex.hadNum||g.hadNum)?(ex.item.qty+(g.hadNum?qty:1)):ex.item.qty+1; ex.hadNum=true; } else if(g.hadNum && !ex.hadNum){ ex.item.qty=qty; ex.hadNum=true; }
        lastM=ex; continue; }
      let item;
      const pex=prev ? q.items.find(i=>i.id===g.it.p.id) : null;
      if(pex){ pex.qty = /(^|\s)ו?(תוסיף|תוסיפי|להוסיף|עוד)(\s|$)/.test(sg) ? (pex.qty||1)+qty : (g.hadNum ? qty : pex.qty); acc.push({it:g.it,item:pex,si,hadNum:!!g.hadNum,ctx:g.ctx,lp:g.lp,fromPrev:true}); prevItem=pex; lastM=acc[acc.length-1]; continue; }
      /* "שלושה חדרים ב-800": בלי "לחדר" או "כל אחד" זה המחיר על הכל */
      const each=v=>(qty>1 && !perMark) ? Math.round(v/qty*100)/100 : v;
      if(g===priced) item={id:null,name:g.it.p.name,qty,price:each(price),discount:0};
      else if(g.ownPrice!==undefined) item={id:null,name:g.it.p.name,qty,price:each(g.ownPrice),discount:0};
      else item={id:g.it.p.id,name:g.it.p.name,qty,price:null,discount:0};
      if(!firstNew) firstNew=item; q.items.push(item); const a={it:g.it,item,si,hadNum:!!g.hadNum,ctx:g.ctx,lp:g.lp,partial:g.partial}; acc.push(a); prevItem=item; lastM=a;
    }
    if(got.length){ const lead=W.slice(0,got[0].first).filter((w,i)=>w.num===null && !w.skip && !w.unit && w.forms.length && !used.has(i) && !/^ו?(בניית|החלפת|התקנת|תיקון|ניקוי|בדיקת|פירוק|צביעת|הרכבת|הוספת|עוד|גם)$/.test(w.c));
      if(cont && lead.length && lead.length<=3 && beforeNew && !beforeNew.id){ const v=(beforeNew.name.match(/^(החלפת|התקנת|תיקון|ניקוי|פתיחת|צביעת|פירוק|הוספת|הרכבת|העברת|הובלת)\s/)||[])[1]; const nm=((v?v+" ":"")+lead.map(w=>w.c).join(" ")).trim(); const item={id:null,name:nm,qty:1,price:null,discount:0}; q.items.splice(q.items.indexOf(firstNew)<0?q.items.length:q.items.indexOf(firstNew),0,item); acc.push({it:null,item,si}); }
      continue; }
    /* "שתי ניאגרות, 450 שקל" / "..., 450": מחיר שנאמר לבד, אחרי פסיק, שייך לפריט שנאמר לפניו (ולא כמות) */
    if(lastM && lastM.item && lastM.it && !leftover.length && lastM.item.price===null && W.every(w=>w.num!==null || /^(שקלים|שקל|שח|)$/.test(w.c))){
      const nums=W.filter(w=>w.num!==null);
      const unitIt=/מר(\s|$)|מטר|שעה|אדם|מנה|יחיד|קג|קילו/.test(lastM.it.nm);
      const v = price!==null ? price : (nums.length===1 && nums[0].num>=50 && !unitIt ? (incVat ? Math.round(nums[0].num/1.18*100)/100 : nums[0].num) : null);
      if(v!==null){ const it=lastM.item, qn=it.qty||1; it.price=(qn>1 && !perMark) ? Math.round(v/qn*100)/100 : v; it.id=null; continue; }
    }
    /* ---- שום דבר מהמחירון: אולי פריט חדש שצריך לשאול עליו מחיר ---- */
    const LOC=/^[בל]ה?(סלון|מטבח|אמבטיה|חדר|חדרי|מרפסת|גינה|חצר|גג|שירותים|מקלחת|מסדרון|ממד|כניסה|מחסן|משרד|קומה|פינת|בית|דירה)$|^(שינה|ילדים|רחצה|עבודה|אוכל|הורים|עוד|גם|כמו|כן)$/;
    const stW=leftover;
    if(price===null && stW.length && stW.every(w=>LOC.test(w.c)) && lastM && lastM.it){ const sib=plT.filter(o=>o!==lastM.it && o.strong.some(a=>lastM.it.strong.some(b=>a.s===b.s)) && o.strong.some(a=>stW.some(w=>mt(a,w)===2)));
      if(sib.length===1){ const exs=acc.find(a=>a.it===sib[0]); if(exs){ exs.item.qty=exs.hadNum ? exs.item.qty+(freeNum||1) : (freeNum||exs.item.qty); exs.hadNum=true; } else { const item={id:sib[0].p.id,name:sib[0].p.name,qty:freeNum||1,price:null,discount:0}; q.items.push(item); const a={it:sib[0],item,si,hadNum:!!freeNum}; acc.push(a); prevItem=item; lastM=a; } continue; } }
    if(price===null && stW.every(w=>LOC.test(w.c))){ if(freeNum && lastM && lastM.item){ lastM.item.qty=lastM.hadNum ? lastM.item.qty+freeNum : freeNum; lastM.hadNum=true; } continue; }
    const SMALLX=/^(מה|נשמע|שלומך|שלומכם|איך|הולך|קורה|המצב|מצב|בוקר|ערב|לילה|טוב|תודה|רבה|ביי|להתראות|כן|לא|הלו|בדיקה|ניסיון|נסיון|אתה|את|מי|זה|שומע|שומעת|אותי|רגע|שניה|שנייה|סבבה|בסדר|מעולה|יופי|נו|אה|אמ|אממ|משהו|עובד|עובדת|בבית|בדירה|לדעת|אפשר|כמה|עולה|יעלה|מחיר|אחזור|חוזר|חוזרת|אליך|אלייך|אליכם|איתך|אדבר|נדבר|אתקשר|מחר|עכשיו|כבר|אחכ|אחרכך|שוב|סליחה|חכה|תחכה|קודם|מאוחר|יותר|היום|אותו|אותה|דבר|כמו|בפעם|פעם|הקודמת|שעברה|רגיל|כרגיל|שסיכמנו|סיכמנו|שדיברנו|ככה|זהו|הכל|הכול)$/;
    const isVerb=VERBRE.test(sg);
    const CTXW=/^(ל?יומולדת|לילד|לילדה|לילדים|לחתונה|לאירוע|לברמצווה|לבתמצווה|לברית|לבריתה)$/; const chatter=(stW.length>0 && stW.every(w=>CTXW.test(w.c)||SMALLX.test(w.c))) || /(דיברתי|דיברנו|אמרתי|אמר לי|אמרה לי|סיכמנו|ביקש|שאל|התקשר|רוצה מחיר|מחכה|נדבר|יחזור|תחזור)/.test(sg) && price===null && !isVerb;
    const SMALL=SMALLX; const __unused=/^(מה|נשמע|שלומך|שלומכם|איך|הולך|קורה|המצב|מצב|בוקר|ערב|לילה|טוב|תודה|רבה|ביי|להתראות|כן|לא|הלו|בדיקה|ניסיון|נסיון|אתה|את|מי|זה|שומע|שומעת|אותי|רגע|שניה|שנייה|סבבה|בסדר|מעולה|יופי|נו|אה|אמ|אממ|משהו|עובד|עובדת|בבית|בדירה|לדעת|אפשר|כמה|עולה|יעלה|מחיר|אחזור|חוזר|חוזרת|אליך|אלייך|אליכם|איתך|אדבר|נדבר|אתקשר|מחר|עכשיו|כבר|אחכ|אחרכך|שוב|סליחה|חכה|תחכה|קודם|מאוחר|יותר|היום)$/; const uniq=new Set(stW.filter(w=>!SMALL.test(w.c) && !CTXW.test(w.c)).map(w=>w.forms[0]).filter(x=>!/^(רוצ|צריכ|נתתי|מבקש|מבקשת)$/.test(x))).size;
    const listCont=!isVerb && price===null && prevItem && uniq>=1 && uniq<=4;
    const nounItem=price===null && !isVerb && !chatter && uniq>=1 && uniq<=4;
    if(price!==null || isVerb || (listCont && !chatter) || nounItem){
      const VERB={"להחליף":"החלפת","להתקין":"התקנת","לתקן":"תיקון","לפתוח":"פתיחת","לצבוע":"צביעת","לפרק":"פירוק","להוסיף":"הוספת","לנקות":"ניקוי","להרכיב":"הרכבת","לרצף":"ריצוף","לגזום":"גיזום","להוביל":"הובלת","להעביר":"העברת","לצלם":"צילום"};
      let nm=W.filter((w,i)=>w.num===null && !w.per && !CTXW.test(w.c) && !(w.skip && /^(שקלים|שקל|שח|₪|ב|ב-|במחיר|מחיר|עולה|תמורת|בעלות)$/.test(w.raw.replace(/[,.]/g,""))) && !w.unit).map(w=>w.raw.replace(/[,.]+$/,"")).join(" ")
        .replace(/(^|\s)ו?(להחליף|להתקין|לתקן|לפתוח|לצבוע|לפרק|להוסיף|לנקות|להרכיב|לרצף|לגזום|להוביל|להעביר|לצלם)(?=\s|$)/g,(m,a,v)=>a+VERB[v])
        .replace(/(^|\s)(נתתי|רוצה|רוצים|צריך|צריכה|צריכים|מבקש|מבקשת|עוד|גם)(?=\s|$)/g," ").replace(/(^|\s)(את|כל)(?=\s|$)/g," ").replace(/\s+/g," ").trim().replace(/^ו(?=[א-ת]{3,})/,"").replace(/\s+(של|עם|את|ב|ל)$/,"").trim();
      { const seen=[]; nm=nm.split(" ").filter(w=>{ const k=stem(w.replace(/^[הל](?=[א-ת]{3,})/,"")); if(k.length>1 && seen.some(x=>sameW(x,k))) return false; seen.push(k); return true; }).join(" ").replace(/\s+(של|עם|את|ב|ל)$/,"").trim(); }
      if(listCont && prevItem && !prevItem.id && !isVerb){ const v=(prevItem.name.match(/^(החלפת|התקנת|תיקון|ניקוי|פתיחת|צביעת|פירוק|הוספת|הרכבת|העברת)\s/)||[])[1]; if(v && !nm.startsWith(v)) nm=v+" "+nm; }
      if(nm.length>1){ const fp=(price===null && freeNum>=50) ? (incVat ? Math.round(freeNum/1.18*100)/100 : freeNum) : null; const uq=W.find((w,i)=>w.num!==null && !w.isPrice && W[i+1] && W[i+1].unit); const item={id:null,name:nm,qty:fp!==null?1:(freeNum||((perMark && uq)?uq.num:1)),price:fp!==null?fp:price,discount:0}; q.items.push(item); acc.push({it:null,item,si}); prevItem=item; lastM=null; }
    }
  }
  /* ---- אירוע שנאמר רק כהקשר: נשאר רק אם אין פריט קרוב אליו, או שנאמרו לו שעות ---- */
  for(const a of acc.slice()){ if(!a.it || !a.ctx || a.fromPrev) continue; const others=acc.filter(o=>o!==a);
    const family=others.some(o=>o.it && o.it.strong.some(x=>a.it.strong.some(y=>sameW(x.s,y.s))));
    if(family || (a.lp && !a.hadNum && others.length)){ q.items=q.items.filter(i=>i!==a.item); acc.splice(acc.indexOf(a),1);
      /* השעות שנאמרו שייכות לפריט שנשאר */
      if(family && a.hadNum){ const o=others.find(o=>o.it && !o.hadNum && o.it.strong.some(x=>a.it.strong.some(y=>sameW(x.s,y.s)))); if(o){ o.item.qty=a.item.qty; o.hadNum=true; } } } }
  { const plNames=q.items.filter(i=>i.id).map(i=>toks((S.pl.find(p=>p.id===i.id)||{}).name||"")); if(plNames.length) q.items=q.items.filter(i=>{ if(i.id || i.price!==null || (prev && prev.items.some(o=>!o.id && o.name===i.name))) return true; const w=toks(i.name); return !(w.length && w.every(x=>plNames.some(n=>n.some(y=>sameW(x,y))))); }); }
  if(disc!==null) q.items.forEach(i=>i.discount=disc);
  for(const [a,n] of placeD){ const re=new RegExp("(^|\\s)"+a+"(?=\\s|$)"); const it=q.items.find(i=>!i.id && re.test(i.name) && !/חדרים/.test(i.name) && !S.pl.some(p=>p.name===i.name)); if(it) it.name=it.name.replace(re,"$1"+a+" "+n+" חדרים"); }
  /* סכום כולל בלי פריט מוכר ("תעשה לו הכל 2500"): שורה אחת עם תיאור העבודה */
  if(!q.items.length && q.lump) q.items.push({id:null,name:"עבודה לפי הסיכום",qty:1,price:null,discount:0});
  return (q.items.length || prev) ? q : null;
}
window.tagidParse=function(pl,text){ S.pl=pl; try{ return parseLocal(text,null); }catch(e){ return null; } }; })();
