const params = new URLSearchParams(location.search);
const rawDate = params.get("date");
const parsedDate = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
  ? new Date(`${rawDate}T12:00:00`) : new Date();
const selectedDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
const dateKey = [selectedDate.getFullYear(), String(selectedDate.getMonth()+1).padStart(2,"0"), String(selectedDate.getDate()).padStart(2,"0")].join("-");
const dateLabel = document.getElementById("selected-date");
dateLabel.dateTime = dateKey;
dateLabel.textContent = selectedDate.toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"});
const backBtn=document.querySelector(".back");
backBtn.href=`${params.get("from")==="dashboard"?"dashboard.html":"dashboard-fullscreen.html"}?date=${dateKey}`;
backBtn.addEventListener("click",e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();document.body.classList.add("leaving");
  setTimeout(()=>{location.href=backBtn.href},matchMedia("(prefers-reduced-motion:reduce)").matches?0:220);
});
window.addEventListener("pageshow",()=>document.body.classList.remove("leaving"));
const skus = [
  [10,"GREEN TEA BASE","GR"],[11,"BLACK TEA BASE","GR"],[12,"OOLONG TEA BASE","GR"],
  [13,"OOLONG TEA LOKAL BASE","GR"],[14,"ALISAN TEA BASE","GR"],[15,"MILK TEA BASE","GR"],
  [16,"MILK TEA BASE LOKAL","GR"],[17,"EARL GREY MILK TEA BASE","GR"],[18,"EARL GREY TEA BASE","GR"],
  [24,"GREEN TEA LOKAL BASE","GR"],[25,"BLACK TEA BASE LOKAL","GR"],
  [26,"EARL GREY MILK TEA LOKAL BASE","GR"],[27,"EARL GREY TEA LOKAL BASE","GR"],
  [19,"WINTER MELON BASE","ML"],[20,"HONEY BASE","ML"],[21,"MILK COFFEE BASE","GR"],
  [22,"BLACK COFFEE BASE","GR"],[28,"MILK COFFEE BERAGAM BASE","GR"],
  [32,"PEARL BASE","KG"],[39,"MINI PEARL BASE","GR"],[30,"AI YU BASE","GR"],
  [29,"HERBAL JELLY BASE","GR"],[31,"PUDDING BASE","GR"],[37,"CHEESE CAKE PUDDING","GR"],
  [33,"MILK FOAM BASE","GR"],[36,"CHEESE FOAM BASE","GR"],[34,"PISTACHIO MILK FOAM BASE","GR"],
  [35,"BANANA FOAM BASE","GR"],[38,"COFFEE MILK FOAM BASE","GR"],[40,"PEACH YOGHURT BASE","ML"],[41,"LYCHYEE BASE","GR"]
];
const mode = document.body.dataset.report;
const storageKey = `gc-report-v1:${localStorage.getItem("gc_outlet") || "TP6"}:${mode}:${dateKey}`;
let ledger;
try { ledger = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { ledger = {}; }
const format = n => new Intl.NumberFormat("id-ID",{maximumFractionDigits:2}).format(n);
const unit = s => mode === "waste" && skus.indexOf(s)<13 ? "ML" : s[2];
document.querySelector(".sheet-heading").remove();
document.querySelector(".sheet").setAttribute("aria-label","Daftar SKU");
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
    const entry = ledger[s[0]];
    const row = document.createElement("li");
    row.className = "result";
    const total = entry?.total || 0;
    const when = entry?.last ? `Last ${mode} · ${new Date(entry.last).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"})}` : `No ${mode} today`;
    row.innerHTML = `<div class="number ${total>=10000?"long":""}"><b>${format(total)}</b><small>${unit(s)}</small></div><div class="sku-info"><h2 class="name">${s[1]}</h2><p class="last">${when}</p></div><button class="add" aria-label="Tambah ${mode} ${s[1]}">+</button>`;
    if (mode === "waste") {
      row.querySelector("button").innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7M14 10v7"/></svg>`;
      row.querySelector("button").setAttribute("aria-label", `Catat waste ${s[1]}`);
    }
    row.querySelector("button").onclick = () => openPad(s);
    const toggle = document.createElement("button");
    toggle.className = "sku-toggle";
    toggle.setAttribute("aria-label",`Detail ${mode} ${s[1]}`);
    toggle.setAttribute("aria-expanded","false");
    toggle.setAttribute("aria-controls",`entries-${s[0]}`);
    const details = document.createElement("div");
    details.className = "entry-details";
    details.id = `entries-${s[0]}`;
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
        time.textContent = new Date(item.timestamp).toLocaleString("id-ID",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",second:"2-digit"});
        const actions = document.createElement("div");
        actions.className = "entry-actions";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.setAttribute("aria-label",`Edit input ${format(item.qty)} ${unit(s)}`);
        edit.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z"/></svg>`;
        edit.onclick = () => openPad(s,index);
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "delete-entry";
        remove.setAttribute("aria-label",`Hapus input ${format(item.qty)} ${unit(s)}`);
        remove.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M9 11l6 6m0-6-6 6"/></svg>`;
        remove.onclick = () => openDelete(s,index);
        actions.append(edit,remove);
        li.append(quantity,time,actions);
        entries.appendChild(li);
      });
      inner.appendChild(entries);
    } else {
      const empty = document.createElement("p");
      empty.textContent = entry?.total ? "Rincian input lama belum tersedia." : `No ${mode} today`;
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
dialog.innerHTML = `<header class="pad-header"><div><p>Tambah ${mode}</p><h2 id="pad-title"></h2></div><button type="button" class="dismiss" aria-label="Tutup">×</button></header><div class="quantity"><output id="amount">0</output><span id="unit"></span></div><p class="preview" aria-live="polite"></p><div class="keypad"></div><p class="pad-error" role="alert"></p><button class="save">Tambahkan</button>`;
dialog.setAttribute("aria-labelledby","pad-title");
document.body.appendChild(dialog);
let activeSku, digits = "", editIndex = null;
function dialogClose(d){
  if(matchMedia("(prefers-reduced-motion:reduce)").matches){d.close();return}
  d.classList.add("closing");
  d.addEventListener("animationend",()=>{d.classList.remove("closing");d.close()},{once:true});
}
dialog.addEventListener("cancel",e=>{e.preventDefault();dialogClose(dialog)});
for (const key of ["1","2","3","4","5","6","7","8","9",",","0","⌫"]) {
  const button = document.createElement("button");
  button.textContent = key;
  button.setAttribute("aria-label",key === "⌫" ? "Hapus satu digit" : key === "," ? "Desimal" : key);
  button.onclick = () => input(key);
  dialog.querySelector(".keypad").appendChild(button);
}
function openPad(s,index = null) {
  activeSku = s; editIndex = index;
  digits = index === null ? "" : String(ledger[s[0]].entries[index].qty);
  dialog.querySelector(".pad-header p").textContent = `${index === null ? "Tambah" : "Edit"} ${mode}`;
  dialog.querySelector(".save").textContent = index === null ? "Tambahkan" : "Simpan perubahan";
  dialog.querySelector("#pad-title").textContent = s[1];
  dialog.querySelector("#unit").textContent = unit(s);
  dialog.querySelector(".pad-error").textContent = "";
  updatePad();
  dialog.showModal();
}
function input(key) {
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
  const oldQty = editIndex === null ? 0 : ledger[activeSku[0]].entries[editIndex].qty;
  const total = (ledger[activeSku[0]]?.total || 0)-oldQty;
  dialog.querySelector("#amount").textContent = (digits || "0").replace(".",",");
  dialog.querySelector(".preview").textContent = `${format(total)} + ${format(value)} = ${format(total+value)} ${unit(activeSku)}`;
  dialog.querySelector(".save").disabled = value<=0 || total+value>999999.99;
}
dialog.querySelector(".save").onclick = () => {
  const value = Number(digits);
  if (!(value>0)) return;
  const previous = ledger[activeSku[0]];
  const oldQty = editIndex === null ? 0 : previous.entries[editIndex].qty;
  const total = Math.round(((previous?.total || 0)-oldQty+value)*100)/100;
  if(total>999999.99)return;
  const timestamp = new Date().toISOString();
  const entries = [...(previous?.entries || [])];
  if (editIndex === null) entries.push({qty:value,timestamp});
  else entries[editIndex] = {...entries[editIndex],qty:value,updatedAt:timestamp};
  const next = {...ledger,[activeSku[0]]:{total,last:entries.at(-1)?.timestamp || null,entries}};
  try { localStorage.setItem(storageKey,JSON.stringify(next)); }
  catch { dialog.querySelector(".pad-error").textContent = "Penyimpanan gagal. Coba lagi."; return; }
  ledger = next;
  dialogClose(dialog);
  render();
  syncSkuToN8n(activeSku, total);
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
deleteDialog.innerHTML = `<div class="delete-symbol" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M9 11l6 6m0-6-6 6"/></svg></div><h2 id="delete-title">Hapus input ini?</h2><p id="delete-description">Hanya input ini yang dihapus. Total akumulasi akan berkurang sesuai qty berikut.</p><div class="delete-summary"><h3></h3><dl></dl></div><p class="delete-note">Input yang dihapus tidak dapat dikembalikan.</p><p class="delete-error" role="alert"></p><div class="delete-buttons"><button class="cancel-delete" autofocus>Batal</button><button class="confirm-delete">Hapus input</button></div>`;
document.body.appendChild(deleteDialog);
deleteDialog.addEventListener("cancel",e=>{e.preventDefault();dialogClose(deleteDialog)});
let pendingDelete = null;
function openDelete(s,index) {
  pendingDelete = {s,index};
  const entry = ledger[s[0]], item = entry.entries[index];
  deleteDialog.querySelector("h3").textContent = s[1];
  const values = [
    ["Tanggal laporan",dateLabel.textContent],
    ["Waktu input",new Date(item.timestamp).toLocaleString("id-ID",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"})],
    ["Qty dihapus",`${format(item.qty)} ${unit(s)}`],
    ["Total setelah hapus",`${format(entry.total)} → ${format(Math.max(0,Math.round((entry.total-item.qty)*100)/100))} ${unit(s)}`]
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
deleteDialog.querySelector(".confirm-delete").onclick=()=>{
  if(!pendingDelete)return;
  const {s,index}=pendingDelete;
  const entry=ledger[s[0]],item=entry.entries[index];
  const remaining=entry.entries.filter((_,i)=>i!==index);
  const next={...ledger,[s[0]]:{...entry,total:Math.max(0,Math.round((entry.total-item.qty)*100)/100),entries:remaining,last:remaining.at(-1)?.timestamp||null}};
  try{localStorage.setItem(storageKey,JSON.stringify(next));}
  catch{deleteDialog.querySelector(".delete-error").textContent="Penyimpanan gagal. Input belum dihapus. Coba lagi.";return;}
  ledger=next;
  dialogClose(deleteDialog);
  pendingDelete=null;
  render();
  syncSkuToN8n(s, next[s[0]].total);
  const toggle=list.children[skus.indexOf(s)].querySelector(".sku-toggle");
  toggle.click();toggle.focus();
};
deleteDialog.addEventListener("click",e=>e.stopPropagation());
render();

// --- n8n Backend Sync (Oracle VM 24/7) ---
const N8N_BASE = location.hostname === "kitchen.gongcha-id.app" ? "https://kitchen.gongcha-id.app/webhook" : "http://130.162.193.104:5678/webhook";
const API_KEY = "9e83298c6ba14f91ad587403";
const outletCode = localStorage.getItem("gc_outlet") || "TP6";
const n8nType = mode === "production" ? "produksi" : "waste";

async function syncSkuToN8n(sku, newTotal) {
  try {
    const res = await fetch(`${N8N_BASE}/prod-waste-submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        key: API_KEY,
        outlet: outletCode,
        date: dateKey,
        type: n8nType,
        operation: "modify",
        items: [{
          row: mode === "waste" ? sku[0] + 33 : sku[0],
          name: sku[1],
          qty: newTotal,
          uom: unit(sku)
        }]
      })
    });
    if (!res.ok) console.warn("n8n sync non-200:", res.status);
  } catch (_) {}
}

(async function hydrateFromN8n() {
  try {
    const res = await fetch(`${N8N_BASE}/prod-waste-state?outlet=${encodeURIComponent(outletCode)}&date=${dateKey}&key=${API_KEY}`);
    if (!res.ok) return;
    const data = await res.json();
    const serverTotals = data?.totals?.[n8nType] || {};
    const serverLogs = (data?.logs || []).filter(l => l.type === n8nType);
    let changed = false;
    skus.forEach(s => {
      const srvTotal = Number(serverTotals[s[1]]);
      if (srvTotal > 0 && (!ledger[s[0]] || ledger[s[0]].total !== srvTotal)) {
        const skuLogs = serverLogs.filter(l => l.sku === s[1]).map(l => ({
          qty: l.qty,
          timestamp: l.timestamp ? l.timestamp.replace(" ", "T") + "+07:00" : new Date().toISOString()
        }));
        ledger[s[0]] = {
          total: srvTotal,
          last: skuLogs[0]?.timestamp || new Date().toISOString(),
          entries: skuLogs.length ? skuLogs : [{ qty: srvTotal, timestamp: new Date().toISOString() }]
        };
        changed = true;
      }
    });
    if (changed) {
      try { localStorage.setItem(storageKey, JSON.stringify(ledger)); } catch {}
      render();
    }
  } catch (_) {}
})();
