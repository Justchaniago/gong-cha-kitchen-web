// n8n sync client with a failure-proof outbox queue.
// Endpoint relative to the same origin — the API key is injected by the reverse proxy
// (X-API-Key header on the server), so this bundle holds no credentials.
// Capacitor WebView / LAN preview uses an absolute URL; domain hosting uses a relative path.
const N8N_API = (location.hostname === "kitchen.gongcha-id.app")
  ? "/webhook"
  : "https://kitchen.gongcha-id.app/webhook";
const OUTBOX_KEY = "gc-outbox-v1";
// Auto-expire all pending local entries created before 2026-12-27 15:33:10 WIB.
const OUTBOX_CUTOFF_MS = 1798360390366;
const OUTBOX_CUTOFF_KEY = "gc-outbox-cutoff-v1";
let outboxReadError = false;

function clearCachedReportViews() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("gc-report-v1:")) keys.push(k);
    }
    keys.forEach(k => localStorage.removeItem(k));
  } catch {}
}

function purgePreCutoffOutbox() {
  try {
    const alreadyApplied = localStorage.getItem(OUTBOX_CUTOFF_KEY) === String(OUTBOX_CUTOFF_MS);
    const raw = localStorage.getItem(OUTBOX_KEY);
    if (raw) {
      let parsed = null;
      try { parsed = JSON.parse(raw); } catch {}
      if (!Array.isArray(parsed)) {
        if (!alreadyApplied) {
          localStorage.setItem(OUTBOX_KEY, "[]");
          clearCachedReportViews();
        }
      } else {
        const fresh = parsed.filter(item => Number(item?.ts) >= OUTBOX_CUTOFF_MS);
        if (fresh.length !== parsed.length) {
          localStorage.setItem(OUTBOX_KEY, JSON.stringify(fresh));
          clearCachedReportViews();
        } else if (!alreadyApplied && parsed.length === 0) {
          // Ensure stale optimistic report views from older sessions refresh cleanly from server
          clearCachedReportViews();
        }
      }
    } else if (!alreadyApplied) {
      clearCachedReportViews();
    }
    if (!alreadyApplied) localStorage.setItem(OUTBOX_CUTOFF_KEY, String(OUTBOX_CUTOFF_MS));
  } catch {}
}
purgePreCutoffOutbox();

function outboxLoad() {
  purgePreCutoffOutbox();
  try {
    const queue=JSON.parse(localStorage.getItem(OUTBOX_KEY)) || [];
    if(!Array.isArray(queue) || queue.some(item=>!item.body || !Array.isArray(item.body.items)))
      throw new Error("Invalid outbox");
    outboxReadError=false;
    return queue;
  } catch {
    outboxReadError=true;
    return [];
  }
}
function outboxSave(queue) {
  // Never overwrite unreadable pending data with an empty queue.
  if(outboxReadError)throw new Error("Pending storage needs review");
  localStorage.setItem(OUTBOX_KEY, JSON.stringify(queue));
}
function outboxSize() {
  const outlet = gcSession()?.outlet || localStorage.getItem("gc_outlet");
  const count=outboxLoad().filter(item => item.body.outlet === outlet).length;
  return outboxReadError?1:count;
}

let outboxFlushing = false;
let syncGeneration = 0;
window.addEventListener("gc-outbox",()=>{syncGeneration++});
window.addEventListener("storage",event=>{if(event.key===OUTBOX_KEY)syncGeneration++});

async function n8nReadJson(res) {
  const text = await res.text();
  if (!text) return {};
  try { return JSON.parse(text); }
  catch { return {}; }
}

