import { serve } from "https://deno.land/std@0.220.0/http/server.ts";

// ===== Deno Deploy Environment Variable ကနေ ဖတ်မယ် =====
const JSON_URL = Deno.env.get("JSON_URL") || "";

serve(async (req: Request) => {
  const url = new URL(req.url);

  if (url.pathname === "/api/keys") {
    if (!JSON_URL) {
      return new Response(JSON.stringify({ error: "JSON_URL environment variable not set" }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    }
    try {
      const res = await fetch(JSON_URL);
      const data = await res.json();
      return new Response(JSON.stringify(data), {
        headers: {
          "content-type": "application/json",
          "access-control-allow-origin": "*",
        },
      });
    } catch {
      return new Response(JSON.stringify({ error: "Failed to fetch data" }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    }
  }

  if (url.pathname === "/" || url.pathname === "/index.html") {
    const html = generateHTML();
    return new Response(html, {
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }

  return new Response("Not Found", { status: 404 });
}, { port: 8000 });

function generateHTML(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>Key Manager</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background:#0f0f1a;color:#e0e0e0;min-height:100vh;padding:20px}
h1{text-align:center;margin-bottom:24px;font-size:1.6rem;background:linear-gradient(135deg,#00d2ff,#7b2ff7);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.best-box{background:linear-gradient(135deg,#1a1a3e,#2d1b69);border:2px solid #7b2ff7;border-radius:16px;padding:24px;margin-bottom:30px;text-align:center;box-shadow:0 0 30px rgba(123,47,247,0.3);position:relative;overflow:hidden}
.best-box::before{content:'';position:absolute;top:-50%;left:-50%;width:200%;height:200%;background:conic-gradient(from 0deg,transparent,rgba(123,47,247,0.1),transparent);animation:rotateBg 6s linear infinite}
@keyframes rotateBg{to{transform:rotate(360deg)}}
.best-box>*{position:relative;z-index:1}
.badge{display:inline-block;background:linear-gradient(135deg,#ff6b6b,#ee5a24);color:#fff;padding:4px 16px;border-radius:20px;font-size:.75rem;font-weight:700;margin-bottom:12px;letter-spacing:1px;text-transform:uppercase}
.best-box .name{font-size:1.4rem;font-weight:700;color:#fff;margin-bottom:6px}
.best-box .exp{font-size:.95rem;color:#aaa;margin-bottom:4px}
.days-left{font-size:2rem;font-weight:800;background:linear-gradient(90deg,#00d2ff,#7b2ff7);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin:8px 0}
.slot-info{font-size:.85rem;color:#ccc;margin-bottom:14px}
.key-hidden{font-size:1rem;color:#888;margin-bottom:10px;font-style:italic}
.key-revealed{font-size:1.1rem;color:#00ff88;font-weight:700;word-break:break-all;margin-bottom:10px;padding:10px;background:rgba(0,255,136,0.08);border-radius:8px;border:1px solid rgba(0,255,136,0.2)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
.card{background:#1a1a2e;border:1px solid #2a2a4a;border-radius:14px;padding:20px;transition:transform .2s,box-shadow .2s}
.card:hover{transform:translateY(-3px);box-shadow:0 8px 25px rgba(0,0,0,0.4)}
.card .card-name{font-size:1.1rem;font-weight:700;color:#fff;margin-bottom:8px}
.card .card-exp{font-size:.85rem;color:#aaa;margin-bottom:4px}
.card .card-days{font-size:1.3rem;font-weight:700;color:#00d2ff;margin:6px 0}
.card .card-slot{font-size:.8rem;color:#999;margin-bottom:12px}
.key-text{color:#00ff88;font-weight:700;word-break:break-all;padding:8px;background:rgba(0,255,136,0.06);border-radius:6px;font-size:.9rem}
.btn{padding:10px 24px;border:none;border-radius:10px;font-size:.9rem;font-weight:700;cursor:pointer;transition:all .2s}
.btn-generate{background:linear-gradient(135deg,#7b2ff7,#00d2ff);color:#fff}
.btn-generate:hover{opacity:.85;transform:scale(1.03)}
.btn-copy{background:#2a2a4a;color:#00ff88;padding:10px 16px}
.btn-copy:hover{background:#3a3a5a}
.btn-group{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}
.loading{text-align:center;padding:60px;color:#888;font-size:1.1rem}
.no-data{text-align:center;padding:60px;color:#666;font-size:1rem}
</style>
</head>
<body>
<h1>Available Keys</h1>
<div id="best-container"></div>
<div id="card-container"><div class="loading">Loading...</div></div>
<script>
const API="/api/keys";
function getDaysLeft(d){const n=new Date();n.setHours(0,0,0,0);const e=new Date(d);e.setHours(0,0,0,0);return Math.ceil((e-n)/(864e5))}
function hasEmptySlot(i){return(i.android_id_1||"").trim()===""||(i.android_id_2||"").trim()===""}
function getSlotText(i){const a=(i.android_id_1||"").trim(),b=(i.android_id_2||"").trim();if(a===""&&b==="")return"Slot 1 & 2 available";if(a==="")return"Slot 1 available";if(b==="")return"Slot 2 available";return"No slot"}
function escHtml(s){const d=document.createElement("div");d.textContent=s||"";return d.innerHTML}
function escAttr(s){return(s||"").replace(/\\\\/g,"\\\\\\\\").replace(/'/g,"\\\\'").replace(/"/g,"&quot;")}
function copyToClipboard(t,b){navigator.clipboard.writeText(t).then(()=>{const o=b.textContent;b.textContent="Copied!";setTimeout(()=>b.textContent=o,1500)})}

async function loadData(){
  try{
    const r=await fetch(API);const raw=await r.json();
    const all=Array.isArray(raw)?raw:(raw.data||raw.keys||raw.results||[]);
    const available=all.filter(i=>getDaysLeft(i.expiration_date)>0&&hasEmptySlot(i));
    available.sort((a,b)=>getDaysLeft(b.expiration_date)-getDaysLeft(a.expiration_date));
    const bc=document.getElementById("best-container"),cc=document.getElementById("card-container");
    if(!available.length){bc.innerHTML="";cc.innerHTML='<div class="no-data">No available keys found.</div>';return}

    const best=available[0],bd=getDaysLeft(best.expiration_date);
    bc.innerHTML=\`<div class="best-box">
      <div class="badge">Best Available Key</div>
      <div class="name">\${escHtml(best.name)}</div>
      <div class="days-left">\${bd} days left</div>
      <div class="exp">Expires: \${best.expiration_date}</div>
      <div class="slot-info">\${getSlotText(best)}</div>
      <div id="best-key-area"><div class="key-hidden">Key is hidden — click Generate to reveal</div></div>
      <div class="btn-group" style="justify-content:center;margin-top:14px">
        <button class="btn btn-generate" onclick="revealBestKey()">Generate Key</button>
        <button class="btn btn-copy" id="best-copy-btn" style="display:none" onclick="copyBestKey()">Copy</button>
      </div>
    </div>\`;
    window.__bestKey=best.key;

    const rest=available.slice(1);
    if(!rest.length){cc.innerHTML="";return}
    let h='<div class="grid">';
    rest.forEach((item,idx)=>{
      const d=getDaysLeft(item.expiration_date);
      h+=\`<div class="card">
        <div class="card-name">\${escHtml(item.name)}</div>
        <div class="card-days">\${d} days left</div>
        <div class="card-exp">Expires: \${item.expiration_date}</div>
        <div class="card-slot">\${getSlotText(item)}</div>
        <div class="card-key-area" id="card-key-\${idx}">
          <button class="btn btn-generate" onclick="revealCardKey(\${idx},'\${escAttr(item.key)}')">Generate Key</button>
        </div>
      </div>\`;
    });
    h+='</div>';cc.innerHTML=h;
  }catch(e){document.getElementById("card-container").innerHTML='<div class="no-data">Error loading data.</div>';console.error(e)}
}
function revealBestKey(){document.getElementById("best-key-area").innerHTML='<div class="key-revealed">'+escHtml(window.__bestKey)+'</div>';document.getElementById("best-copy-btn").style.display="inline-block"}
function copyBestKey(){copyToClipboard(window.__bestKey,document.getElementById("best-copy-btn"))}
function revealCardKey(idx,key){document.getElementById("card-key-"+idx).innerHTML='<div class="key-text">'+escHtml(key)+'</div><div class="btn-group"><button class="btn btn-copy" onclick="copyToClipboard(\\''+escAttr(key)+'\\',this)">Copy</button></div>'}
loadData();
</script>
</body>
</html>`;
}
