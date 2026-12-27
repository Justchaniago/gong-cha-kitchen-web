const params = new URLSearchParams(location.search);
const rawDate = params.get("date");
const parsedDate = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
  ? new Date(`${rawDate}T12:00:00`) : new Date();
const selectedDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
const dateKey = [selectedDate.getFullYear(), String(selectedDate.getMonth()+1).padStart(2,"0"), String(selectedDate.getDate()).padStart(2,"0")].join("-");
const dateLabel = document.getElementById("selected-date");
dateLabel.dateTime = dateKey;
dateLabel.textContent = selectedDate.toLocaleDateString("en-US",{day:"numeric",month:"short",year:"numeric"});

const session = gcRequireSession();
const outletCode = session.outlet;
const outletPill = document.getElementById("outlet-pill");
if (outletPill) outletPill.textContent = outletCode;

const backBtn = document.querySelector(".back");
backBtn.href = `dashboard.html?date=${dateKey}`;
function navigateSmooth(el) {
  el.addEventListener("click", e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || el.getAttribute("aria-current") === "page") return;
    e.preventDefault();
    document.body.classList.add("leaving");
    setTimeout(() => { location.href = el.href; }, matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 200);
  });
}
navigateSmooth(backBtn);
document.querySelectorAll("[data-mode-link]").forEach(a => {
  a.href = `${a.dataset.modeLink}.html?date=${dateKey}`;
  navigateSmooth(a);
});
window.addEventListener("pageshow", () => document.body.classList.remove("leaving"));

