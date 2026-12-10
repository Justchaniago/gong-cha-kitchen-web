// Sesi outlet: login menukar PIN (dicek di server n8n) dengan token sesi 24 jam.
const SESSION_KEY = "gc-session-v1";

function gcSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)); }
  catch { return null; }
}
function gcSessionValid(s) {
  return !!(s && s.token && s.outlet && s.exp && Date.now() < s.exp);
}
function gcSaveSession(s) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  // Kompatibilitas komponen lama yang membaca dua key ini.
  localStorage.setItem("gc_outlet", s.outlet);
  localStorage.setItem("gc_outlet_name", s.outletName || s.outlet);
}
function gcClearSession() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem("gc_outlet");
  localStorage.removeItem("gc_outlet_name");
}
// Wajib sesi aktif; kalau tidak ada/kedaluwarsa → kembali ke login.
function gcRequireSession() {
  const s = gcSession();
  if (!gcSessionValid(s)) {
    gcClearSession();
    location.replace("index.html");
    throw new Error("no session");
  }
  return s;
}
// WebView (Capacitor) / LAN preview pakai absolute URL; di domain pakai path relatif.
const AUTH_URL = (typeof N8N_API !== "undefined")
  ? `${N8N_API}/prod-waste-auth`
  : "https://kitchen.gongcha-id.app/webhook/prod-waste-auth";

// Login: server memvalidasi PIN per outlet dan menerbitkan token.
async function gcLogin(outlet, pin) {
  const res = await fetch(AUTH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ outlet, pin })
  });
  if (!res.ok) throw new Error("PIN salah untuk outlet ini");
  const data = await res.json();
  if (!data?.token) throw new Error("Respon login tidak valid");
  gcSaveSession(data);
  return data;
}
