// ============================================================
//  RESPALDO EN GOOGLE DRIVE Y AVISOS
//  Negocio de Préstamos · se carga ANTES que app.js (ver index.html)
//
//  Uso personal: sin Premium, sin prueba, sin publicidad y sin tienda.
//  Todo está desbloqueado. Aquí solo quedan:
//    1. Variables de configuración
//    2. Aviso corto en pantalla
//    3. Google Drive (carpeta oculta de la app) y copia por compartir
// ============================================================

// ---------- 1. Variables de configuración ----------
const GOOGLE_CLIENT_ID = "1074281877164-2eq8ku7brpqhq70krk3k14eperukr9i7.apps.googleusercontent.com"; // OAuth Web de Google Cloud. No es secreto. Vacío = el respaldo usa el menú de compartir del celular
const APP_VERSION = "2.0";                          // subir en cada actualización: se muestra en "Más"
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata"; // carpeta oculta de la app: no ve el resto del Drive
const DRIVE_ARCHIVO = "negocio-prestamos-backup.json";
const DRIVE_KEY = "negocio-prestamos-drive";

// ---------- 2. Aviso corto ----------
// Aviso corto que se ve unos segundos (no depende de render)
function mostrarAviso(texto) {
  const viejo = document.getElementById("aviso-flotante");
  if (viejo) viejo.remove();
  const d = document.createElement("div");
  d.id = "aviso-flotante";
  d.textContent = texto;
  d.style.cssText = "position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:" + C.surface + ";color:" + C.text + ";padding:10px 18px;border-radius:999px;font-size:13px;font-weight:600;z-index:80;box-shadow:0 4px 18px rgba(0,0,0,.35);max-width:90vw;text-align:center;";
  document.body.appendChild(d);
  setTimeout(() => { if (d.parentNode) d.remove(); }, 3500);
}

// ---------- 3. Google Drive (carpeta oculta de la app: permiso drive.appdata) ----------
let _dtok = null;
function driveConectado() { try { return localStorage.getItem(DRIVE_KEY) === "1"; } catch (e) { return false; } }
function cargarGIS() {
  return new Promise((resolve, reject) => {
    if (window.google && window.google.accounts && window.google.accounts.oauth2) { resolve(); return; }
    const sc = document.createElement("script");
    sc.src = "https://accounts.google.com/gsi/client"; sc.async = true;
    sc.onload = () => resolve(); sc.onerror = () => reject(new Error("sin conexión"));
    document.head.appendChild(sc);
  });
}
async function driveToken(prompt) {
  if (_dtok && _dtok.exp > Date.now() + 60000 && !prompt) return _dtok.t;
  await cargarGIS();
  return new Promise((resolve, reject) => {
    const tc = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: (r) => {
        if (r && r.access_token) { _dtok = { t: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 }; resolve(r.access_token); }
        else reject(new Error((r && r.error) || "sin permiso"));
      },
      error_callback: (e) => reject(new Error((e && e.type) || "cancelado")),
    });
    tc.requestAccessToken({ prompt: prompt || "" });
  });
}
async function driveBuscar(token, nombre) {
  const q = encodeURIComponent("name='" + nombre + "' and trashed=false");
  const r = await fetch("https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=" + q + "&fields=files(id,name,modifiedTime)&orderBy=modifiedTime%20desc&pageSize=1", { headers: { Authorization: "Bearer " + token } });
  if (!r.ok) throw new Error("drive " + r.status);
  const d = await r.json();
  return (d.files || [])[0] || null;
}
async function driveSubir(token, nombre, contenido) {
  const ex = await driveBuscar(token, nombre);
  const limite = "nc" + uid() + uid();
  const meta = ex ? {} : { name: nombre, mimeType: "application/json", parents: ["appDataFolder"] };
  const cuerpo = "--" + limite + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) + "\r\n--" + limite + "\r\nContent-Type: application/json\r\n\r\n" + contenido + "\r\n--" + limite + "--";
  const url = ex ? "https://www.googleapis.com/upload/drive/v3/files/" + ex.id + "?uploadType=multipart" : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart";
  const r = await fetch(url, { method: ex ? "PATCH" : "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "multipart/related; boundary=" + limite }, body: cuerpo });
  if (!r.ok) throw new Error("drive " + r.status);
}
async function driveBajar(token, nombre) {
  const ex = await driveBuscar(token, nombre);
  if (!ex) return null;
  const r = await fetch("https://www.googleapis.com/drive/v3/files/" + ex.id + "?alt=media", { headers: { Authorization: "Bearer " + token } });
  if (!r.ok) throw new Error("drive " + r.status);
  return r.text();
}
async function driveLeerJSON(token, nombre) {
  const txt = await driveBajar(token, nombre);
  if (!txt) return null;
  try { return JSON.parse(txt); } catch (e) { return null; }
}
function marcarRespaldoHecho(esDrive) {
  state.meta = state.meta || {};
  state.meta.lastExportISO = hoyISO();
  if (esDrive) state.meta.lastDriveISO = new Date().toISOString();
  save(); render();
}
// Sin GOOGLE_CLIENT_ID: abre el menú de compartir del celular para elegir Drive (o descarga el archivo)
async function compartirRespaldo() {
  const nombre = "negocio-prestamos-backup-" + hoyISO() + ".json";
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  let file = null;
  try { file = new File([blob], nombre, { type: "application/json" }); } catch (e) { file = null; }
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Respaldo Negocio de préstamos" }); marcarRespaldoHecho(false); mostrarAviso("Respaldo enviado"); } catch (e) { /* canceló */ }
    return;
  }
  exportData();
}
function avisoSinInternet() { mostrarAviso("Sin internet. Tus datos siguen guardados en el celular."); }