const skus = skuCatalogue;
const mode = document.body.dataset.report;
const n8nType = mode === "production" ? "produksi" : "waste";
const storageKey = `gc-report-v1:${outletCode}:${mode}:${dateKey}`;
let ledger;
try { ledger = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { ledger = {}; }
const format = n => new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(n);
const unit = s => mode === "waste" ? s.wasteUom : s.uom;

function skuStation(s) {
  if (/FOAM/i.test(s.name)) return "foam";
  if (/COFFEE/i.test(s.name)) return "coffee";
  if (/TEA|MELON|HONEY/i.test(s.name)) return "tea";
  return "topping";
}

const sheetEl = document.querySelector(".sheet");
const oldHeading = document.querySelector(".sheet-heading");
if (oldHeading) oldHeading.remove();
sheetEl.setAttribute("aria-label","SKU list");
sheetEl.removeAttribute("aria-labelledby");

const list = document.querySelector(".results");

// --- Category & Status Filter Strip ---
const filterDefs = [
  { key: "all", label: "All" },
  { key: "logged", label: "Logged" },
  { key: "tea", label: "Tea" },
  { key: "coffee", label: "Coffee" },
  { key: "topping", label: "Topping" },
  { key: "foam", label: "Foam" }
];
let activeFilter = "all";
const filterBar = document.createElement("div");
filterBar.className = "sku-filters";
filterBar.setAttribute("role", "toolbar");
filterBar.setAttribute("aria-label", "Filter SKUs");
filterDefs.forEach(def => {
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "filter-chip";
  chip.dataset.filter = def.key;
  chip.setAttribute("aria-pressed", String(def.key === activeFilter));
  chip.innerHTML = `<span>${def.label}</span><span class="chip-count"></span>`;
  chip.onclick = () => {
    activeFilter = def.key;
    filterBar.querySelectorAll(".filter-chip").forEach(b => b.setAttribute("aria-pressed", String(b === chip)));
    applySearch();
  };
  filterBar.appendChild(chip);
});
sheetEl.insertBefore(filterBar, list);

function updateFilterCounts() {
  const counts = { all: skus.length, logged: 0, tea: 0, coffee: 0, topping: 0, foam: 0 };
  skus.forEach(s => {
    const station = skuStation(s);
    counts[station]++;
    if ((ledger[s.id]?.total || 0) > 0) counts.logged++;
  });
  filterBar.querySelectorAll(".filter-chip").forEach(chip => {
    const key = chip.dataset.filter;
    const badge = chip.querySelector(".chip-count");
    if (badge) badge.textContent = (key === "all" || key === "logged") ? String(counts[key]) : "";
  });
}

// --- Non-blocking confirmation toast ---
const toastEl = document.createElement("div");
toastEl.className = "report-toast";
toastEl.setAttribute("role", "status");
toastEl.setAttribute("aria-live", "polite");
document.body.appendChild(toastEl);
let toastTimer = null;
function showToast(text) {
  clearTimeout(toastTimer);
  toastEl.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg><span></span>`;
  toastEl.querySelector("span").textContent = text;
  toastEl.classList.add("visible");
  toastTimer = setTimeout(() => toastEl.classList.remove("visible"), 2200);
}

let expandedRow = null;
function collapseRow() {
  if (!expandedRow) return;
  expandedRow.classList.remove("expanded");
  expandedRow.querySelector(".sku-toggle").setAttribute("aria-expanded","false");
  expandedRow.querySelector(".entry-details").inert = true;
  expandedRow = null;
}

function render() {
  expandedRow = null;
  list.replaceChildren();
  updateFilterCounts();
  skus.forEach(s => {
    const entry = ledger[s.id];
    const total = Number(entry?.total) || 0;
    const hasData = total > 0;
    const batchCount = entry?.entries?.filter(e => !e.legacy).length || 0;
    const hasLegacy = entry?.entries?.some(e => e.legacy) || false;
    const pendingNow = typeof skuPending === "function" && skuPending(outletCode, dateKey, n8nType, s.name);

    let when;
    if (hasData) {
      const timePart = entry?.last
        ? new Date(entry.last).toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit"})
        : "";
      const batchPart = batchCount
        ? `${batchCount} ${batchCount === 1 ? "batch" : "batches"}${hasLegacy ? " + earlier" : ""}`
        : "Earlier total";
      when = timePart ? `${batchPart} · ${timePart}` : batchPart;
    } else {
      when = mode === "waste" ? "No waste logged" : "No production yet";
    }

    const row = document.createElement("li");
    row.className = "result" + (hasData ? " has-data" : "");
    row.innerHTML = `<div class="number ${total>=10000?"long":""}"><b>${format(total)}</b><small>${unit(s)}</small></div><div class="sku-info"><h2 class="name">${s.name}</h2><div class="last-row"><p class="last">${when}</p>${pendingNow ? '<span class="sku-sync-pill">Syncing…</span>' : ""}</div></div><button type="button" class="add" aria-label="${mode === "waste" ? "Log waste" : "Add production"} ${s.name}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>`;
    row.querySelector(".add").onclick = () => openPad(s);

    const toggle = document.createElement("button");
    toggle.type = "button";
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
    heading.textContent = `${mode} batches`;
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
      empty.textContent = entry?.total ? "Entry details are not available for older records." : `No ${mode} logged for this date.`;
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
    row.addEventListener("click", e => {
      if (!e.target.closest(".add, .entry-actions")) toggleRow();
    });
    row.append(toggle, details);
    list.appendChild(row);
  });
}

// --- Quantity Keypad Dialog ---
const dialog = document.createElement("dialog");
dialog.className = "quantity-dialog";
dialog.innerHTML = `<header class="pad-header"><div><p>Add ${mode}</p><h2 id="pad-title"></h2></div><button type="button" class="dismiss" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></header><div class="quantity"><output id="amount">0</output><span id="unit"></span></div><p class="preview" aria-live="polite"></p><div class="keypad"></div><p class="pad-error" role="alert"></p><button type="button" class="save">Add</button>`;
dialog.setAttribute("aria-labelledby","pad-title");
dialog.tabIndex = -1;
document.body.appendChild(dialog);
document.addEventListener("click", e => {
  if (expandedRow && !expandedRow.contains(e.target) && !dialog.contains(e.target)) collapseRow();
});

let activeSku, digits = "", editIndex = null, pendingOversize = false, savingEntry = false;
function dialogClose(d) {
  if (savingEntry) return;
  const done = () => { d.classList.remove("closing"); d.close(); if (d === dialog || d === deleteDialog) restoreSearch(); };
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) { d.close(); if (d === dialog || d === deleteDialog) restoreSearch(); return; }
  d.classList.add("closing");
  d.addEventListener("animationend", done, { once: true });
}
dialog.addEventListener("cancel", e => { e.preventDefault(); dialogClose(dialog); });