// Accepts a complete POST payload (no key — injected by the proxy).
// Resolves Promise<boolean> — true when saved on the server.
async function n8nPost(path, body) {
  const {session,...payload}=body;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
  const res = await fetch(`${N8N_API}${path}`, {
    signal: controller.signal,
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${session}` },
    body: JSON.stringify(payload)
  });
  const data = await n8nReadJson(res);
  if (!res.ok) {
    const error = new Error(data.error || `n8n ${res.status}`);
    error.conflict = res.status === 409 || res.status === 400;
    error.auth = res.status === 401;
    throw error;
  }
  if (data.ok !== true) throw new Error("Sync not acknowledged");
  return true;
  } finally { clearTimeout(timer); }
}

// Queue one submit operation; tries to send immediately, persisted on failure.
async function n8nSubmit(body) {
  const id=await n8nEnqueue(body);
  await outboxFlush();
  return !outboxLoad().some(item => item.id === id);
}
async function outboxTransaction(change) {
  if (navigator.locks) return navigator.locks.request("gc-outbox-storage",change);
  return change();
}
async function n8nEnqueue(body) {
  return outboxTransaction(() => {
  const queue = outboxLoad();
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  queue.push({ id, ts: Date.now(), body: {...body, session:undefined, operationId:id} });
  outboxSave(queue);
  window.dispatchEvent(new CustomEvent("gc-outbox", { detail: queue.length }));
  return id;
  });
}

// Resend every queued item in order. Stops at the first failure.
// The stored session token can be expired, so the current token is injected
// on every attempt, only for the matching outlet. Never discard failed writes.
async function outboxFlush(immediate=false) {
  if (navigator.locks) return navigator.locks.request("gc-outbox-flush", {ifAvailable:true},
    lock => lock ? flushQueue(immediate) : undefined);
  return flushQueue(immediate);
}
async function flushQueue(immediate=false) {
  if (outboxFlushing) return;
  const sess = (typeof gcSession === "function" && typeof gcSessionValid === "function")
    ? gcSession() : null;
  if (!sess || !gcSessionValid(sess)) return; // no valid session → all items would fail auth
  outboxFlushing = true;
  try {
    while (true) {
      const nowTs = Date.now();
      const queue = outboxLoad();
      const sameTarget = (other, item) =>
        other.body.outlet === item.body.outlet &&
        other.body.date === item.body.date &&
        other.body.type === item.body.type &&
        other.body.items.some(a => item.body.items.some(b => a.name === b.name));
      const index = queue.findIndex((item, idx) =>
        item.body.outlet === sess.outlet &&
        !item.blocked &&
        (immediate || (item.retryAt || 0) <= nowTs) &&
        !queue.some((other, oIdx) => sameTarget(other, item) && (other.blocked || (oIdx < idx && !immediate && (other.retryAt || 0) > nowTs))));
      if (index < 0) break;
      const item = queue[index];
      if (!item.id) {
        await outboxTransaction(()=>{
          const latest=outboxLoad();
          const legacy=latest.find(q=>!q.id && q.ts===item.ts);
          if(legacy){item.id=`${item.ts}-${Math.random()}`;legacy.id=item.id;outboxSave(latest)}
        });
        if(!item.id)continue;
      }
      try {
        if (!item.body.entryAction || !item.body.operationId) {
          const error = new Error("Legacy pending entry needs review");
          error.conflict = true;
          throw error;
        }
        await n8nPost("/prod-waste-submit", {...item.body, session: sess.token});
      } catch (error) {
        await outboxTransaction(() => {
        const latest = outboxLoad();
        const failed = latest.find(entry => entry.id === item.id);
        if (failed) {
          failed.attempts = (failed.attempts || 0) + 1;
          failed.retryAt = Date.now() + Math.min(120000, 2000 * 2 ** Math.min(failed.attempts, 6));
          failed.lastError = error.auth ? "auth" : error.message;
          failed.blocked = !!error.conflict;
          outboxSave(latest);
          window.dispatchEvent(new CustomEvent("gc-outbox", {detail:outboxSize()}));
        }
        });
        if(error.conflict)continue;
        break;
      }
      await outboxTransaction(() => {
      const latest = outboxLoad().filter(entry => entry.id !== item.id);
      outboxSave(latest);
      window.dispatchEvent(new CustomEvent("gc-outbox", { detail: latest.length }));
      });
    }
  } finally { outboxFlushing = false; }
}

async function n8nGetState(outlet, date) {
  const session = gcSession();
  if (!gcSessionValid(session) || session.outlet !== outlet) {
    const err = new Error("Login required");
    err.auth = true;
    throw err;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
  const res = await fetch(`${N8N_API}/prod-waste-state?outlet=${encodeURIComponent(outlet)}&date=${encodeURIComponent(date)}`, { cache: "no-store", signal: controller.signal, headers:{"Authorization":`Bearer ${session.token}`} });
  if (!res.ok) {
    const err = new Error(res.status===401?"Sign in again":`n8n ${res.status}`);
    err.auth = res.status === 401;
    throw err;
  }
  const data = await n8nReadJson(res);
  if (!data.totals || !data.entries) throw new Error("Invalid server state");
  return data;
  } finally { clearTimeout(timer); }
}

async function n8nGetSheet(outlet, date, forceRefresh=false) {
  const session = gcSession();
  if (!gcSessionValid(session) || session.outlet !== outlet) {
    const err = new Error("Login required");
    err.auth = true;
    throw err;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const url = `${N8N_API}/prod-waste-sheet?outlet=${encodeURIComponent(outlet)}&date=${encodeURIComponent(date)}${forceRefresh?"&refresh=1":""}`;
    const res = await fetch(url, { cache: "no-store", signal: controller.signal, headers: { "Authorization": `Bearer ${session.token}` } });
    const data = await n8nReadJson(res);
    if (!res.ok || !data.ok || !data.sheetId) {
      const err = new Error(res.status===401 ? "Sign in again" : (data.message || data.error || `Sheet error (${res.status})`));
      err.auth = res.status === 401;
      throw err;
    }
    return data;
  } finally { clearTimeout(timer); }
}

function skuPending(outlet, date, type, name) {
  return outboxLoad().some(q => q.body.outlet === outlet && q.body.date === date &&
    q.body.type === type && q.body.items.some(item => item.name === name));
}

function outboxStatus() {
  const outlet=gcSession()?.outlet || localStorage.getItem("gc_outlet");
  const queue=outboxLoad().filter(item=>item.body.outlet===outlet);
  if(outboxReadError)return "Pending storage needs review";
  if(queue.length && (!gcSessionValid(gcSession()) || queue.some(item=>item.lastError==="auth")))
    return `Sign in to sync: ${queue.length}`;
  return queue.some(item=>item.blocked) ? `Sync needs review: ${queue.length}` : `Pending Sync: ${queue.length}`;
}

// Explicit recovery: pending data is never silently discarded.
async function reviewPendingSync() {
  outboxLoad();
  if(outboxReadError){alert("Pending data could not be read. Do not clear app storage; contact support to recover it.");return}
  const session=gcSession();
  if(!gcSessionValid(session)){
    alert("Sign in again to sync pending entries.");
    location.replace("login-studio.html");
    return;
  }
  if(outboxLoad().some(q=>q.body.outlet===session.outlet && q.lastError==="auth")){
    gcClearSession(true);
    alert("Session expired on server. Please sign in again to sync pending entries.");
    location.replace("login-studio.html");
    return;
  }
  for(const item of outboxLoad().filter(q=>q.body.outlet===session.outlet && q.blocked)){
    const state=await n8nGetState(session.outlet,item.body.date);
    const change=item.body.items[0];
    const total=Number(state.totals[item.body.type]?.[change.name]||0);
    if(confirm(`${change.name} · ${item.body.date}\nServer total: ${total}\nPending ${item.body.entryAction || item.body.operation}: ${change.qty}\n\nDiscard this pending change and keep the server data? Cancel keeps it for review.`)){
      const dropEntryId=item.body.entryAction==="create"?item.body.entryId:null;
      await outboxTransaction(()=>outboxSave(outboxLoad().filter(q=>q.id!==item.id && (!dropEntryId || q.body.entryId!==dropEntryId))));
    }
  }
  window.dispatchEvent(new CustomEvent("gc-outbox",{detail:outboxSize()}));
  await outboxTransaction(()=>{
    const queue=outboxLoad();
    queue.forEach(item=>{if(item.body.outlet===session.outlet && !item.blocked)item.retryAt=0});
    outboxSave(queue);
  });
  await outboxFlush(true);
  const remaining=outboxLoad().filter(q=>q.body.outlet===session.outlet && !q.blocked);
  if(remaining.some(q=>q.lastError==="auth")){
    gcClearSession(true);
    alert("Session expired on server. Please sign in again to sync pending entries.");
    location.replace("login-studio.html");
    return;
  }
  if(remaining.length){
    const reasons=[...new Set(remaining.map(q=>q.lastError||"retrying"))].slice(0,2).join(" / ");
    alert(`${remaining.length} entries still pending (${reasons}). Tap Pending Cloud or try again shortly.`);
  }
}

function serverLedgerEntry(data,type,sku) {
  const total=Number(data.totals[type]?.[sku.name] || 0);
  if(!Number.isFinite(total)||total<0)throw new Error("Invalid server total");
  // Never treat audit events containing absolute totals as editable batches.
  const entries=data.entries?.[type]?.[sku.name] || [];
  return {total,entries,last:entries.at(-1)?.timestamp || null};
}

window.addEventListener("online", () => outboxFlush());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    outboxFlush();
    if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {});
  }
});
setInterval(() => { if (outboxSize()) outboxFlush(); }, 10000);
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {});
  let swReloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (swReloading || document.querySelector("dialog[open]")) return;
    swReloading = true;
    location.reload();
  });
}
