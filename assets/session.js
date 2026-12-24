// Outlet session: login trades a server-verified PIN for a persistent token until logout.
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
  // Compatibility for legacy components that read these two keys.
  localStorage.setItem("gc_outlet", s.outlet);
  localStorage.setItem("gc_outlet_name", s.outletName || s.outlet);
}
function gcClearSession() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem("gc_outlet");
  localStorage.removeItem("gc_outlet_name");
}
// Requires an active session; missing/expired → back to login.
function gcRequireSession() {
  const s = gcSession();
  if (!gcSessionValid(s)) {
    gcClearSession();
    location.replace("index.html");
    throw new Error("no session");
  }
  return s;
}
// Capacitor WebView / LAN preview uses an absolute URL; the domain uses a relative path.
const AUTH_URL = (typeof N8N_API !== "undefined")
  ? `${N8N_API}/prod-waste-auth`
  : "https://kitchen.gongcha-id.app/webhook/prod-waste-auth";

// Login: the server validates the per-outlet PIN and issues a token.
async function gcLogin(outlet, pin) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
  const res = await fetch(AUTH_URL, {
    method: "POST",
    signal: controller.signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ outlet, pin })
  });
  if (!res.ok) throw new Error("Incorrect PIN for this outlet");
  const data = await res.json();
  if (!data?.token) throw new Error("Invalid login response");
  gcSaveSession(data);
  return data;
  } finally {
    clearTimeout(timeout);
  }
}
