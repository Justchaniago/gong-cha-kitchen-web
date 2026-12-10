const outlet = localStorage.getItem("gc_outlet") || "TP6";
const outletName = localStorage.getItem("gc_outlet_name") || outlet;
const session = gcSessionValid(gcSession()) ? gcSession() : null;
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
let leaderMode = "production";
document.querySelectorAll(".seg-switch [data-leader]").forEach(btn => btn.onclick = e => {
  e.stopPropagation();
  leaderMode = btn.dataset.leader;
  document.querySelectorAll(".seg-switch [data-leader]").forEach(b => b.setAttribute("aria-selected", String(b === btn)));
  refresh();
});
const leaderCard = document.getElementById("leader-card");
function openAuditModal(){
  rankingDialog.showModal();
  rankingDialog.querySelector(".ranking-close").focus();
}
leaderCard.onclick = e => { if (!e.target.closest("[data-leader]")) openAuditModal(); };
leaderCard.onkeydown = e => { if ((e.key==="Enter"||e.key===" ") && !e.target.closest("[data-leader]")) { e.preventDefault(); openAuditModal(); } };
function rankingClose(){
  if(matchMedia("(prefers-reduced-motion:reduce)").matches){rankingDialog.close();return}
  rankingDialog.classList.add("closing");
  rankingDialog.addEventListener("animationend",()=>{rankingDialog.classList.remove("closing");rankingDialog.close()},{once:true});
}
rankingDialog.addEventListener("cancel",e=>{e.preventDefault();rankingClose()});
rankingDialog.querySelector(".ranking-close").onclick = rankingClose;
async function refreshFromServer(){
  const btn=document.querySelector(".refresh");btn.disabled=true;
  btn.classList.remove("spinning");void btn.offsetWidth;btn.classList.add("spinning");
  try{
    const data=await n8nGetState(outlet,picked);
    for(const mode of ["production","waste"]){
      const type=mode==="production"?"produksi":"waste";
      const key=`gc-report-v1:${outlet}:${mode}:${picked}`;
      let ledger={};try{ledger=JSON.parse(localStorage.getItem(key))||{}}catch{}
      const totals=data?.totals?.[type]||{};
      const logs=(data?.logs||[]).filter(l=>l.type===type);
      let changed=false;
      skus.forEach(s=>{
        const srv=Number(totals[s.name]);
        if(srv>0&&(!ledger[s.id]||ledger[s.id].total!==srv)){
          const skuLogs=logs.filter(l=>l.sku===s.name).map(l=>({qty:l.qty,timestamp:l.timestamp?l.timestamp.replace(" ","T")+"+07:00":new Date().toISOString()}));
          ledger[s.id]={total:srv,last:skuLogs[0]?.timestamp||new Date().toISOString(),entries:skuLogs.length?skuLogs:[{qty:srv,timestamp:new Date().toISOString()}]};
          changed=true;
        }
      });
      if(changed){try{localStorage.setItem(key,JSON.stringify(ledger))}catch{}}
    }
  }catch{}
  btn.disabled=false;refresh();checkServerStatus();
}
document.querySelector(".refresh").onclick=refreshFromServer;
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
const skus = skuCatalogue;
const colors=["#749b84","#b1c79e","#d5b76f","#a698bb","#87b6c6","#d69387","#8aa071","#ca856f","#78a88f","#b9a24f"];
const format=n=>new Intl.NumberFormat("id-ID",{maximumFractionDigits:2}).format(n);
const weight=(qty,convert)=>qty*convert;
let recapMode = "production";
refresh();
document.querySelectorAll(".seg-switch [data-tab]").forEach(btn => btn.onclick = () => {
  recapMode = btn.dataset.tab;
  document.querySelectorAll(".seg-switch [data-tab]").forEach(b => b.setAttribute("aria-selected", String(b === btn)));
  refresh();
});

function skuCategory(s, unit) {
  if (unit === "ML") return "Teh";
  if (unit === "PCS") return "Packaging";
  return /TEA|COFFEE|MELON|HONEY|LYCHEE/i.test(s.name) ? "Teh" : "Topping";
}

