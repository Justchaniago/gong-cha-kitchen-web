// Klien sinkronisasi n8n dengan outbox queue tahan-gagal.
// Endpoint relatif ke origin yang sama — API key diinjeksikan oleh reverse proxy
// (header X-API-Key di server), sehingga tidak ada kredensial di bundle ini.
// WebView (Capacitor) / LAN preview pakai absolute URL; saat diserve dari domain pakai path relatif.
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

// Terima payload POST yang sudah lengkap (tanpa key — diisi proxy).
// Kembalikan Promise<boolean> berhasil tersimpan di server.
async function n8nPost(path, body) {
  const res = await fetch(`${N8N_API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(`n8n ${res.status}`);
  return true;
}

// Antrekan satu operasi submit; langsung coba kirim, kalau gagal disimpan.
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

// Kirim ulang semua antrean secara berurutan. Berhenti di kegagalan pertama.
async function outboxFlush() {
  if (outboxFlushing) return;
  outboxFlushing = true;
  try {
    let queue = outboxLoad();
    while (queue.length) {
      try {
        await n8nPost("/prod-waste-submit", queue[0].body);
      } catch { break; }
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
