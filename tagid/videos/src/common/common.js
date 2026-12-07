
// ---------- original character (SVG), drawn fresh each frame ----------
function person(o){
  const s=o.skin||'#E8B08A', hair=o.hair||'#3A2A22', shirt=o.shirt||'#3D5A8A', pants=o.pants||'#26324F';
  const bl=o.blink?0.12:1, mood=o.mood||0, aL=o.armL||0, aR=o.armR||0, bob=o.bob||0, tilt=o.tilt||0;
  const brow = mood<0 ? `<path d="M150 205 l40 ${-mood*14}" stroke="${hair}" stroke-width="9" stroke-linecap="round"/><path d="M250 205 l-40 ${-mood*14}" stroke="${hair}" stroke-width="9" stroke-linecap="round"/>`
                       : `<path d="M148 200 q22 -14 44 0" stroke="${hair}" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M208 200 q22 -14 44 0" stroke="${hair}" stroke-width="9" fill="none" stroke-linecap="round"/>`;
  const mouth = mood<0 ? `<path d="M175 300 q25 -${18*(-mood)} 50 0" stroke="#7A3B2A" stroke-width="9" fill="none" stroke-linecap="round"/>`
                       : `<path d="M170 288 q30 ${16+mood*18} 60 0" stroke="#7A3B2A" stroke-width="9" fill="${mood>0.5?'#fff':'none'}" stroke-linecap="round"/>`;
  const cap = o.cap ? `<path d="M118 175 q82 -110 164 0 z" fill="#FFC72C"/><rect x="112" y="168" width="176" height="22" rx="11" fill="#E6B020"/><path d="M270 178 q50 4 70 22 l-70 0 z" fill="#E6B020"/>`
                    : (o.longhair ? `<path d="M108 230 q-6 -140 92 -140 q98 0 92 140 l0 120 q-20 20 -36 0 l0 -120 q-56 -40 -112 0 l0 120 q-16 20 -36 0 z" fill="${hair}"/>` : `<path d="M120 190 q80 -100 160 0 q-10 -40 -80 -46 q-70 6 -80 46z" fill="${hair}"/>`);
  const must = o.must ? `<path d="M160 270 q40 -22 80 0 q-40 14 -80 0z" fill="${hair}"/>` : '';
  const phone = o.phone ? `<g transform="translate(${o.phoneX||250} ${o.phoneY||440})"><rect x="0" y="0" width="56" height="96" rx="12" fill="#10131A"/><rect x="6" y="8" width="44" height="72" rx="6" fill="${o.phoneGlow||'#9CC8FF'}"/></g>` : '';
  return `<svg viewBox="0 0 400 600" width="100%" height="100%" style="position:static;overflow:visible">
   <ellipse cx="200" cy="590" rx="130" ry="18" fill="rgba(0,0,0,.18)"/>
   <g transform="translate(0 ${bob}) rotate(${tilt} 200 560)">
    <rect x="140" y="440" width="52" height="150" rx="24" fill="${pants}"/><rect x="208" y="440" width="52" height="150" rx="24" fill="${pants}"/>
    <rect x="128" y="575" width="74" height="26" rx="13" fill="#1C1C22"/><rect x="198" y="575" width="74" height="26" rx="13" fill="#1C1C22"/>
    <g transform="rotate(${aR} 128 350)"><rect x="96" y="340" width="44" height="160" rx="22" fill="${shirt}"/><circle cx="118" cy="505" r="24" fill="${s}"/></g>
    <rect x="120" y="320" width="160" height="170" rx="56" fill="${shirt}"/><rect x="230" y="330" width="44" height="150" rx="22" fill="#000" opacity=".08"/>
    ${o.overalls?`<rect x="148" y="380" width="104" height="110" rx="20" fill="${pants}"/><rect x="152" y="330" width="16" height="70" fill="${pants}"/><rect x="232" y="330" width="16" height="70" fill="${pants}"/>`:''}
    <g transform="rotate(${-aL} 272 350)"><rect x="260" y="340" width="44" height="160" rx="22" fill="${shirt}"/><circle cx="282" cy="505" r="24" fill="${s}"/></g>
    ${phone}
    <rect x="182" y="290" width="36" height="40" rx="12" fill="${s}"/>
    <circle cx="118" cy="240" r="22" fill="${s}"/><circle cx="282" cy="240" r="22" fill="${s}"/>
    <ellipse cx="200" cy="235" rx="84" ry="92" fill="${s}"/><ellipse cx="172" cy="196" rx="34" ry="22" fill="#fff" opacity=".18"/><path d="M262 200 q20 60 -20 120 q40 -50 20 -120z" fill="#000" opacity=".06"/>
    ${cap}
    <ellipse cx="170" cy="232" rx="11" ry="${15*bl}" fill="#1C1C22"/><ellipse cx="230" cy="232" rx="11" ry="${15*bl}" fill="#1C1C22"/>
    <circle cx="174" cy="226" r="${3.5*bl}" fill="#fff"/><circle cx="234" cy="226" r="${3.5*bl}" fill="#fff"/>
    ${brow}
    <ellipse cx="200" cy="258" rx="12" ry="9" fill="#D08E68"/>
    ${must}${mouth}
    ${mood>0.4?`<ellipse cx="150" cy="275" rx="16" ry="9" fill="#F08A7A" opacity=".45"/><ellipse cx="250" cy="275" rx="16" ry="9" fill="#F08A7A" opacity=".45"/>`:''}
   </g></svg>`;
}
const PRO={cap:true,must:true,overalls:true,shirt:'#4F6FA5',pants:'#22304D'};
// ---------- helpers ----------
const E=(x)=>x<0?0:x>1?1:x, ease=(x)=>1-Math.pow(1-E(x),3), back=(x)=>{x=E(x);const c=1.7;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)};
const $=id=>document.getElementById(id);
function words(el,src){ if(el.dataset.h===src) return; el.dataset.h=src; let y=false; el.innerHTML=src.split('|').map(line=>line.split(' ').filter(Boolean).map(w=>{let a=w.startsWith('*'); if(a){y=true;w=w.slice(1);} let z=w.endsWith('*'); if(z) w=w.slice(0,-1); const h=`<span class="w${y?' y':''}">${w}</span>`; if(z) y=false; return h;}).join(' ')).join('<br>'); }
function reveal(el,t,t0,step=0.12){ el.querySelectorAll('.w').forEach((w,i)=>{const k=back((t-t0-i*step)/0.35); w.style.opacity=E((t-t0-i*step)/0.2); w.style.transform=`translateY(${(1-k)*40}px) scale(${0.9+0.1*k})`;}); }