for (const key of ["1","2","3","4","5","6","7","8","9",",","0","⌫"]) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = key;
  button.setAttribute("aria-label", key === "⌫" ? "Delete one digit" : key === "," ? "Decimal" : key);
  button.onclick = () => input(key);
  dialog.querySelector(".keypad").appendChild(button);
}

function formatLiveDigits(raw) {
  if (!raw) return "0";
  const [intPart, decPart] = raw.split(".");
  const grouped = Number(intPart || "0").toLocaleString("en-US");
  return decPart !== undefined ? `${grouped}.${decPart}` : grouped;
}

function openPad(s, index = null) {
  hideSearch();
  activeSku = s; editIndex = index;
  pendingOversize = false;
  digits = index === null ? "" : String(ledger[s.id].entries[index].qty);
  dialog.querySelector(".pad-header p").textContent = `${index === null ? (mode === "waste" ? "Log" : "Add") : "Edit"} ${mode}`;
  dialog.querySelector(".save").textContent = index === null ? (mode === "waste" ? "Save waste" : "Add batch") : "Save changes";
  dialog.querySelector("#pad-title").textContent = s.name;
  dialog.querySelector("#unit").textContent = unit(s);
  dialog.querySelector(".pad-error").textContent = "";
  updatePad();
  dialog.showModal();
  dialog.focus();
}

function input(key) {
  if (savingEntry) return;
  pendingOversize = false;
  if (key === "⌫") digits = digits.slice(0,-1);
  else if (key === ",") { if (!digits.includes(".")) digits = (digits || "0") + "."; }
  else if (/^\d$/.test(key)) {
    if (digits.includes(".") && digits.split(".")[1].length >= 2) return;
    if (!digits.includes(".") && digits.length >= 6) return;
    digits = digits === "0" ? key : digits + key;
  }
  updatePad();
}
dialog.querySelector(".dismiss").onclick = () => dialogClose(dialog);

function updatePad() {
  const value = Number(digits) || 0;
  const oldQty = editIndex === null ? 0 : ledger[activeSku.id].entries[editIndex].qty;
  const total = (ledger[activeSku.id]?.total || 0) - oldQty;
  dialog.querySelector("#amount").textContent = formatLiveDigits(digits);
  dialog.querySelector(".preview").textContent = `${format(total)} + ${format(value)} = ${format(total+value)} ${unit(activeSku)}`;
  dialog.querySelector(".save").disabled = value <= 0 || total + value > 999999.99;
}

