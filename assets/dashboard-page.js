const outlet = localStorage.getItem("gc_outlet") || "TP6";
const outletName = localStorage.getItem("gc_outlet_name") || outlet;
const N8N_BASE = location.hostname === "kitchen.gongcha-id.app" ? "https://kitchen.gongcha-id.app/webhook" : "http://130.162.193.104:5678/webhook";
const API_KEY = "9e83298c6ba14f91ad587403";
const logoutDialog = document.querySelector(".logout-dialog");
document.querySelector(".logout").onclick = () => logoutDialog.showModal();
function logoutClose(){
  if(matchMedia("(prefers-reduced-motion:reduce)").matches){logoutDialog.close();return}
  logoutDialog.classList.add("closing");
  logoutDialog.addEventListener("animationend",()=>{logoutDialog.classList.remove("closing");logoutDialog.close()},{once:true});
}
logoutDialog.addEventListener("cancel",e=>{e.preventDefault();logoutClose()});
document.querySelector(".cancel-logout").onclick = () => logoutClose();
document.querySelector(".confirm-logout").onclick = () => {
  logoutClose();
  document.body.classList.add("leaving");setTimeout(()=>location.replace("login-studio.html"),matchMedia("(prefers-reduced-motion:reduce)").matches?0:220);
};
const rankingDialog = document.querySelector(".ranking-dialog");
document.querySelectorAll("[data-ranking]").forEach(btn => btn.onclick = () => {
  const mode = btn.dataset.ranking;
  document.getElementById("ranking-title").textContent = btn.querySelector("strong").textContent;
  for (const ol of rankingDialog.querySelectorAll("ol")) ol.hidden = ol.id !== `${mode}-top`;
  rankingDialog.showModal();
  rankingDialog.querySelector(".ranking-close").focus();
});
function rankingClose(){
  if(matchMedia("(prefers-reduced-motion:reduce)").matches){rankingDialog.close();return}
  rankingDialog.classList.add("closing");
  rankingDialog.addEventListener("animationend",()=>{rankingDialog.classList.remove("closing");rankingDialog.close()},{once:true});
}
rankingDialog.addEventListener("cancel",e=>{e.preventDefault();rankingClose()});
rankingDialog.querySelector(".ranking-close").onclick = rankingClose;
const now = new Date();
const iso = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const today = iso(now);
let picked = new URLSearchParams(location.search).get("date") || today;
if (!/^\d{4}-\d{2}-\d{2}$/.test(picked) || Number.isNaN(new Date(picked+"T12:00:00").getTime())) picked=today;
const hour=now.getHours();
const greeting = document.querySelector(".greeting");
const salutation = document.createElement("span");
salutation.className = "salutation";
salutation.textContent = hour<11?"Selamat pagi":hour<15?"Selamat siang":hour<18?"Selamat sore":"Selamat malam";
const outletLabel = document.createElement("span");
outletLabel.className = "outlet-name";
outletLabel.textContent = outletName.replace(/^Gong\s+Cha\s*/i,"").trim();
greeting.replaceChildren(salutation,outletLabel);
const dates=document.querySelector(".dates");
let skus=[];
// Read the same SKU catalogue used by the entry pages without running their UI.
fetch("assets/report-page.js").then(r=>r.text()).then(source=>{
  const block=source.match(/const skus = (\[[\s\S]*?\n\]);/);
  if(block)skus=JSON.parse(block[1]);
  refresh();
}).catch(()=>refresh());
const colors=["#749b84","#b1c79e","#d5b76f","#a698bb","#87b6c6","#d69387","#8aa071","#ca856f","#78a88f","#b9a24f"];
const format=n=>new Intl.NumberFormat("id-ID",{maximumFractionDigits:2}).format(n);
const weight=(qty,unit)=>unit==="KG"?qty*1000:qty;
function refresh(){
  for(const mode of ["production","waste"]){
    let ledger={};try{ledger=JSON.parse(localStorage.getItem(`gc-report-v1:${outlet}:${mode}:${picked}`))||{}}catch{}
    const rows=skus.map((s,i)=>({
      name:s[1],
      unit:mode==="waste"&&i<13?"ML":s[2],
      qty:Number(ledger[s[0]]?.total)||0
    })).filter(s=>s.qty>0).map(s=>({...s,share:weight(s.qty,s.unit)})).sort((a,b)=>b.share-a.share);
    const totalShare=rows.reduce((sum,s)=>sum+s.share,0);
    let offset=0;
    const stops=rows.map((s,i)=>{const from=offset;offset+=(s.share/totalShare)*100;return `${colors[i%colors.length]} ${from.toFixed(2)}% ${offset.toFixed(2)}%`});
    const pie=document.getElementById(`${mode}-pie`);
    pie.style.background=totalShare?`conic-gradient(${stops.join(",")})`:"#d5dcd4";
    pie.setAttribute("aria-label",totalShare?rows.map(s=>`${s.name}: ${Math.round((s.share/totalShare)*100)}% (${format(s.qty)} ${s.unit})`).join(", "):"Belum ada catatan");
    const unitTotals=["GR","ML","KG"].map(unit=>{
      const total=rows.filter(s=>s.unit===unit).reduce((sum,s)=>sum+s.qty,0);
      return total?`${format(total)} ${unit}`:null;
    }).filter(Boolean).join(" + ");
    document.getElementById(`${mode}-note`).textContent=rows.length?`${rows.length} SKU · ${unitTotals}`:'Belum ada catatan';
    const list=document.getElementById(`${mode}-top`);list.replaceChildren();
    rows.slice(0,3).forEach((s,i)=>{
      const pct=Math.round((s.share/totalShare)*100);
      const li=document.createElement("li");
      li.innerHTML=`<span class="rank-number">${i+1}</span><span class="rank-name">${s.name}</span><span class="rank-qty">${format(s.qty)} ${s.unit} · ${pct}%</span>`;
      list.appendChild(li);
    });
    if(!rows.length){const empty=document.createElement("li");empty.className="empty";empty.textContent="Belum ada catatan";list.appendChild(empty)}
  }
  document.querySelectorAll("[data-page]").forEach(a=>a.href=`${a.dataset.page}.html?date=${picked}&from=dashboard`);
}
let checking=false;
async function checkServerStatus(){
  if(checking||document.hidden)return;
  checking=true;
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),4000);
  const tile=document.querySelector('#server-status');
  try{
    const r=await fetch(`${N8N_BASE}/prod-waste-state?outlet=${encodeURIComponent(outlet)}&date=${picked}&key=${API_KEY}`,{signal:controller.signal,cache:'no-store'});
    if(!r.ok)throw Error();
    const data=await r.json();
    if(!data?.totals)throw Error();
    tile.dataset.state='live';
    document.querySelector('#status-label').textContent='Live';
    document.querySelector('#status-detail').textContent='n8n Oracle dapat dihubungi';
  }catch{
    tile.dataset.state='offline';
    document.querySelector('#status-label').textContent='Lokal';
    document.querySelector('#status-detail').textContent='Server belum terjangkau · data tersimpan lokal';
  }finally{
    clearTimeout(timeout);checking=false;
  }
}
function selectDate(value,smooth=true){
  picked=value;
  dates.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.date===value)));
  const active=dates.querySelector(`[data-date="${value}"]`);
  if(active)dates.scrollTo({left:active.offsetLeft+active.offsetWidth/2-dates.clientWidth/2,behavior:smooth&&!matchMedia("(prefers-reduced-motion:reduce)").matches?"smooth":"auto"});
  history.replaceState(null,"",`?date=${picked}`);
  refresh();
  checkServerStatus();
}
const center=new Date(picked+"T12:00:00");
const start=new Date(Math.min(center,now));start.setDate(start.getDate()-15);
const end=new Date(Math.max(center,now));end.setDate(end.getDate()+15);
for(let d=new Date(start);d<=end;d.setDate(d.getDate()+1)){
  const value=iso(d),button=document.createElement("button");
  button.dataset.date=value;
  button.className=value===today?"today":"";
  button.innerHTML=value===today?`<b>Today</b><small>${d.toLocaleDateString("id-ID",{day:"numeric",month:"short"})}</small>`:`<b>${d.getDate()}</b><small>${d.toLocaleDateString("id-ID",{weekday:"short"})}</small>`;
  button.setAttribute("aria-label",d.toLocaleDateString("id-ID",{dateStyle:"full"}));
  button.onclick=()=>selectDate(value);
  dates.appendChild(button);
}
const jump=document.querySelector(".jump");
dates.addEventListener("scroll",()=>{
  const r=dates.querySelector(".today").getBoundingClientRect(),bounds=dates.getBoundingClientRect();
  const left=r.right<bounds.left,right=r.left>bounds.right;
  jump.hidden=!left&&!right;
  jump.style.left=left?"8px":"auto";jump.style.right=left?"auto":"8px";
  jump.textContent=left?"← Today":"Today →";
},{passive:true});
jump.onclick=()=>selectDate(today);
document.querySelectorAll("[data-page]").forEach(a=>a.onclick=e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();document.body.classList.add("leaving");
  setTimeout(()=>location.href=a.href,matchMedia("(prefers-reduced-motion:reduce)").matches?0:220);
});
window.addEventListener("pageshow",()=>{document.body.classList.remove("leaving");refresh()});
window.addEventListener("storage",refresh);
window.addEventListener("resize",()=>selectDate(picked,false));
requestAnimationFrame(()=>selectDate(picked,false));
setInterval(checkServerStatus,30000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkServerStatus()});
