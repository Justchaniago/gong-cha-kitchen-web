const params = new URLSearchParams(location.search);
const rawDate = params.get("date");
const parsedDate = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
  ? new Date(`${rawDate}T12:00:00`) : new Date();
const selectedDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
const dateKey = [selectedDate.getFullYear(), String(selectedDate.getMonth()+1).padStart(2,"0"), String(selectedDate.getDate()).padStart(2,"0")].join("-");
const dateLabel = document.getElementById("selected-date");
dateLabel.dateTime = dateKey;
dateLabel.textContent = selectedDate.toLocaleDateString("en-US",{day:"numeric",month:"long",year:"numeric"});
const backBtn=document.querySelector(".back");
backBtn.href=`dashboard.html?date=${dateKey}`;
backBtn.addEventListener("click",e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();document.body.classList.add("leaving");
  setTimeout(()=>{location.href=backBtn.href},matchMedia("(prefers-reduced-motion:reduce)").matches?0:220);
});
window.addEventListener("pageshow",()=>document.body.classList.remove("leaving"));
const skus = skuCatalogue;
const mode = document.body.dataset.report;
const session = gcRequireSession();
const outletCode = session.outlet;
const storageKey = `gc-report-v1:${outletCode}:${mode}:${dateKey}`;
let ledger;
try { ledger = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { ledger = {}; }
const format = n => new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(n);
const unit = s => mode === "waste" ? s.wasteUom : s.uom;
document.querySelector(".sheet-heading").remove();
document.querySelector(".sheet").setAttribute("aria-label","SKU list");
document.querySelector(".sheet").removeAttribute("aria-labelledby");
const list = document.querySelector(".results");
let expandedRow = null;
function collapseRow() {
  if (!expandedRow) return;
  expandedRow.classList.remove("expanded");
  expandedRow.querySelector(".sku-toggle").setAttribute("aria-expanded","false");
  expandedRow.querySelector(".entry-details").inert = true;
  expandedRow = null;
}
document.addEventListener("click",e=>{
  if (expandedRow && !expandedRow.contains(e.target) && !dialog.contains(e.target)) collapseRow();
});
function render() {
  expandedRow = null;
  list.replaceChildren();
  skus.forEach(s => {
    const entry = ledger[s.id];
    const row = document.createElement("li");
    row.className = "result";
    const total = entry?.total || 0;
    const when = entry?.last ? `Last ${mode} · ${new Date(entry.last).toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit"})}` : `No ${mode} today`;
    row.innerHTML = `<div class="number ${total>=10000?"long":""}"><b>${format(total)}</b><small>${unit(s)}</small></div><div class="sku-info"><h2 class="name">${s.name}</h2><p class="last">${when}</p></div><button class="add" aria-label="Add ${mode} ${s.name}">+</button>`;
    if (mode === "waste") {
      row.querySelector("button").innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7M14 10v7"/></svg>`;
      row.querySelector("button").setAttribute("aria-label", `Log waste ${s.name}`);
    }
    row.querySelector("button").onclick = () => openPad(s);
    const toggle = document.createElement("button");
    toggle.className = "sku-toggle";
    toggle.setAttribute("aria-label",`${mode} details ${s.name}`);
    toggle.setAttribute("aria-expanded","false");
    toggle.setAttribute("aria-controls",`entries-${s.id}`);
    const details = document.createElement("div");
    details.className = "entry-details";
    details.id = `entries-${s.id}`;
    details.inert = true;
    const inner = document.createElement("div");
    inner.className = "entry-inner";
    const heading = document.createElement("h3");
    heading.textContent = `Detail ${mode}`;
    inner.appendChild(heading);
    if (entry?.entries?.length) {
      const entries = document.createElement("ul");
      entry.entries.map((item,index)=>({item,index})).reverse().forEach(({item,index})=>{
        const li = document.createElement("li");
        const quantity = document.createElement("strong");
        quantity.textContent = `+${format(item.qty)} ${unit(s)}`;
        const time = document.createElement("time");
        time.dateTime = item.timestamp;
        time.textContent = new Date(item.timestamp).toLocaleString("en-US",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",second:"2-digit"});
        if (item.legacy) {
          time.textContent = "Earlier total";
          li.append(quantity, time);
        } else {
          const actions = document.createElement("div");
          actions.className = "entry-actions";
          const edit = document.createElement("button");
          edit.type = "button";
          edit.setAttribute("aria-label",`Edit entry ${format(item.qty)} ${unit(s)}`);
          edit.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z"/></svg>`;
          edit.onclick = () => openPad(s,index);
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "delete-entry";
          remove.setAttribute("aria-label",`Delete entry ${format(item.qty)} ${unit(s)}`);
          remove.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M9 11l6 6m0-6-6 6"/></svg>`;
          remove.onclick = () => openDelete(s,index);
          actions.append(edit,remove);
          li.append(quantity,time,actions);
        }
        entries.appendChild(li);
      });
      inner.appendChild(entries);
    } else {
      const empty = document.createElement("p");
      empty.textContent = entry?.total ? "Entry details are not available for older records." : `No ${mode} today`;
      inner.appendChild(empty);
    }
    details.appendChild(inner);
    const toggleRow = () => {
      const wasOpen = expandedRow === row;
      collapseRow();
      if (!wasOpen) {
        expandedRow = row;
        row.classList.add("expanded");
        toggle.setAttribute("aria-expanded","true");
        details.inert = false;
      }
    };
    row.addEventListener("click",e=>{
      if (!e.target.closest(".add, .entry-actions")) toggleRow();
    });
    row.append(toggle,details);
    list.appendChild(row);
  });
}
const dialog = document.createElement("dialog");
dialog.className = "quantity-dialog";
dialog.innerHTML = `<header class="pad-header"><div><p>Add ${mode}</p><h2 id="pad-title"></h2></div><button type="button" class="dismiss" aria-label="Close">×</button></header><div class="quantity"><output id="amount">0</output><span id="unit"></span></div><p class="preview" aria-live="polite"></p><div class="keypad"></div><p class="pad-error" role="alert"></p><button class="save">Add</button>`;
dialog.setAttribute("aria-labelledby","pad-title");
document.body.appendChild(dialog);
let activeSku, digits = "", editIndex = null, pendingOversize = false;
function dialogClose(d){
  if(savingEntry)return;
  const done=()=>{d.classList.remove("closing");d.close();if(d===dialog||d===deleteDialog)restoreSearch()};
  if(matchMedia("(prefers-reduced-motion:reduce)").matches){d.close();if(d===dialog||d===deleteDialog)restoreSearch();return}
  d.classList.add("closing");
  d.addEventListener("animationend",done,{once:true});
}
dialog.addEventListener("cancel",e=>{e.preventDefault();dialogClose(dialog)});
for (const key of ["1","2","3","4","5","6","7","8","9",",","0","⌫"]) {
  const button = document.createElement("button");
  button.textContent = key;
  button.setAttribute("aria-label",key === "⌫" ? "Delete one digit" : key === "," ? "Decimal" : key);
  button.onclick = () => input(key);
  dialog.querySelector(".keypad").appendChild(button);
}
function openPad(s,index = null) {
  hideSearch();
  activeSku = s; editIndex = index;
  pendingOversize = false;
  digits = index === null ? "" : String(ledger[s.id].entries[index].qty);
  dialog.querySelector(".pad-header p").textContent = `${index === null ? "Add" : "Edit"} ${mode}`;
  dialog.querySelector(".save").textContent = index === null ? "Add" : "Save changes";
  dialog.querySelector("#pad-title").textContent = s.name;
  dialog.querySelector("#unit").textContent = unit(s);
  dialog.querySelector(".pad-error").textContent = "";
  updatePad();
  dialog.showModal();
}
function input(key) {
  if(savingEntry)return;
  pendingOversize = false;
  if (key === "⌫") digits = digits.slice(0,-1);
  else if (key === ",") { if (!digits.includes(".")) digits = (digits || "0")+"."; }
  else if (/^\d$/.test(key)) {
    if (digits.includes(".") && digits.split(".")[1].length>=2) return;
    if (!digits.includes(".") && digits.length>=6) return;
    digits = digits === "0" ? key : digits+key;
  }
  updatePad();
}
dialog.querySelector(".dismiss").onclick=()=>dialogClose(dialog);
function updatePad() {
  const value = Number(digits) || 0;
  const oldQty = editIndex === null ? 0 : ledger[activeSku.id].entries[editIndex].qty;
  const total = (ledger[activeSku.id]?.total || 0)-oldQty;
  dialog.querySelector("#amount").textContent = (digits || "0").replace(".",",");
  dialog.querySelector(".preview").textContent = `${format(total)} + ${format(value)} = ${format(total+value)} ${unit(activeSku)}`;
  dialog.querySelector(".save").disabled = value<=0 || total+value>999999.99;
}
let savingEntry=false;
dialog.querySelector(".save").onclick = async () => {
  if(savingEntry)return;
  const value = Number(digits);
  if (!(value>0)) return;
  if (value > activeSku.maxQty && !pendingOversize) {
    pendingOversize = true;
    dialog.querySelector(".save").textContent = "Confirm: add anyway";
    dialog.querySelector(".pad-error").textContent = `Exceeds normal batch limit of ${format(activeSku.maxQty)} ${unit(activeSku)} — tap again to confirm`;
    return;
  }
  pendingOversize = false;
  const previous = ledger[activeSku.id];
  const oldQty = editIndex === null ? 0 : previous.entries[editIndex].qty;
  const total = Math.round(((previous?.total || 0)-oldQty+value)*100)/100;
  if(total>999999.99)return;
  const timestamp = new Date().toISOString();
  const entries = [...(previous?.entries || [])];
  const entryId=editIndex===null ? (crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`) : entries[editIndex].id;
  const expectedRevision=editIndex===null ? 0 : entries[editIndex].revision;
  if (editIndex === null) entries.push({id:entryId,revision:1,qty:value,timestamp});
  else entries[editIndex] = {...entries[editIndex],revision:expectedRevision+1,qty:value,updatedAt:timestamp};
  const next = {...ledger,[activeSku.id]:{total,last:entries.at(-1)?.timestamp || null,entries}};
  savingEntry=true;
  try { await queueSkuChange(activeSku,value,editIndex===null?"create":"edit",entryId,expectedRevision); }
  catch { dialog.querySelector(".pad-error").textContent="Could not save pending entry. Refresh old history or free device storage, then try again.";return }
  finally{savingEntry=false}
  try { localStorage.setItem(storageKey,JSON.stringify(next)); }
  catch { /* The durable outbox still owns this entry. */ }
  ledger = next;
  dialogClose(dialog);
  render();
  outboxFlush();
  if (editIndex !== null) list.children[skus.indexOf(activeSku)].querySelector(".sku-toggle").click();
  list.children[skus.indexOf(activeSku)].querySelector("button").focus();
};
dialog.addEventListener("keydown",e=>{
  if (/^\d$/.test(e.key) || [".",",","Backspace"].includes(e.key)) {
    e.preventDefault(); input(e.key==="Backspace"?"⌫":e.key==="."?",":e.key);
  }
});
const deleteDialog = document.createElement("dialog");
deleteDialog.className = "delete-dialog";
deleteDialog.setAttribute("aria-labelledby","delete-title");
deleteDialog.setAttribute("aria-describedby","delete-description");
deleteDialog.innerHTML = `<div class="delete-symbol" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M9 11l6 6m0-6-6 6"/></svg></div><h2 id="delete-title">Delete this entry?</h2><p id="delete-description">Only this entry will be removed. The accumulated total decreases by the quantity below.</p><div class="delete-summary"><h3></h3><dl></dl></div><p class="delete-note">Deleted entries cannot be restored.</p><p class="delete-error" role="alert"></p><div class="delete-buttons"><button class="cancel-delete" autofocus>Cancel</button><button class="confirm-delete">Delete entry</button></div>`;
document.body.appendChild(deleteDialog);
deleteDialog.addEventListener("cancel",e=>{e.preventDefault();dialogClose(deleteDialog)});
let pendingDelete = null;
function openDelete(s,index) {
  hideSearch();
  pendingDelete = {s,index};
  const entry = ledger[s.id], item = entry.entries[index];
  deleteDialog.querySelector("h3").textContent = s.name;
  const values = [
    ["Report date",dateLabel.textContent],
    ["Entry time",new Date(item.timestamp).toLocaleString("en-US",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"})],
    ["Qty removed",`${format(item.qty)} ${unit(s)}`],
    ["Total after delete",`${format(entry.total)} → ${format(Math.max(0,Math.round((entry.total-item.qty)*100)/100))} ${unit(s)}`]
  ];
  const dl = deleteDialog.querySelector("dl");
  dl.replaceChildren();
  values.forEach(([label,value])=>{
    const dt=document.createElement("dt"),dd=document.createElement("dd");
    dt.textContent=label;dd.textContent=value;dl.append(dt,dd);
  });
  deleteDialog.querySelector(".delete-error").textContent="";
  deleteDialog.showModal();
}
deleteDialog.querySelector(".cancel-delete").onclick=()=>dialogClose(deleteDialog);
deleteDialog.querySelector(".confirm-delete").onclick=async()=>{
  if(!pendingDelete||savingEntry)return;
  const {s,index}=pendingDelete;
  const entry=ledger[s.id],item=entry.entries[index];
  const remaining=entry.entries.filter((_,i)=>i!==index);
  const next={...ledger,[s.id]:{...entry,total:Math.max(0,Math.round((entry.total-item.qty)*100)/100),entries:remaining,last:remaining.at(-1)?.timestamp||null}};
  savingEntry=true;
  try{await queueSkuChange(s,0,"delete",item.id,item.revision);}
  catch{deleteDialog.querySelector(".delete-error").textContent="Could not save pending deletion. Free device storage and try again.";return}
  finally{savingEntry=false}
  try{localStorage.setItem(storageKey,JSON.stringify(next));}
  catch{/* Durable outbox retains the deletion. */}
  ledger=next;
  dialogClose(deleteDialog);
  pendingDelete=null;
  render();
  outboxFlush();
  const toggle=list.children[skus.indexOf(s)].querySelector(".sku-toggle");
  toggle.click();toggle.focus();
};
deleteDialog.addEventListener("click",e=>e.stopPropagation());

// --- Floating quick search ---
const searchBar = document.createElement("div");
searchBar.className = "sku-search";
searchBar.innerHTML = `<svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg><input type="search" inputmode="search" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Quick search SKU... (e.g. Oolong)" aria-label="Quick search SKU"><button type="button" class="search-clear" aria-label="Clear search" hidden>×</button>`;
document.body.appendChild(searchBar);
const searchInput = searchBar.querySelector("input");
const searchClear = searchBar.querySelector(".search-clear");
const searchEmpty = document.createElement("li");
searchEmpty.className = "search-empty";
searchEmpty.hidden = true;
searchEmpty.textContent = "No matching SKU found";
list.parentElement.appendChild(searchEmpty);
function applySearch(){
  const q = searchInput.value.trim().toLowerCase();
  let visible = 0;
  const rows = list.querySelectorAll(".result");
  rows.forEach((row,i)=>{
    const show = !q || skus[i].name.toLowerCase().includes(q) || String(skus[i].id).includes(q);
    row.hidden = !show;
    if (show) visible++;
  });
  searchEmpty.hidden = visible !== 0;
  searchClear.hidden = !q;
}
function hideSearch(){
  searchInput.blur();
  searchBar.classList.add("hidden");
}
function restoreSearch(){
  searchInput.value = "";
  applySearch();
  searchBar.classList.remove("hidden");
}
searchInput.addEventListener("input", applySearch);
searchInput.addEventListener("keydown", e => { if(e.key === "Escape"){ e.preventDefault(); searchInput.value=""; applySearch(); searchInput.blur(); } });
searchClear.onclick = () => { searchInput.value=""; applySearch(); searchInput.focus(); };
function pinSearch(){
  const vv = window.visualViewport;
  if (!vv) return;
  const keyboardInset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  searchBar.style.bottom = `calc(${Math.max(16, keyboardInset + 12)}px + env(safe-area-inset-bottom,0px))`;
}
if (window.visualViewport) {
  visualViewport.addEventListener("resize", pinSearch);
  visualViewport.addEventListener("scroll", pinSearch);
}
pinSearch();

render();
applySearch();

// --- n8n Backend Sync (via assets/n8n-client.js, same-origin /webhook proxy) ---
const n8nType = mode === "production" ? "produksi" : "waste";

function queueSkuChange(sku,quantity,entryAction,entryId,expectedRevision) {
    if (!entryId) throw new Error("Refresh old history before editing");
    return n8nEnqueue({
      outlet: outletCode,
      session: gcSession()?.token,
      date: dateKey,
      type: n8nType,
      operation: entryAction==="create"?"add":"modify",
      entryAction,
      entryId,
      expectedRevision,
      items: [{
        row: mode === "waste" ? sku.id + WASTE_ROW_OFFSET : sku.id,
        name: sku.name,
        qty: quantity,
        uom: unit(sku)
      }]
    });
}

let hydrating=false;
async function hydrateFromN8n() {
  if(hydrating||document.hidden||dialog.open||deleteDialog.open)return;
  hydrating=true;
  const generation=syncGeneration;
  try {
    const data = await n8nGetState(outletCode, dateKey);
    if(dialog.open||deleteDialog.open||generation!==syncGeneration)return;
    let changed = false;
    skus.forEach(s => {
      if(skuPending(outletCode,dateKey,n8nType,s.name))return;
      const entry=serverLedgerEntry(data,n8nType,s);
      if(JSON.stringify(ledger[s.id] || {total:0,entries:[],last:null})!==JSON.stringify(entry)){
        ledger[s.id] = entry;
        changed = true;
      }
    });
    if (changed) {
      try { localStorage.setItem(storageKey, JSON.stringify(ledger)); } catch {}
      render();
      applySearch();
    }
  } catch (err) {
    if (err?.auth && !outboxSize()) {
      gcClearSession(true);
      location.replace("login-studio.html");
    }
  } finally { hydrating=false; }
}
hydrateFromN8n();
setInterval(() => { if (!document.hidden) hydrateFromN8n(); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) hydrateFromN8n(); });
window.addEventListener("online",hydrateFromN8n);
window.addEventListener("gc-outbox",()=>{if(!outboxSize())hydrateFromN8n()});
const syncNote=document.createElement("button");
syncNote.type="button";
syncNote.className="sync-note";
document.querySelector(".sheet").prepend(syncNote);
function updateSyncNote(){
  syncNote.hidden=!outboxSize();
  syncNote.textContent=`${outboxStatus()} · Review`;
}
syncNote.onclick=async()=>{
  try{await reviewPendingSync();await hydrateFromN8n()}
  catch{alert("Cannot reach the server. Pending entries are still saved on this device.")}
};
window.addEventListener("gc-outbox",updateSyncNote);
updateSyncNote();
outboxFlush();
