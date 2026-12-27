const session = gcRequireSession();
const outlet = session.outlet;
const outletName = session.outletName || localStorage.getItem("gc_outlet_name") || outlet;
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
  gcLogout();
  logoutClose();
  document.body.classList.add("leaving");setTimeout(()=>location.replace("login-studio.html"),matchMedia("(prefers-reduced-motion:reduce)").matches?0:220);
};
const rankingDialog = document.querySelector(".ranking-dialog");
document.querySelectorAll("[data-ranking]").forEach(btn => btn.onclick = () => {
  document.getElementById("ranking-title").textContent = "Top 3 SKU";
  for (const ol of rankingDialog.querySelectorAll("ol")) ol.hidden = false;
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

const sheetDialog = document.querySelector(".sheet-dialog");
const sheetTrigger = document.getElementById("open-sheet-viewfinder");
if (sheetDialog && sheetTrigger) {
  const frame = sheetDialog.querySelector(".sheet-frame");
  const loading = sheetDialog.querySelector(".sheet-loading");
  const loadingText = document.getElementById("sheet-loading-text");
  const errBox = sheetDialog.querySelector(".sheet-error");
  const errText = document.getElementById("sheet-error-text");
  const sub = document.getElementById("sheet-dialog-sub");
  const openLink = sheetDialog.querySelector(".sheet-open-link");
  const fallbackLink = sheetDialog.querySelector(".sheet-fallback-link");
  let currentSheet = null;
  let viewMode = "day";
  let loadSeq = 0;

  function formatSheetDate(dateStr) {
    const dt = new Date(`${dateStr}T12:00:00`);
    if (Number.isNaN(dt.getTime())) return dateStr;
    return dt.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" });
  }

  function applySheetFrame(bustCache = false) {
    if (!currentSheet) return;
    errBox.hidden = true;
    loading.hidden = false;
    loadingText.textContent = viewMode === "book"
      ? `Loading ${formatSheetDate(currentSheet.date)} workbook…`
      : `Loading ${formatSheetDate(currentSheet.date)} sheet…`;
    let src = viewMode === "book" ? currentSheet.bookEmbedUrl : currentSheet.dayEmbedUrl;
    if (bustCache) {
      const hashIdx = src.indexOf("#");
      const hash = hashIdx >= 0 ? src.slice(hashIdx) : "";
      const base = hashIdx >= 0 ? src.slice(0, hashIdx) : src;
      src = `${base}${base.includes("?") ? "&" : "?"}_t=${Date.now()}${hash}`;
    }
    frame.src = src;
  }

  frame.addEventListener("load", () => {
    if (frame.src && frame.src !== "about:blank") loading.hidden = true;
  });

  async function loadSheetViewfinder(forceRefresh = false) {
    const seq = ++loadSeq;
    errBox.hidden = true;
    loading.hidden = false;
    const prettyDate = formatSheetDate(picked);
    const storeTitle = outletName.replace(/^Gong\s+Cha\s*/i, "").trim() || outlet;
    loadingText.textContent = outboxSize() ? "Syncing latest entries…" : `Loading ${prettyDate} sheet…`;
    sub.textContent = `${storeTitle} · ${prettyDate}`;
    try {
      if (outboxSize()) await outboxFlush(true).catch(() => {});
      const info = await n8nGetSheet(outlet, picked, forceRefresh);
      if (seq !== loadSeq || !sheetDialog.open) return;
      currentSheet = info;
      const cleanName = (info.outletName || storeTitle).replace(/^Gong\s+Cha\s*/i, "").trim();
      sub.textContent = `${cleanName} · ${prettyDate}`;
      openLink.href = info.openUrl;
      fallbackLink.href = info.openUrl;
      fallbackLink.hidden = false;
      applySheetFrame(forceRefresh);
    } catch (err) {
      if (seq !== loadSeq) return;
      if (err?.auth) {
        gcClearSession(true);
        location.replace("login-studio.html");
        return;
      }
      loading.hidden = true;
      errText.textContent = err?.message || "Couldn’t load the spreadsheet preview.";
      errBox.hidden = false;
    }
  }

  function sheetClose() {
    const finish = () => {
      sheetDialog.classList.remove("closing");
      sheetDialog.close();
      frame.src = "about:blank";
    };
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) { finish(); return; }
    sheetDialog.classList.add("closing");
    sheetDialog.addEventListener("animationend", finish, { once: true });
  }

  sheetTrigger.onclick = () => {
    sheetDialog.showModal();
    loadSheetViewfinder(false);
  };
  sheetDialog.addEventListener("cancel", e => { e.preventDefault(); sheetClose(); });
  sheetDialog.querySelector(".sheet-close").onclick = sheetClose;
  sheetDialog.querySelector(".sheet-reload").onclick = () => loadSheetViewfinder(true);
  sheetDialog.querySelector(".sheet-retry").onclick = () => loadSheetViewfinder(true);
  sheetDialog.querySelectorAll("[data-sheet-mode]").forEach(btn => btn.onclick = () => {
    viewMode = btn.dataset.sheetMode;
    sheetDialog.querySelectorAll("[data-sheet-mode]").forEach(b => b.setAttribute("aria-selected", String(b === btn)));
    applySheetFrame(false);
  });
}
function mergeServerState(data, requestDate=picked){
  let merged=false;
  for(const mode of ["production","waste"]){
    const type=mode==="production"?"produksi":"waste";
    const key=`gc-report-v1:${outlet}:${mode}:${requestDate}`;
    let ledger={};try{ledger=JSON.parse(localStorage.getItem(key))||{}}catch{}
    let changed=false;
    skus.forEach(s=>{
      if(skuPending(outlet,requestDate,type,s.name))return;
      const entry=serverLedgerEntry(data,type,s);
      if(JSON.stringify(ledger[s.id] || {total:0,entries:[],last:null})!==JSON.stringify(entry)){
        ledger[s.id]=entry;
        changed=true;
      }
    });
    if(changed){try{localStorage.setItem(key,JSON.stringify(ledger))}catch{}merged=true}
  }
  return merged;
}
async function refreshFromServer(){
  const btn=document.querySelector(".refresh");btn.disabled=true;
  btn.classList.remove("spinning");void btn.offsetWidth;btn.classList.add("spinning");
  try{
    await outboxFlush(true);
    await checkServerStatus();
  }catch{}
  btn.disabled=false;refresh();
}
document.querySelector(".refresh").onclick=refreshFromServer;
function updatePendingCloudButton(){
  const btn=document.querySelector(".pending-cloud");
  const tile=document.querySelector("#server-status");
  if(!btn)return;
  const count=typeof outboxSize==="function"?outboxSize():0;
  btn.hidden=count<=0;
  if(tile)tile.dataset.hasPending=String(count>0);
  if(count>0)btn.querySelector("span").textContent=`Pending Cloud (${count})`;
}
async function pushAllPendingCloud(){
  const btn=document.querySelector(".pending-cloud");
  if(!btn)return;
  btn.disabled=true;
  btn.querySelector("span").textContent="Syncing...";
  try{
    const sess=gcSession();
    if(!gcSessionValid(sess)){alert("Please sign in again to push pending entries.");return;}
    await outboxTransaction(()=>{
      const q=outboxLoad();
      q.forEach(item=>{if(item.body.outlet===sess.outlet && !item.blocked)item.retryAt=0;});
      outboxSave(q);
    });
    await outboxFlush(true);
    await checkServerStatus();
    const left=outboxLoad().filter(i=>i.body.outlet===sess.outlet);
    if(left.some(i=>i.lastError==="auth")){
      gcClearSession(true);
      alert("Session expired on server. Please sign in again to push pending entries.");
      location.replace("login-studio.html");
      return;
    }
    if(!left.length) alert("All pending entries synced to cloud!");
    else {
      const reasons=[...new Set(left.map(i=>i.lastError||"pending").filter(Boolean))].slice(0,2).join(" / ");
      alert(`${left.length} pending left (${reasons}).`);
    }
  }catch(e){
    alert(`Sync error: ${e.message||e}`);
  }finally{
    btn.disabled=false;
    updatePendingCloudButton();
    refresh();
  }
}
const pendingCloudBtn=document.querySelector(".pending-cloud");
if(pendingCloudBtn){
  pendingCloudBtn.onclick=e=>{e.stopPropagation();pushAllPendingCloud();};
  pendingCloudBtn.onkeydown=e=>{if(e.key==="Enter"||e.key===" ")e.stopPropagation();};
  window.addEventListener("gc-outbox",updatePendingCloudButton);
  window.addEventListener("storage",e=>{if(e.key==="gc-outbox-v1")updatePendingCloudButton();});
  updatePendingCloudButton();
}
const now = new Date();
const iso = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const today = iso(now);
let picked = new URLSearchParams(location.search).get("date") || today;
if (!/^\d{4}-\d{2}-\d{2}$/.test(picked) || Number.isNaN(new Date(picked+"T12:00:00").getTime())) picked=today;
const hour=now.getHours();
const greeting = document.querySelector(".greeting");
const salutation = document.createElement("span");
salutation.className = "salutation";
salutation.textContent = hour<12?"Good morning":hour<18?"Good afternoon":"Good evening";
const outletLabel = document.createElement("span");
outletLabel.className = "outlet-name";
outletLabel.textContent = outletName.replace(/^Gong\s+Cha\s*/i,"").trim();
greeting.replaceChildren(salutation,outletLabel);
const dates=document.querySelector(".dates");
const skus = skuCatalogue;
const colors=["#749b84","#b1c79e","#d5b76f","#a698bb","#87b6c6","#d69387","#8aa071","#ca856f","#78a88f","#b9a24f"];
const format=n=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(n);
const weight=(qty,convert)=>qty*convert;
let recapMode = "production";
refresh();
document.querySelectorAll(".seg-switch [data-tab]").forEach(btn => btn.onclick = () => {
  recapMode = btn.dataset.tab;
  document.querySelectorAll(".seg-switch [data-tab]").forEach(b => b.setAttribute("aria-selected", String(b === btn)));
  refresh();
});

function skuCategory(s, unit) {
  if (unit === "ML") return "Tea";
  if (unit === "PCS") return "Packaging";
  return /TEA|COFFEE|MELON|HONEY|LYCHEE/i.test(s.name) ? "Tea" : "Topping";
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
        batches:entry?.entries?.filter(e=>!e.legacy).length || 0,
        legacy:entry?.entries?.some(e=>e.legacy) || false,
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
    if(!rows.length){const empty=document.createElement("li");empty.className="empty";empty.textContent="No data recorded";list.appendChild(empty)}
  }
  const recapBox=document.getElementById("recap-list");
  if(recapBox){
    recapBox.replaceChildren();
    const activeRows=recapData[recapMode]||[];
    if(!activeRows.length){
      const empty=document.createElement("p");empty.className="recap-empty";empty.textContent="No data recorded";recapBox.appendChild(empty);
    }else{
      activeRows.forEach(s=>{
        const card=document.createElement("div");
        card.className="recap-item"+(recapMode==="waste"&&s.qty>s.maxQty?" over-threshold":"");
        const uomLabel=s.unit==="ML"?"ml":s.unit==="GR"?"g":s.unit==="KG"?"kg":s.unit.toLowerCase();
        const batchLabel=s.batches?`${s.batches} ${s.batches===1?'batch':'batches'} logged${s.legacy?' + earlier total':''}`:'Earlier total';
        card.innerHTML=`<div class="recap-left"><span class="recap-name">${s.name}</span><div class="recap-meta"><span class="recap-cat">${s.category}</span><span>${batchLabel}</span></div></div><div class="recap-val">${format(s.qty)} ${uomLabel}</div>`;
        recapBox.appendChild(card);
      });
    }
  }
  document.querySelectorAll("[data-page]").forEach(a=>a.href=`${a.dataset.page}.html?date=${picked}&from=dashboard`);
}
let checking=false;
async function checkServerStatus(){
  if(checking||document.hidden)return;
  checking=true;
  const requestDate=picked;
  const generation=syncGeneration;
  const tile=document.querySelector('#server-status');
  try{
    const data=await n8nGetState(outlet,requestDate);
    if(requestDate!==picked||generation!==syncGeneration)return;
    if(!data?.totals)throw Error();
    if(mergeServerState(data))refresh();
    tile.dataset.state='live';
    document.querySelector('#status-label').textContent='Live Server';
    document.querySelector('#status-detail').textContent=outboxSize()?`Live Server · Tap to review`:'Connected';
  }catch(err){
    if(err?.auth){
      if(!outboxSize()){
        gcClearSession(true);
        location.replace("login-studio.html");
        return;
      }
      tile.dataset.state='offline';
      document.querySelector('#status-label').textContent='Sign In Required';
      document.querySelector('#status-detail').textContent=`Session expired · Tap to sign in (${outboxSize()} pending)`;
    }else{
      tile.dataset.state='offline';
      document.querySelector('#status-label').textContent='Local Mode';
      document.querySelector('#status-detail').textContent='Offline · saved locally'+(outboxSize()?` · ${outboxStatus()}`:'');
    }
  }finally{
    checking=false;
    if(requestDate!==picked)checkServerStatus();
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
  button.innerHTML=`<span class="date-month">${d.toLocaleDateString("en-US",{month:"short"}).toUpperCase()}</span><b class="date-day">${d.getDate()}</b><span class="date-weekday">${d.toLocaleDateString("en-US",{weekday:"short"})}</span>`;
  if(value===today)button.setAttribute("aria-current","date");
  button.setAttribute("aria-label",d.toLocaleDateString("en-US",{dateStyle:"full"}));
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
setInterval(checkServerStatus,15000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkServerStatus()});
const syncTile=document.querySelector("#server-status");
syncTile.setAttribute("role","button");
syncTile.setAttribute("tabindex","0");
syncTile.setAttribute("aria-label","Review pending synchronization");
syncTile.addEventListener("click",async()=>{
  try{await reviewPendingSync();await checkServerStatus()}
  catch{alert("Cannot reach the server. Pending entries are still saved on this device.")}
});
syncTile.addEventListener("keydown",event=>{
  if(event.key==="Enter"||event.key===" "){event.preventDefault();syncTile.click()}
});
window.addEventListener("gc-outbox",()=>{
  updatePendingCloudButton();
  const isLive=document.querySelector("#server-status")?.dataset.state==="live";
  document.querySelector("#status-detail").textContent=outboxSize()?(isLive?"Live Server · Tap to review":`Offline · ${outboxStatus()}`):(isLive?"Connected":"Offline · saved locally");
  if(!outboxSize())checkServerStatus();
});
window.addEventListener("online",checkServerStatus);
outboxFlush();