function blinkAt(t,seed){ const p=(t*0.45+seed)%1; return p>0.94; }
function endCard(root){ root.innerHTML=`<div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 42%,#2a2410 0,#0d1018 60%)"></div>
  <img src="../common/icon.png" id="ic6" style="position:absolute;left:400px;top:520px;width:280px;height:280px;border-radius:66px">
  <div id="t6a" style="position:absolute;left:90px;right:90px;top:860px;text-align:center;color:#fff;font-weight:900;font-size:150px;line-height:1">תגיד<span class="y">.</span></div>
  <div id="t6b" style="position:absolute;left:90px;right:90px;top:1040px;text-align:center;color:#fff;font-weight:900;font-size:64px;line-height:1.2">כסף בכיס. <span class="y">בלי בלגן.</span></div>
  <div id="t6c" style="position:absolute;left:150px;right:150px;top:1220px;text-align:center;background:#FFC72C;color:#10131A;font-weight:900;font-size:52px;border-radius:999px;padding:26px 20px">תגיבו ״השקה״ ←</div>
  <div id="t6d" style="position:absolute;left:90px;right:90px;top:1370px;text-align:center;color:#C9CCD3;font-weight:700;font-size:40px">בקרוב ב-App Store וב-Google Play</div>`; }
function endAnim(l){ const ki=back(l/0.5); $('ic6').style.transform=`scale(${ki}) rotate(${(1-ki)*-20}deg)`;
  [['t6a',0.3],['t6b',0.6],['t6c',1.0],['t6d',1.3]].forEach(([id,d])=>{const k=ease((l-d)/0.4); const e=$(id); e.style.opacity=E((l-d)/0.3); e.style.transform=`translateY(${(1-k)*40}px)`;});
  if(l>1.6) $('t6c').style.transform=`scale(${1+0.03*Math.sin((l-1.6)*6)})`; }
function scenes(SC,t){ const END=SC[SC.length-1][2]; for(const [id,a,b] of SC){ const fi=a===0?1:E((t-a)/0.22), fo=b>=END?1:E((b-t)/0.22); $(id).style.opacity=Math.min(fi,fo);} }
// hook caption: fully visible from frame 0 with a gentle punch
function hook(el,src,t){ words(el,src); el.querySelectorAll('.w').forEach((w,i)=>{ w.style.opacity=1; const k=1+0.06*Math.max(0,Math.sin((t*3-i*0.4)))*E(1-t/3); w.style.transform=`scale(${k})`;}); }