dialog.querySelector(".save").onclick = async () => {
  if (savingEntry) return;
  const value = Number(digits);
  if (!(value > 0)) return;
  if (value > activeSku.maxQty && !pendingOversize) {
    pendingOversize = true;
    dialog.querySelector(".save").textContent = "Confirm: save anyway";
    dialog.querySelector(".pad-error").textContent = `Exceeds normal batch limit (${format(activeSku.maxQty)} ${unit(activeSku)}) — tap again to confirm`;
    return;
  }
  pendingOversize = false;
  const wasEdit = editIndex !== null;
  const targetSku = activeSku;
  const previous = ledger[targetSku.id];
  const oldQty = !wasEdit ? 0 : previous.entries[editIndex].qty;
  const total = Math.round(((previous?.total || 0) - oldQty + value) * 100) / 100;
  if (total > 999999.99) return;
  const timestamp = new Date().toISOString();
  const entries = [...(previous?.entries || [])];
  const entryId = !wasEdit ? (crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`) : entries[editIndex].id;
  const expectedRevision = !wasEdit ? 0 : entries[editIndex].revision;
  if (!wasEdit) entries.push({ id: entryId, revision: 1, qty: value, timestamp });
  else entries[editIndex] = { ...entries[editIndex], revision: expectedRevision + 1, qty: value, updatedAt: timestamp };
  const next = { ...ledger, [targetSku.id]: { total, last: entries.at(-1)?.timestamp || null, entries } };
  savingEntry = true;
  try { await queueSkuChange(targetSku, value, !wasEdit ? "create" : "edit", entryId, expectedRevision); }
  catch { dialog.querySelector(".pad-error").textContent = "Could not save entry. Free device storage and try again."; return; }
  finally { savingEntry = false; }
  try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
  ledger = next;
  dialogClose(dialog);
  render();
  applySearch();
  showToast(`${wasEdit ? "Updated" : "Saved"} +${format(value)} ${unit(targetSku)} · ${targetSku.name}`);
  outboxFlush();
  if (wasEdit) list.children[skus.indexOf(targetSku)].querySelector(".sku-toggle").click();
  list.children[skus.indexOf(targetSku)].querySelector("button").focus();
};

dialog.addEventListener("keydown", e => {
  if (/^\d$/.test(e.key) || [".",",","Backspace"].includes(e.key)) {
    e.preventDefault();
    input(e.key === "Backspace" ? "⌫" : e.key === "." ? "," : e.key);
  }
});

// --- Delete Batch Dialog ---
const deleteDialog = document.createElement("dialog");
deleteDialog.className = "delete-dialog";
deleteDialog.setAttribute("aria-labelledby","delete-title");
deleteDialog.setAttribute("aria-describedby","delete-description");
deleteDialog.innerHTML = `<div class="delete-symbol" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M9 11l6 6m0-6-6 6"/></svg></div><h2 id="delete-title">Delete this batch?</h2><p id="delete-description">Only this batch is removed. Today’s total decreases by the quantity below.</p><div class="delete-summary"><h3></h3><dl></dl></div><p class="delete-note">Deleted batches cannot be restored.</p><p class="delete-error" role="alert"></p><div class="delete-buttons"><button type="button" class="cancel-delete" autofocus>Cancel</button><button type="button" class="confirm-delete">Delete batch</button></div>`;
document.body.appendChild(deleteDialog);
deleteDialog.addEventListener("cancel", e => { e.preventDefault(); dialogClose(deleteDialog); });

let pendingDelete = null;
function openDelete(s, index) {
  hideSearch();
  pendingDelete = { s, index };
  const entry = ledger[s.id], item = entry.entries[index];
  deleteDialog.querySelector("h3").textContent = s.name;
  const values = [
    ["Report date", dateLabel.textContent],
    ["Logged at", new Date(item.timestamp).toLocaleString("en-US",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"})],
    ["Quantity", `${format(item.qty)} ${unit(s)}`],
    ["New total", `${format(entry.total)} → ${format(Math.max(0,Math.round((entry.total-item.qty)*100)/100))} ${unit(s)}`]
  ];
  const dl = deleteDialog.querySelector("dl");
  dl.replaceChildren();
  values.forEach(([label,value]) => {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = label; dd.textContent = value; dl.append(dt, dd);
  });
  deleteDialog.querySelector(".delete-error").textContent = "";
  deleteDialog.showModal();
}
deleteDialog.querySelector(".cancel-delete").onclick = () => dialogClose(deleteDialog);
deleteDialog.querySelector(".confirm-delete").onclick = async () => {
  if (!pendingDelete || savingEntry) return;
  const { s, index } = pendingDelete;
  const entry = ledger[s.id], item = entry.entries[index];
  const remaining = entry.entries.filter((_,i) => i !== index);
  const next = { ...ledger, [s.id]: { ...entry, total: Math.max(0,Math.round((entry.total-item.qty)*100)/100), entries: remaining, last: remaining.at(-1)?.timestamp || null } };
  savingEntry = true;
  try { await queueSkuChange(s, 0, "delete", item.id, item.revision); }
  catch { deleteDialog.querySelector(".delete-error").textContent = "Could not save deletion. Free device storage and try again."; return; }
  finally { savingEntry = false; }
  try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
  ledger = next;
  dialogClose(deleteDialog);
  pendingDelete = null;
  render();
  applySearch();
  showToast(`Deleted ${format(item.qty)} ${unit(s)} · ${s.name}`);
  outboxFlush();
  const toggle = list.children[skus.indexOf(s)].querySelector(".sku-toggle");
  toggle.click(); toggle.focus();
};
deleteDialog.addEventListener("click", e => e.stopPropagation());

// --- Floating quick search (combined with category chips) ---
const searchBar = document.createElement("div");
searchBar.className = "sku-search";
searchBar.innerHTML = `<svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg><input type="search" inputmode="search" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Search SKU… (e.g. Oolong)" aria-label="Quick search SKU"><button type="button" class="search-clear" aria-label="Clear search" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>`;
document.body.appendChild(searchBar);
const searchInput = searchBar.querySelector("input");
const searchClear = searchBar.querySelector(".search-clear");
const searchEmpty = document.createElement("li");
searchEmpty.className = "search-empty";
searchEmpty.hidden = true;
searchEmpty.textContent = "No matching SKU found";
list.parentElement.appendChild(searchEmpty);

function matchesFilter(s) {
  if (activeFilter === "all") return true;
  if (activeFilter === "logged") return (Number(ledger[s.id]?.total) || 0) > 0;
  return skuStation(s) === activeFilter;
}

function applySearch() {
  const q = searchInput.value.trim().toLowerCase();
  let visible = 0;
  const rows = list.querySelectorAll(".result");
  rows.forEach((row, i) => {
    const s = skus[i];
    const matchText = !q || s.name.toLowerCase().includes(q) || String(s.id).includes(q);
    const show = matchText && matchesFilter(s);
    row.hidden = !show;
    if (show) visible++;
  });
  if (visible === 0) {
    searchEmpty.textContent = (!q && activeFilter === "logged")
      ? `No ${mode} batches logged yet for this date`
      : "No matching SKU found";
    searchEmpty.hidden = false;
  } else {
    searchEmpty.hidden = true;
  }
  searchClear.hidden = !q;
}

function hideSearch() {
  searchInput.blur();
  searchBar.classList.add("hidden");
}
function restoreSearch() {
  searchBar.classList.remove("hidden");
  applySearch();
}
searchInput.addEventListener("input", applySearch);
searchInput.addEventListener("keydown", e => {
  if (e.key === "Escape") { e.preventDefault(); searchInput.value = ""; applySearch(); searchInput.blur(); }
});
searchClear.onclick = () => { searchInput.value = ""; applySearch(); searchInput.focus(); };

function pinSearch() {
  const vv = window.visualViewport;
  if (!vv) return;
  const keyboardInset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  searchBar.style.bottom = `calc(${Math.max(14, keyboardInset + 12)}px + env(safe-area-inset-bottom,0px))`;
}
if (window.visualViewport) {
  visualViewport.addEventListener("resize", pinSearch);
  visualViewport.addEventListener("scroll", pinSearch);
}
pinSearch();

render();
applySearch();

// --- n8n Backend Sync ---
function queueSkuChange(sku, quantity, entryAction, entryId, expectedRevision) {
  if (!entryId) throw new Error("Refresh old history before editing");
  return n8nEnqueue({
    outlet: outletCode,
    session: gcSession()?.token,
    date: dateKey,
    type: n8nType,
    operation: entryAction === "create" ? "add" : "modify",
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

let hydrating = false;
async function hydrateFromN8n() {
  if (hydrating || document.hidden || dialog.open || deleteDialog.open) return;
  hydrating = true;
  const generation = syncGeneration;
  try {
    const data = await n8nGetState(outletCode, dateKey);
    if (dialog.open || deleteDialog.open || generation !== syncGeneration) return;
    let changed = false;
    skus.forEach(s => {
      if (skuPending(outletCode, dateKey, n8nType, s.name)) return;
      const entry = serverLedgerEntry(data, n8nType, s);
      if (JSON.stringify(ledger[s.id] || { total: 0, entries: [], last: null }) !== JSON.stringify(entry)) {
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
  } finally { hydrating = false; }
}
hydrateFromN8n();
setInterval(() => { if (!document.hidden) hydrateFromN8n(); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) hydrateFromN8n(); });
window.addEventListener("online", hydrateFromN8n);

const syncNote = document.createElement("button");
syncNote.type = "button";
syncNote.className = "sync-note";
sheetEl.prepend(syncNote);
function updateSyncNote() {
  syncNote.hidden = !outboxSize();
  syncNote.textContent = `${outboxStatus()} · Tap to review`;
  if (!dialog.open && !deleteDialog.open) {
    render();
    applySearch();
  }
}
syncNote.onclick = async () => {
  try { await reviewPendingSync(); await hydrateFromN8n(); }
  catch { alert("Cannot reach the server. Pending entries are still saved on this device."); }
};
window.addEventListener("gc-outbox", () => {
  updateSyncNote();
  if (!outboxSize()) hydrateFromN8n();
});
syncNote.hidden = !outboxSize();
syncNote.textContent = `${outboxStatus()} · Tap to review`;
outboxFlush();