function refresh(){
  const recapData = { production: [], waste: [] };
  for(const mode of ["production","waste"]){
    let ledger={};try{ledger=JSON.parse(localStorage.getItem(`gc-report-v1:${outlet}:${mode}:${picked}`))||{}}catch{}
    const rows=skus.map(s=>{
      const entry = ledger[s.id];
      const unit = mode==="waste"?s.wasteUom:s.uom;
      return {
        name:s.name,
        unit,
        category:skuCategory(s, unit),
        qty:Number(entry?.total)||0,
        batches:Array.isArray(entry?.entries)?entry.entries.length:(Number(entry?.total)>0?1:0),
        maxQty:s.maxQty,
        convert:s.convert
      };
    }).filter(s=>s.qty>0).map(s=>({...s,share:s.qty*s.convert})).sort((a,b)=>b.share-a.share);
    recapData[mode] = rows;
    const totalShare=rows.reduce((sum,s)=>sum+s.share,0);
    const list=document.getElementById(`${mode}-top`);list.replaceChildren();
    const leader=rows[0]?.share||1;
    rows.slice(0,3).forEach((s,i)=>{
      const pct=Math.round((s.share/totalShare)*100);
      const li=document.createElement("li");
      if(s.qty>s.maxQty)li.classList.add("over-threshold");
      const barPct=Math.max(4,Math.round((s.share/leader)*100));
      li.innerHTML=`<span class="rank-number">${i+1}</span><span class="rank-name">${s.name}</span><span class="rank-qty">${format(s.qty)} ${s.unit} · ${pct}%</span><span class="rank-bar"><i style="width:${barPct}%"></i></span>`;
      list.appendChild(li);
    });
    if(!rows.length){const empty=document.createElement("li");empty.className="empty";empty.textContent="No data recorded today";list.appendChild(empty)}
  }
  const recapBox=document.getElementById("recap-list");
  if(recapBox){
    recapBox.replaceChildren();
    const activeRows=recapData[recapMode]||[];
    if(!activeRows.length){
      const empty=document.createElement("p");empty.className="recap-empty";empty.textContent="No data recorded today";recapBox.appendChild(empty);
    }else{
      activeRows.forEach(s=>{
        const card=document.createElement("div");
        card.className="recap-item"+(recapMode==="waste"&&s.qty>s.maxQty?" over-threshold":"");
        const uomLabel=s.unit==="ML"?"ml":s.unit==="GR"?"g":s.unit==="KG"?"kg":s.unit.toLowerCase();
        card.innerHTML=`<div class="recap-left"><span class="recap-name">${s.name}</span><div class="recap-meta"><span class="recap-cat">${s.category}</span><span>${s.batches} ${s.batches===1?"batch":"batches"} logged</span></div></div><div class="recap-val">${format(s.qty)} ${uomLabel}</div>`;
        recapBox.appendChild(card);
      });
    }
  }
  const preview=document.getElementById("leader-preview");
  if(preview){
    preview.replaceChildren();
    const rows=recapData[leaderMode]||[];
    const totalShare=rows.reduce((sum,s)=>sum+s.share,0);
    const leader=rows[0]?.share||1;
    rows.slice(0,3).forEach((s,i)=>{
      const pct=Math.round((s.share/totalShare)*100);
      const li=document.createElement("li");
      if(s.qty>s.maxQty)li.classList.add("over-threshold");
      const barPct=Math.max(4,Math.round((s.share/leader)*100));
      li.innerHTML=`<span class="rank-number">#${i+1}</span><span class="rank-name">${s.name}</span><span class="rank-qty">${format(s.qty)} ${s.unit} · ${pct}%</span><span class="rank-bar"><i style="width:${barPct}%"></i></span>`;
      preview.appendChild(li);
    });
    if(!rows.length){const empty=document.createElement("li");empty.className="empty";empty.textContent="No data recorded today";preview.appendChild(empty)}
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
    const r=await fetch(`${N8N_API}/prod-waste-state?outlet=${encodeURIComponent(outlet)}&date=${picked}&session=${encodeURIComponent(session?.token||"")}`,{signal:controller.signal,cache:'no-store'});
    if(!r.ok)throw Error();
    const data=await r.json();
    if(!data?.totals)throw Error();
    tile.dataset.state='live';
    document.querySelector('#status-label').textContent='Live Server';
    document.querySelector('#status-detail').textContent='n8n Oracle connected'+(outboxSize()?` · Pending Sync: ${outboxSize()}`:'');
  }catch{
    tile.dataset.state='offline';
    document.querySelector('#status-label').textContent='Local Mode';
    document.querySelector('#status-detail').textContent='Offline · saved locally'+(outboxSize()?` · Pending Sync: ${outboxSize()}`:'');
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