// Las cuatro funciones de Drive
async function conectarDrive() {
  if (!GOOGLE_CLIENT_ID) { mostrarAviso("Drive aún no está configurado"); return; }
  if (!navigator.onLine) { avisoSinInternet(); return; }
  try {
    await driveToken("select_account");
    try { localStorage.setItem(DRIVE_KEY, "1"); } catch (e) { /* ignore */ }
    render();
    mostrarAviso("Google Drive conectado");
  } catch (e) { mostrarAviso("No se pudo conectar con Google Drive"); }
}
async function subirRespaldoDrive() {
  if (!GOOGLE_CLIENT_ID) { mostrarAviso("Elige Google Drive en el menú"); await compartirRespaldo(); return; }
  if (!navigator.onLine) { avisoSinInternet(); return; }
  try {
    mostrarAviso("Guardando en Google Drive…");
    const token = await driveToken();
    state.meta = state.meta || {};
    state.meta.lastDriveISO = new Date().toISOString();
    state.meta.lastExportISO = hoyISO();   // va dentro de la copia, así al restaurar no se pierde "Última copia"
    await driveSubir(token, DRIVE_ARCHIVO, JSON.stringify(state));
    try { localStorage.setItem(DRIVE_KEY, "1"); } catch (e) { /* ignore */ }
    marcarRespaldoHecho(true);
    mostrarAviso("Copia guardada en Google Drive");
  } catch (e) { console.error(e); mostrarAviso("No se pudo guardar en Drive. Revisa tu internet."); }
}
async function restaurarDesdeDrive() {
  if (!GOOGLE_CLIENT_ID) { mostrarAviso("Usa «Restaurar desde archivo» y elige el archivo desde tu Drive"); triggerImport(); return; }
  if (!navigator.onLine) { avisoSinInternet(); return; }
  if (!confirm("Esto reemplaza los datos de este celular con la última copia de Google Drive. ¿Seguir?")) return;
  try {
    const token = await driveToken();
    const txt = await driveBajar(token, DRIVE_ARCHIVO);
    if (!txt) { mostrarAviso("No encontré ninguna copia en tu Drive"); return; }
    const parsed = JSON.parse(txt);
    if (!parsed || !Array.isArray(parsed.clientes)) { mostrarAviso("La copia de Drive no es válida"); return; }
    if (!Array.isArray(parsed.movimientos)) parsed.movimientos = [];
    if (!Array.isArray(parsed.cierres)) parsed.cierres = [];
    if (!parsed.meta || typeof parsed.meta !== "object") parsed.meta = {};
    state = parsed;
    ui.selectedCliente = state.clientes.length ? state.clientes[0].id : null;
    save(); render();
    mostrarAviso("Datos restaurados desde Drive");
  } catch (e) { console.error(e); mostrarAviso("No se pudo leer la copia de Drive"); }
}
async function desconectarDrive() {
  try {
    if (_dtok && window.google && window.google.accounts && window.google.accounts.oauth2) window.google.accounts.oauth2.revoke(_dtok.t, () => {});
  } catch (e) { /* ignore */ }
  _dtok = null;
  try { localStorage.removeItem(DRIVE_KEY); } catch (e) { /* ignore */ }
  render();
  mostrarAviso("Google Drive desconectado");
}
