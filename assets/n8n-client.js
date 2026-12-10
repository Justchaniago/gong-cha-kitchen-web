// n8n sync client with a failure-proof outbox queue.
// Endpoint relative to the same origin — the API key is injected by the reverse proxy
// (X-API-Key header on the server), so this bundle holds no credentials.
// Capacitor WebView / LAN preview uses an absolute URL; domain hosting uses a relative path.
const N8N_API = (location.hostname === "kitchen.gongcha-id.app")
  ? "/webhook"
  : "https://kitchen.gongcha-id.app/webhook";
const OUTBOX_KEY = "gc-outbox-v1";

function outboxLoad() {
  try { return JSON.parse(localStorage.getItem(OUTBOX_KEY)) || []; }
  catch { return []; }
}
function outboxSave(queue) {
  try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(queue)); } catch {}
}
function outboxSize() { return outboxLoad().length; }

let outboxFlushing = false;

// Accepts a complete POST payload (no key — injected by the proxy).
// Resolves Promise<boolean> — true when saved on the server.
async function n8nPost(path, body) {
  const res = await fetch(`${N8N_API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(`n8n ${res.status}`);
  return true;
}

// Queue one submit operation; tries to send immediately, persisted on failure.
async function n8nSubmit(body) {
  try {
    await n8nPost("/prod-waste-submit", body);
    await outboxFlush();
    return true;
  } catch {
    const queue = outboxLoad();
    queue.push({ ts: Date.now(), body });
    outboxSave(queue);
    window.dispatchEvent(new CustomEvent("gc-outbox", { detail: queue.length }));
    return false;
  }
}

// Resend every queued item in order. Stops at the first failure.
// The stored session token can be expired, so the current token is injected
// on every attempt. Items that keep failing after MAX_ATTEMPTS are dropped
// instead of blocking the queue forever.
const OUTBOX_MAX_ATTEMPTS = 25;
async function outboxFlush() {
  if (outboxFlushing) return;
  const sess = (typeof gcSession === "function" && typeof gcSessionValid === "function")
    ? gcSession() : null;
  if (!sess || !gcSessionValid(sess)) return; // no valid session → all items would fail auth
  outboxFlushing = true;
  try {
    let queue = outboxLoad();
    while (queue.length) {
      queue[0].body.session = sess.token;
      try {
        await n8nPost("/prod-waste-submit", queue[0].body);
      } catch {
        queue[0].attempts = (queue[0].attempts || 0) + 1;
        if (queue[0].attempts >= OUTBOX_MAX_ATTEMPTS) {
          queue = outboxLoad(); queue.shift(); outboxSave(queue);
          window.dispatchEvent(new CustomEvent("gc-outbox", { detail: queue.length }));
          continue;
        }
        outboxSave(queue);
        break;
      }
      queue = outboxLoad();
      queue.shift();
      outboxSave(queue);
      window.dispatchEvent(new CustomEvent("gc-outbox", { detail: queue.length }));
    }
  } finally { outboxFlushing = false; }
}

async function n8nGetState(outlet, date) {
  const res = await fetch(`${N8N_API}/prod-waste-state?outlet=${encodeURIComponent(outlet)}&date=${encodeURIComponent(date)}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`n8n ${res.status}`);
  return res.json();
}

window.addEventListener("online", () => outboxFlush());
setInterval(() => { if (outboxSize()) outboxFlush(); }, 30000);
