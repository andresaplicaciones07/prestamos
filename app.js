// ============================================================
//  NEGOCIO DE PRÉSTAMOS — lógica de la app (sin frameworks)
//  Guía rápida del archivo:
//    1. DATOS DE EJEMPLO (SEED)  -> solo para el modo demo (?demo=1)
//    2. UTILIDADES               -> formateo de moneda/fechas, etc.
//    3. ESTADO Y PERSISTENCIA    -> guardar/cargar en localStorage
//    4. CÁLCULOS                 -> totales de cada cliente
//    5. ACCIONES                 -> lo que pasa al tocar botones
//    6. EXPORTAR / IMPORTAR      -> respaldo en archivo .json
//    7. RENDERIZADO              -> arma el HTML de cada pantalla
//    8. ARRANQUE                 -> carga datos y dibuja la app
//    9. PREMIUM, PUBLICIDAD Y DRIVE
//  Modo demo: abrir con ?demo=1 usa un almacenamiento aparte con
//  datos de ejemplo inventados (no toca los datos reales).
// ============================================================

// ---------- 1. Datos de ejemplo (solo modo demo) ----------
const STORAGE_KEY = "negocio-prestamos-data";
const DEMO_KEY = "negocio-prestamos-demo";
const MODO_DEMO = (function () {
  try { return new URLSearchParams(location.search).get("demo") === "1"; } catch (e) { return false; }
})();
const CLAVE_ACTIVA = MODO_DEMO ? DEMO_KEY : STORAGE_KEY;

// Fecha ISO del día "dia" de hace "mesesAtras" meses (si el mes es corto usa su último día)
function isoDia(mesesAtras, dia) {
  const h = new Date();
  const base = new Date(h.getFullYear(), h.getMonth() - mesesAtras, 1);
  const ult = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  return base.getFullYear() + "-" + String(base.getMonth() + 1).padStart(2, "0") + "-" + String(Math.min(dia, ult)).padStart(2, "0");
}

// Datos 100 % inventados, con fechas relativas a hoy para que el demo siempre se vea actual.
function crearSeed() {
  const hoy = hoyISO();
  const clientes = [], movimientos = [];
  const mov = (fecha, concepto, gasto, ingreso, obs, medioPago) => {
    const id = uidS();
    movimientos.push({ id, fecha, concepto, gasto, ingreso, obs, medioPago: medioPago || "efectivo" });
    return id;
  };
  mov(isoDia(5, 1), "CAPITAL", 0, 6000000, "Capital para prestar", "efectivo");

  // nombre, tel, mesesAtras, diaInicio, monto, tasa %, periodo, nCuotas, cuotasPagadas, periodosSoloInteres
  function nuevo(nombre, tel, mAtras, dia, monto, tasa, periodo, n, pagadas, soloInt) {
    const interes = Math.round(monto * tasa / 100);
    const valorCuota = Math.round((monto + interes * n) / n);
    const cl = { id: uidS(), nombre, telefono: tel, fechaInicio: isoDia(mAtras, dia), montoPrestado: monto, valorCuota, interes, tasaInteres: tasa,
      periodoPago: periodo, numeroCuotas: n, proximaFechaPago: "", cuotasCapital: [], cuotasInteres: [] };
    cl.movId = mov(cl.fechaInicio, "PRESTAMO", monto, 0, nombre, "efectivo");
    secuenciaFechas(cl, soloInt || 0).forEach((per) => {
      if (per > hoy) return;
      const medio = "transferencia";
      cl.cuotasInteres.push({ id: uidS(), fecha: per, monto: interes, periodo: per, medioPago: medio, movId: mov(per, "INTERESES", 0, interes, nombre, medio) });
    });
    fechasCuotasBase(cl).slice(0, pagadas || 0).forEach((f, i) => {
      if (f > hoy) return;
      const medio = i % 2 ? "transferencia" : "efectivo";
      cl.cuotasCapital.push({ id: uidS(), grupoId: uidS(), fecha: f, monto: valorCuota, medioPago: medio, detalle: "cuota " + dm(f), movId: mov(f, "PAGARON", 0, valorCuota, nombre, medio) });
    });
    const fechas = fechasCuotasBase(cl);
    cl.proximaFechaPago = (fechas.find((f) => f >= hoy) || fechas[fechas.length - 1] || cl.fechaInicio);
    if (n > 1) sincronizarProxima(cl);   // apunta a la primera cuota que falta
    clientes.push(cl);
  }
  nuevo("María Fernanda López", "3001110001", 1, 5, 600000, 10, "5 y 20", 4, 3, 0);
  nuevo("Carlos Andrés Gómez", "3001110002", 3, 20, 500000, 10, "20", 3, 1, 0);
  nuevo("Lucía Ramírez", "3001110003", 1, 10, 300000, 10, "10", 1, 0, 1);
  nuevo("Jorge Herrera", "3001110004", 1, 15, 1000000, 8, "15 y 30", 6, 2, 0);
  nuevo("Ana Milena Torres", "3001110005", 4, 5, 200000, 10, "5", 2, 2, 0);
  nuevo("Pedro Castillo", "3001110006", 0, new Date().getDate(), 400000, 12, "1 y 16", 3, 0, 0);
  const cierres = [
    { id: uidS(), fecha: sumarDias(hoy, -7), hora: "6:30 p. m.", esperado: 850000, contado: 850000, nota: "" },
    { id: uidS(), fecha: sumarDias(hoy, -2), hora: "7:05 p. m.", esperado: 1200000, contado: 1185000, nota: "Cambio de un cliente" },
  ];
  return { clientes, movimientos, cierres, meta: {} };
}


// ---------- 2. Utilidades ----------
function uidS() { return Math.random().toString(36).slice(2, 10); }
function uid() { return Math.random().toString(36).slice(2, 10); }
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function cop(v) {
  if (!isFinite(v)) return "—";
  return "$" + Math.round(v).toLocaleString("es-CO");
}
function fechaCorta(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}
function hoyISO() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// ---------- 3. Estado y persistencia ----------
let state = null;
let ui = { simAbierto: false, filaAbierta: null, tab: "dashboard", selectedCliente: null, showAddCliente: false, editPrestamo: false, showAddPagoCap: false, showAddPagoInt: false, showAddMov: false, movTipo: "ingreso", editMovId: null, editPagoCapId: null, editPagoIntId: null, filtroMes: "", modalPago: null, busquedaCliente: "", filtroEstado: "todos", prefill: null, sim: { monto: "", tasa: "10", n: "4", freq: "quincenal", primera: "" } };
function buscarCliente(val) { ui.busquedaCliente = val; render(); }
function setFiltroEstado(k) { ui.filtroEstado = k; render(); }
function fechaMuyCorta(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
}
function diasDesdeISO(iso) {
  if (!iso) return null;
  return Math.round((new Date(hoyISO()) - new Date(iso)) / 86400000);
}
function textoHace(d) {
  if (d === null) return "";
  if (d <= 0) return "Hoy";
  if (d === 1) return "Ayer";
  if (d < 60) return `Hace ${d} días`;
  return `Hace ${Math.round(d / 30)} meses`;
}

// ---------- Cobro por WhatsApp ----------
function telWhatsApp(tel) {
  let d = String(tel || "").replace(/[^\d]/g, "");
  if (d.length === 10 && d[0] === "3") d = "57" + d; // celular colombiano sin indicativo
  return d;
}
function mensajeCobro(cl) {
  const calc = calcCliente(cl);
  const primerNombre = (cl.nombre || "").split(" ")[0];
  const nombre = primerNombre ? primerNombre.charAt(0) + primerNombre.slice(1).toLowerCase() : "";
  const cuota = cop(cl.valorCuota);
  if (calc.estado === "ATRASADO" && calc.fechasPendientes && calc.fechasPendientes.length) {
    const f = calc.fechasPendientes;
    const lista = f.length === 1 ? dm(f[0]) : f.slice(0, -1).map(dm).join(", ") + " y " + dm(f[f.length - 1]);
    const capital = Math.max(calc.capitalAdeudado, 0);
    const deuda = `${cop(calc.interesPendiente)} de interés (${f.length === 1 ? "fecha" : "fechas"} ${lista})` + (capital > 0 ? ` y ${cop(capital)} de capital` : "");
    return `Hola ${nombre}, te escribo por tu préstamo del ${fechaCorta(cl.fechaInicio)}. Tienes pendiente ${deuda}, con ${calc.diasAtraso} día${calc.diasAtraso === 1 ? "" : "s"} de atraso. ¿Cuándo puedes ponerte al día? Gracias.`;
  }
  if (calc.estado === "ATRASADO") {
    return `Hola ${nombre}, te escribo por la cuota de ${cuota} de tu préstamo del ${fechaCorta(cl.fechaInicio)}, que venció el ${fechaCorta(cl.proximaFechaPago)} (${calc.diasAtraso} día${calc.diasAtraso === 1 ? "" : "s"} de atraso). ¿Cuándo puedes ponerte al día? Gracias.`;
  }
  const cuando = calc.diasRestantes === 0 ? "hoy" : calc.diasRestantes === 1 ? "mañana" : "el " + fechaCorta(cl.proximaFechaPago);
  return `Hola ${nombre}, te recuerdo que tu cuota de ${cuota} vence ${cuando}. Gracias.`;
}
function cobrarWhatsApp(id) {
  const cl = state.clientes.find((c) => c.id === id);
  if (!cl) return;
  const tel = telWhatsApp(cl.telefono);
  const url = (tel ? "https://wa.me/" + tel : "https://wa.me/") + "?text=" + encodeURIComponent(mensajeCobro(cl));
  window.open(url, "_blank");
}

// ---------- Estado de cuenta (imagen + texto para enviar al cliente) ----------
function datosEstadoCuenta(id) {
  const cl = state.clientes.find((c) => c.id === id);
  if (!cl) return null;
  sincronizarProxima(cl);
  const calc = calcCliente(cl);
  const cal = calendarioCuotas(cl);
  const vencidas = cal.filas.filter((f) => f.vencida);
  return {
    cl, calc, cal,
    capitalAbonado: cl.cuotasCapital.reduce((t, x) => t + x.monto, 0),
    faltaPagar: Math.max(calc.capitalAdeudado, 0),
    pagado: calc.cuotasPendientes === 0 || calc.capitalAdeudado <= 0,
    vencidas, debeVencido: vencidas.reduce((t, f) => t + f.saldo, 0),
    pendInt: cal.pendientes || [], debeInteres: (cal.pendientes || []).reduce((t, f) => t + (f.interes || 0), 0),
    hoy: hoyISO(),
  };
}
function estadoDeFila(f) {
  if (f.completa) return { txt: f.tardio ? "Pagada · con atraso" : "Pagada", col: C.green, peso: 500 };
  if (f.parcial) return { txt: `Parcial · falta ${cop(f.saldo)}`, col: f.vencida ? C.red : C.goldText, peso: 700 };
  if (f.vencida) return { txt: `Vencida`, col: C.red, peso: 700 };
  return { txt: "Pendiente", col: C.muted, peso: 700 };
}
function textoEstadoCuenta(id) {
  const d = datosEstadoCuenta(id);
  if (!d) return "";
  const { cl } = d;
  const L = [];
  L.push(`*Estado de cuenta* · ${nombreBonito(cl.nombre)}`);
  L.push(`Al ${fechaCorta(d.hoy)}`);
  L.push("");
  L.push(`Préstamo: ${cop(cl.montoPrestado)} · Cuota: ${cop(cl.valorCuota)} × ${cl.numeroCuotas}`);
  L.push("");
  d.cal.mezcla.forEach((f) => {
    if (f.tipo === "int") L.push(`💛 Int. ${dm(f.fecha)} · ${f.interes ? cop(f.interes) : "$ -"} · Interés pagado`);
    else if (f.tipo === "intpend") L.push(`⚠️ Int. ${dm(f.fecha)} · ${cop(f.interes)} · Interés pendiente`);
    else {
      const e = estadoDeFila(f);
      const icono = f.completa ? "✅" : (f.vencida ? "⚠️" : "⏳");
      L.push(`${icono} Cuota ${f.n} · ${dm(f.fecha)} · ${f.abono ? cop(f.abono) : "$ -"} · ${e.txt}`);
    }
  });
  L.push("");
  if (d.pendInt.length) L.push(`⚠️ Interés pendiente: ${cop(d.debeInteres)}`);
  if (d.pendInt.length && !d.pagado) L.push(`Capital pendiente: ${cop(d.faltaPagar)}`);
  if (d.pagado && !d.pendInt.length && !d.vencidas.length) L.push("✅ Préstamo pagado en su totalidad. ¡Gracias!");
  else if (!d.pagado) {
    if (d.vencidas.length) L.push(`⚠️ Cuotas vencidas: ${d.vencidas.length} (${cop(d.debeVencido)})`);
    if (cl.proximaFechaPago) L.push(`Próxima fecha de pago: ${fechaCorta(cl.proximaFechaPago)}`);
  }
  return L.join("\n");
}
async function dibujarEstadoCuenta(id) {
  const d = datosEstadoCuenta(id);
  if (!d) return null;
  try { await Promise.all([document.fonts.load("700 30px Fraunces"), document.fonts.load("600 16px Inter"), document.fonts.load("700 16px Inter")]); } catch (e) { /* sin letras: usa las del sistema */ }
  const W = 500, P = 22, S = 3, IW = W - P * 2, RH = 54;
  const SANS = "Inter, -apple-system, Roboto, Helvetica, Arial, sans-serif";
  const SERIF = "Fraunces, Georgia, serif";
  const filas = d.cal.mezcla;
  const mostrarAlerta = d.pagado || d.vencidas.length > 0 || d.pendInt.length > 0;
  const H = P + 118 + 96 + 24 + 40 + 52 + filas.length * RH + (d.cal.aFavor > 0 ? 40 : 0) + 10 + 20 + (mostrarAlerta ? 84 : 0) + 76 + P;
  const cv = document.createElement("canvas");
  cv.width = W * S; cv.height = H * S;
  const g = cv.getContext("2d");
  g.scale(S, S);
  const rr = (x, y, w, h, r, fill) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fillStyle = fill; g.fill(); };
  const t = (txt, x, y, font, color, align) => { g.font = font; g.fillStyle = color; g.textAlign = align || "left"; g.textBaseline = "middle"; g.fillText(txt, x, y); };
  const tFit = (txt, x, y, peso, size, color, maxW) => { let sz = size; g.font = `${peso} ${sz}px ${SANS}`; while (g.measureText(txt).width > maxW && sz > 11) { sz -= 1; g.font = `${peso} ${sz}px ${SANS}`; } t(txt, x, y, `${peso} ${sz}px ${SANS}`, color); };

  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  let y = P;
  // Encabezado
  t("Estado de cuenta", P, y + 22, `700 30px ${SERIF}`, "#F2A93B");
  t(nombreBonito(d.cl.nombre), P, y + 62, `600 22px ${SANS}`, C.dText);
  t("Al " + new Date().toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" }), P, y + 92, `500 15px ${SANS}`, C.dMuted);
  y += 118;
  // Resumen del préstamo
  rr(P, y, IW, 96, 20, C.surface);
  const cols = [["Prestado", cop(d.cl.montoPrestado)], ["Valor cuota", cop(d.cl.valorCuota) + " × " + d.cl.numeroCuotas], ["Fechas de pago", d.cl.periodoPago ? String(d.cl.periodoPago) : "—"]];
  cols.forEach(([a, b], i) => { const x = P + 22 + i * (IW - 44) / 3; t(a, x, y + 32, `500 13px ${SANS}`, C.muted); tFit(b, x, y + 62, 700, 18, C.text, (IW - 44) / 3 - 10); });
  y += 96 + 24;
  // Tabla
  t("Cuotas del préstamo", P, y + 14, `700 22px ${SANS}`, C.dText);
  y += 40;
  const altoTabla = 52 + filas.length * RH + (d.cal.aFavor > 0 ? 40 : 0) + 10;
  rr(P, y, IW, altoTabla, 22, C.surface);
  const X = [P + 20, P + 76, P + 168, P + 284];
  ["Cuota", "Vence", "Pagado", "Estado"].forEach((h, i) => t(h, X[i], y + 26, `600 14px ${SANS}`, C.muted));
  g.fillStyle = C.border; g.fillRect(P, y + 52, IW, 1.5);
  let fy = y + 52;
  filas.forEach((f, idx) => {
    const cy = fy + RH / 2;
    if (f.tipo === "intpend") {
      t("Int.", X[0], cy, `700 17px ${SANS}`, C.goldText);
      t(dm(f.fecha), X[1], cy, `500 17px ${SANS}`, C.text);
      t(cop(f.interes), X[2], cy, `500 17px ${SANS}`, C.red);
      tFit(`Interés pendiente`, X[3], cy, 700, 17, C.red, P + IW - 14 - X[3]);
    } else if (f.tipo === "int") {
      t("Int.", X[0], cy, `700 17px ${SANS}`, C.goldText);
      t(dm(f.fecha), X[1], cy, `500 17px ${SANS}`, C.text);
      t(f.interes ? cop(f.interes) : "$ -", X[2], cy, `500 17px ${SANS}`, C.goldText);
      tFit("Interés pagado", X[3], cy, 700, 17, C.goldText, P + IW - 14 - X[3]);
    } else {
      const e = estadoDeFila(f);
      t(String(f.n), X[0], cy, `700 17px ${SANS}`, C.muted);
      t(dm(f.fecha), X[1], cy, `500 17px ${SANS}`, C.text);
      t(f.abono ? cop(f.abono) : "$ -", X[2], cy, `500 17px ${SANS}`, f.abono ? C.green : C.muted);
      tFit(e.txt, X[3], cy, e.peso, 17, e.col, P + IW - 14 - X[3]);
    }
    fy += RH;
    if (idx < filas.length - 1) { g.fillStyle = C.surface2; g.fillRect(P + 1, fy - 1, IW - 2, 1.5); }
  });
  if (d.cal.aFavor > 0) { t("A favor (pagado de más): " + cop(d.cal.aFavor), P + 22, fy + 20, `700 14px ${SANS}`, C.goldText); fy += 40; }
  y += altoTabla + 20;
  // Aviso: al día / pagado / cuotas vencidas
  if (mostrarAlerta) {
    if (d.pagado && !d.pendInt.length && !d.vencidas.length) {
      rr(P, y, IW, 70, 18, C.greenSoft);
      t("✓ Préstamo pagado en su totalidad. ¡Gracias!", P + 22, y + 35, `700 17px ${SANS}`, C.green);
    } else {
      rr(P, y, IW, 70, 18, C.redSoft);
      const arriba = [], abajo = [];
      if (d.pendInt.length) { arriba.push(`${d.pendInt.length} interés pendiente${d.pendInt.length === 1 ? "" : "s"}`); abajo.push("Interés: " + cop(d.debeInteres)); }
      if (d.vencidas.length) { arriba.push(`${d.vencidas.length} cuota${d.vencidas.length === 1 ? "" : "s"} vencida${d.vencidas.length === 1 ? "" : "s"}`); abajo.push("Cuota vencida: " + cop(d.debeVencido)); }
      t(arriba.join(" · "), P + 22, y + 24, `500 13px ${SANS}`, C.muted);
      tFit(abajo.join(" · "), P + 22, y + 48, 700, 17, C.red, IW - 44);
    }
    y += 84;
  }
  // Próxima fecha de pago
  if (!d.pagado && d.cl.proximaFechaPago) {
    rr(P, y, IW, 62, 18, "#1C3326");
    t("Próxima fecha de pago", P + 22, y + 31, `500 14px ${SANS}`, C.dMuted);
    t(fechaCorta(d.cl.proximaFechaPago), P + IW - 22, y + 31, `700 20px ${SANS}`, C.gold, "right");
  }
  return new Promise((ok) => cv.toBlob((b) => ok(b), "image/png"));
}
async function abrirEstadoCuenta(id) {
  const blob = await dibujarEstadoCuenta(id);
  if (!blob) return;
  if (ui.estadoCuenta && ui.estadoCuenta.url) URL.revokeObjectURL(ui.estadoCuenta.url);
  ui.estadoCuenta = { clienteId: id, blob, url: URL.createObjectURL(blob) };
  render();
}
function cerrarEstadoCuenta() {
  if (ui.estadoCuenta && ui.estadoCuenta.url) URL.revokeObjectURL(ui.estadoCuenta.url);
  ui.estadoCuenta = null; render();
}
async function compartirEstadoCuenta() {
  const e = ui.estadoCuenta;
  if (!e || !e.blob) return;
  const cl = state.clientes.find((c) => c.id === e.clienteId);
  const nombre = "estado-de-cuenta-" + ((cl && cl.nombre) || "cliente").toLowerCase().replace(/[^a-z0-9áéíóúñ]+/gi, "-").replace(/^-|-$/g, "") + ".png";
  const archivo = new File([e.blob], nombre, { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo], title: "Estado de cuenta" }); return; }
    catch (err) { if (err && err.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = e.url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  mostrarAviso("Imagen guardada en tus descargas");
}
async function copiarEstadoCuenta() {
  const e = ui.estadoCuenta;
  if (!e) return;
  const txt = textoEstadoCuenta(e.clienteId);
  try { await navigator.clipboard.writeText(txt); mostrarAviso("Texto copiado. Pégalo en WhatsApp."); }
  catch (err) {
    const ta = document.createElement("textarea");
    ta.value = txt; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); mostrarAviso("Texto copiado. Pégalo en WhatsApp."); } catch (e2) { mostrarAviso("No se pudo copiar"); }
    ta.remove();
  }
}
function renderEstadoCuenta() {
  const e = ui.estadoCuenta;
  if (!e) return "";
  return `<div style="position:fixed;inset:0;background:rgba(6,12,9,.96);z-index:70;overflow-y:auto;padding:18px;box-sizing:border-box;">
    <div style="max-width:420px;margin:0 auto;">
      <img src="${e.url}" alt="Estado de cuenta" style="width:100%;display:block;border-radius:16px;" />
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:14px;padding-bottom:20px;">
        ${primaryBtn("📤 Compartir imagen", "compartirEstadoCuenta()")}
        ${ghostBtn("Copiar como texto", "copiarEstadoCuenta()", true)}
        ${ghostBtn("Cerrar", "cerrarEstadoCuenta()", true)}
      </div>
    </div>
  </div>`;
}

// ---------- Exportar a Excel (.xlsx real, sin librerías, funciona sin internet) ----------
function crc32(bytes) {
  if (!crc32.t) { crc32.t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crc32.t[n] = c >>> 0; } }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = crc32.t[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function zipStore(files) {
  const enc = new TextEncoder();
  const partes = [], central = [];
  let offset = 0;
  const u16 = (v) => [v & 255, (v >> 8) & 255];
  const u32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
  files.forEach((f) => {
    const nombre = enc.encode(f.name), datos = enc.encode(f.data), crc = crc32(datos);
    const local = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(datos.length), ...u32(datos.length), ...u16(nombre.length), ...u16(0)]);
    partes.push(local, nombre, datos);
    central.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(datos.length), ...u32(datos.length), ...u16(nombre.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), nombre);
    offset += local.length + nombre.length + datos.length;
  });
  const tamCentral = central.reduce((s, p) => s + p.length, 0);
  const fin = new Uint8Array([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(tamCentral), ...u32(offset), ...u16(0)]);
  return new Blob([...partes, ...central, fin], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
function xmlEsc(v) { return String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ""); }
function colLetra(i) { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function serialFecha(iso) { const [y, m, d] = iso.split("-").map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000; }
// Cada celda: texto, número, {m: dinero} o {f: "AAAA-MM-DD"}
function hojaXml(filas, anchos) {
  const cols = `<cols>${anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`;
  const rows = filas.map((fila, r) => `<row r="${r + 1}">${fila.map((v, c) => {
    const ref = colLetra(c) + (r + 1);
    if (v === null || v === undefined || v === "") return "";
    if (r === 0) return `<c r="${ref}" s="1" t="inlineStr"><is><t>${xmlEsc(v)}</t></is></c>`;
    if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
    if (typeof v === "object" && v.m !== undefined) return `<c r="${ref}" s="2"><v>${Number(v.m) || 0}</v></c>`;
    if (typeof v === "object" && v.f) return `<c r="${ref}" s="3"><v>${serialFecha(v.f)}</v></c>`;
    return `<c r="${ref}" t="inlineStr"><is><t>${xmlEsc(v)}</t></is></c>`;
  }).join("")}</row>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${rows}</sheetData></worksheet>`;
}
function construirXlsx() {
  const clientes = ordenarPorNombre(state.clientes.map((c) => ({ ...c, calc: calcCliente(c) })));
  const hClientes = [["Cliente", "Teléfono", "Fecha del préstamo", "Monto prestado", "Valor cuota", "N° cuotas", "Cuotas pagadas", "Cuotas pendientes", "Total a pagar", "Capital pagado", "Saldo pendiente", "Intereses pagados aparte", "Próximo pago", "Estado", "Días de atraso"]];
  clientes.forEach((c) => hClientes.push([c.nombre, c.telefono || "", c.fechaInicio ? { f: c.fechaInicio } : "", { m: c.montoPrestado }, { m: c.valorCuota }, c.numeroCuotas, c.calc.cuotasPagadas, c.calc.cuotasPendientes, { m: c.calc.totalPagar }, { m: c.calc.capitalPagado }, { m: Math.max(c.calc.capitalAdeudado, 0) }, { m: c.calc.interesPagado }, c.proximaFechaPago ? { f: c.proximaFechaPago } : "", c.calc.estado === "ATRASADO" ? "Atrasado" : (c.calc.cuotasPendientes === 0 || c.calc.capitalAdeudado <= 0 ? "Pagado" : "Al día"), c.calc.diasAtraso]));
  const hPagos = [["Cliente", "Fecha", "Tipo de pago", "Monto"]];
  const pagos = [];
  clientes.forEach((c) => {
    todosCapital(c).forEach((p) => pagos.push([c.nombre, p.fecha, "Cuota", p.monto]));
    todosInteres(c).forEach((p) => pagos.push([c.nombre, p.fecha, "Solo interés", p.monto]));
  });
  pagos.sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).forEach((p) => hPagos.push([p[0], { f: p[1] }, p[2], { m: p[3] }]));
  const hCaja = [["Fecha", "Concepto", "Detalle", "Medio de pago", "Ingreso", "Gasto", "Saldo"]];
  let saldo = 0;
  state.movimientos.slice().sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0)).forEach((m) => {
    saldo += m.ingreso - m.gasto;
    hCaja.push([{ f: m.fecha }, m.concepto, m.obs || "", (m.medioPago || "efectivo") === "transferencia" ? "Transferencia" : "Efectivo", { m: m.ingreso }, { m: m.gasto }, { m: saldo }]);
  });
  const hojas = [["Clientes", hClientes, [26, 14, 16, 15, 13, 10, 13, 15, 14, 14, 15, 18, 14, 11, 12]], ["Pagos", hPagos, [26, 13, 14, 14]], ["Caja", hCaja, [13, 14, 30, 15, 14, 14, 14]]];
  const archivos = [
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((h, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${hojas.map((h, i) => `<sheet name="${h[0]}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>` },
    { name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((h, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: "xl/styles.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8D98A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
  ];
  hojas.forEach((h, i) => archivos.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: hojaXml(h[1], h[2]) }));
  return zipStore(archivos);
}
function exportExcel() {
  const blob = construirXlsx();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `negocio-prestamos-${hoyISO()}.xlsx`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------- Simulador de préstamos ----------
// Misma fórmula que usa la app: cuota = capital / N° de cuotas + interés fijo por período
// (interés por período = monto × tasa %).
function sumarDias(iso, dias) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + dias);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function sumarMes(iso, meses) {
  const d = new Date(iso + "T00:00:00");
  const dia = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + meses);
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(dia, ultimo));
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function fechaCuotaSim(primera, i, freq) {
  if (freq === "semanal") return sumarDias(primera, 7 * i);
  if (freq === "mensual") return sumarMes(primera, i);
  // quincenal: de 15 en 15 días
  return sumarDias(primera, 15 * i);
}
function setSim(k, v) { ui.sim[k] = v; render(); }
function calcSim() {
  const s = ui.sim;
  const monto = Number(String(s.monto).replace(/[^\d]/g, "")) || 0;
  const tasa = Number(String(s.tasa).replace(/[^\d.]/g, "")) || 0;
  const n = Math.max(1, Math.min(120, Number(String(s.n).replace(/[^\d]/g, "")) || 0));
  if (!monto || !String(s.n).trim()) return null;
  const interesPeriodo = Math.round(monto * tasa / 100);
  const capitalCuota = Math.round(monto / n);
  const cuota = capitalCuota + interesPeriodo;
  const total = cuota * n;
  const primera = s.primera || sumarDias(hoyISO(), s.freq === "semanal" ? 7 : s.freq === "mensual" ? 30 : 15);
  const filas = [];
  let pendiente = total;
  for (let i = 0; i < n; i++) { pendiente -= cuota; filas.push({ n: i + 1, fecha: fechaCuotaSim(primera, i, s.freq), cuota, pendiente: Math.max(pendiente, 0) }); }
  return { monto, tasa, n, interesPeriodo, cuota, total, ganancia: total - monto, primera, filas };
}
function usarSimulacion() {
  const r = calcSim();
  if (!r) return;
  const periodoTxt = ui.sim.freq === "semanal" ? "Semanal" : ui.sim.freq === "mensual" ? "Mensual" : "15 y 30";
  ui.prefill = { monto: r.monto, cuota: r.cuota, interes: r.interesPeriodo, tasa: r.tasa, periodo: periodoTxt, n: r.n, proxima: r.primera };
  ui.tab = "dashboard"; ui.showAddCliente = true; render();
  window.scrollTo(0, document.body.scrollHeight);
}
function renderSimulador() {
  const s = ui.sim;
  const r = calcSim();
  const lbl = (t) => `<div style="font-size:12px;font-weight:600;color:${C.muted};margin-bottom:4px;">${t}</div>`;
  const selStyle = `width:100%;box-sizing:border-box;background:${C.surface2};border:1.5px solid ${C.border};border-radius:12px;color:${C.text};padding:10px 12px;font-size:14px;font-family:inherit;`;
  let html = card(`
    <div style="font-size:12.5px;color:${C.muted};margin-bottom:16px;">Nada se guarda hasta que registres el préstamo.</div>
    <div style="display:flex;flex-direction:column;gap:12px;">
      <div>${lbl("Monto a prestar")}${inputHtml("f-sim-monto", "Ej. 500000", 'inputmode="numeric" value="' + esc(s.monto) + '" oninput="setSim(\'monto\', this.value)"')}</div>
      <div style="display:flex;gap:10px;">
        <div style="flex:1;">${lbl("Interés por período (%)")}${inputHtml("f-sim-tasa", "10", 'inputmode="decimal" value="' + esc(s.tasa) + '" oninput="setSim(\'tasa\', this.value)"')}</div>
        <div style="flex:1;">${lbl("N° de cuotas")}${inputHtml("f-sim-n", "4", 'inputmode="numeric" value="' + esc(s.n) + '" oninput="setSim(\'n\', this.value)"')}</div>
      </div>
      <div style="display:flex;gap:10px;">
        <div style="flex:1;">${lbl("Cada cuánto paga")}<select id="f-sim-freq" onchange="setSim('freq', this.value)" style="${selStyle}">
          <option value="semanal" ${s.freq === "semanal" ? "selected" : ""}>Semanal</option>
          <option value="quincenal" ${s.freq === "quincenal" ? "selected" : ""}>Quincenal</option>
          <option value="mensual" ${s.freq === "mensual" ? "selected" : ""}>Mensual</option>
        </select></div>
        <div style="flex:1;">${lbl("Primera cuota")}${inputHtml("f-sim-primera", "", 'type="date" value="' + esc(s.primera) + '" oninput="setSim(\'primera\', this.value)"')}</div>
      </div>
    </div>`, "margin-bottom:20px;");

  if (!r) { html += `<div style="color:${C.dMuted};font-size:13px;">Escribe el monto y el número de cuotas para ver el resultado.</div>`; return html; }

  html += card(`
    <div style="font-size:14px;font-weight:700;color:${C.text};margin-bottom:18px;">Resultado</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px 20px;">
      ${stat("Valor de cada cuota", cop(r.cuota), C.green)}
      ${stat("Total a recibir", cop(r.total))}
      ${stat("Interés por período", cop(r.interesPeriodo), C.gold)}
      ${stat("Tu ganancia", cop(r.ganancia), C.green)}
    </div>
    <div style="margin-top:14px;font-size:12px;color:${C.muted};">Prestas ${cop(r.monto)} y recibes ${cop(r.total)} en ${r.n} cuota${r.n === 1 ? "" : "s"}.</div>`, "margin-bottom:20px;");

  html += `${seccion("Calendario de pagos")}
    <div style="background:${C.surface};border-radius:18px;overflow:hidden;margin-bottom:14px;">
    <div style="display:grid;grid-template-columns:.4fr 1fr 1fr 1fr;padding:11px 12px;font-size:12px;font-weight:600;color:${C.muted};border-bottom:1px solid ${C.border};"><div>Cuota</div><div>Fecha</div><div>Valor</div><div>Pendiente</div></div>
    ${r.filas.map((f) => `<div style="display:grid;grid-template-columns:.4fr 1fr 1fr 1fr;padding:10px 12px;font-size:12.5px;border-bottom:1px solid ${C.surface2};"><div style="color:${C.muted};font-weight:700;">${f.n}</div><div>${fechaCorta(f.fecha)}</div><div style="font-variant-numeric:tabular-nums;color:${C.green};">${cop(f.cuota)}</div><div style="font-variant-numeric:tabular-nums;">${cop(f.pendiente)}</div></div>`).join("")}
    </div>`;
  html += primaryBtn("Registrar este préstamo", "usarSimulacion()").replace("padding:10px 18px", "padding:12px 18px;width:100%");
  return html;
}

// ---------- Papelera (deshacer borrados) ----------
// Guarda lo último borrado por 8 segundos para poder restaurarlo. Se
// pierde si recargas la página, pero cubre el caso más común: "me
// equivoqué de botón".
let papelera = null;
let papeleraTimer = null;
function guardarPapelera(tipo, payload, mensaje) {
  papelera = { tipo, payload, mensaje };
  clearTimeout(papeleraTimer);
  papeleraTimer = setTimeout(() => { papelera = null; render(); }, 8000);
}
function deshacerBorrado() {
  if (!papelera) return;
  const { tipo, payload } = papelera;
  if (tipo === "cliente") {
    state.clientes.push(payload.cliente);
    state.movimientos.push(...payload.movimientos);
  } else if (tipo === "pagoCap") {
    const cl = state.clientes.find((c) => c.id === payload.clienteId);
    if (cl) cl.cuotasCapital.push(payload.pago);
    if (payload.mov) state.movimientos.push(payload.mov);
  } else if (tipo === "pagoCapGrupo") {
    const cl = state.clientes.find((c) => c.id === payload.clienteId);
    if (cl) { cl.cuotasCapital.push(...payload.pagos); sincronizarProxima(cl); }
    state.movimientos.push(...payload.movs);
  } else if (tipo === "pagoInt") {
    const cl = state.clientes.find((c) => c.id === payload.clienteId);
    if (cl) { cl.cuotasInteres.push(payload.pago); if (payload.pago.refCuota && !payload.pago.periodo) cl.periodosCorridos = (cl.periodosCorridos || 0) + 1; sincronizarProxima(cl); }
    if (payload.mov) state.movimientos.push(payload.mov);
  } else if (tipo === "pagoIntGrupo") {
    const cl = state.clientes.find((c) => c.id === payload.clienteId);
    if (cl) {
      cl.cuotasInteres.push(...payload.pagos);
      payload.pagos.forEach((p) => { if (p.refCuota && !p.periodo) cl.periodosCorridos = (cl.periodosCorridos || 0) + 1; });
      sincronizarProxima(cl);
    }
    state.movimientos.push(...payload.movs);
  } else if (tipo === "movimiento") {
    state.movimientos.push(payload.mov);
  } else if (tipo === "cuadre") {
    state.cierres.push(payload.c);
  } else if (tipo === "cuadreNuevo") {
    state.cierres = state.cierres.filter((x) => x.id !== payload.id);
  } else if (tipo === "cierre") {
    state.movimientos = state.movimientos.filter((m) => !payload.nuevosIds.includes(m.id));
    state.movimientos.push(...payload.borrados);
  }
  clearTimeout(papeleraTimer);
  papelera = null;
  save(); render();
}
function renderPapelera() {
  if (!papelera) return "";
  return `<div style="position:fixed;left:50%;bottom:86px;transform:translateX(-50%);background:${C.surface};border-radius:999px;padding:8px 8px 8px 18px;display:flex;align-items:center;gap:14px;box-shadow:0 4px 18px rgba(0,0,0,.4);z-index:50;max-width:90vw;">
    <span style="font-size:12.5px;color:${C.text};">${esc(papelera.mensaje)}</span>
    <button onclick="deshacerBorrado()" style="background:${C.gold};color:${C.bg};border:none;border-radius:999px;padding:8px 16px;font-weight:700;font-size:12.5px;font-family:inherit;cursor:pointer;white-space:nowrap;">Deshacer</button>
  </div>`;
}

function estadoVacio() { return { clientes: [], movimientos: [], cierres: [], meta: {} }; }
function load() {
  try {
    const raw = localStorage.getItem(CLAVE_ACTIVA);
    if (raw) { state = JSON.parse(raw); }
    else if (MODO_DEMO) { state = crearSeed(); save(); }   // demo: datos de ejemplo en almacenamiento aparte
    else { state = estadoVacio(); }                        // uso real: empieza vacío
  } catch (e) { state = MODO_DEMO ? crearSeed() : estadoVacio(); }
  // Protección: si faltan listas (datos viejos o dañados), se crean vacías
  if (!state || typeof state !== "object") state = estadoVacio();
  if (!Array.isArray(state.clientes)) state.clientes = [];
  if (!Array.isArray(state.movimientos)) state.movimientos = [];
  if (!Array.isArray(state.cierres)) state.cierres = [];
  if (!state.meta || typeof state.meta !== "object") state.meta = {};
  if (state.clientes.length) ui.selectedCliente = state.clientes[0].id;
}
function save() {
  try { localStorage.setItem(CLAVE_ACTIVA, JSON.stringify(state)); } catch (e) { /* ignore */ }
}

// ---------- Calendario de cuotas (se calcula solo, no se guarda) ----------
// Cada préstamo tiene N cuotas con fecha de vencimiento. Las fechas salen del
// "Periodo de pago" (ej. "6 y 21" = días 6 y 21 de cada mes; "15 y 30" = quincenal).
// Si el periodo no trae números, se usa cada 15 días desde la fecha del préstamo.
// Los pagos se aplican SIEMPRE a la cuota más antigua que falte: se suma todo lo
// pagado a capital y se reparte en orden (por eso no hace falta migrar datos viejos).
function pad2(n) { return String(n).padStart(2, "0"); }
function dm(iso) { if (!iso) return ""; const [, m, d] = iso.split("-"); return d + "/" + m; }
function diasEntreISO(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }
function diasDePeriodo(txt) {
  const m = String(txt || "").match(/\d{1,2}/g) || [];
  return [...new Set(m.map(Number).filter((d) => d >= 1 && d <= 31))].sort((a, b) => a - b);
}
// Fecha del primer pago escrita por el usuario (solo vale si es después del préstamo).
function primerPagoEscrito(cl) {
  const f = cl.primerPago || "";
  return /^\d{4}-\d{2}-\d{2}$/.test(f) && f > cl.fechaInicio ? f : "";
}
// Secuencia base de fechas según el "Periodo de pago" (sin saltar ninguna)
function secuenciaFechas(cl, count) {
  const out = [];
  if (!cl.fechaInicio || count < 1) return out;
  const dias = diasDePeriodo(cl.periodoPago);
  // "Primer pago" escrito a mano: la tabla arranca ahí y sigue con el período desde esa fecha.
  const primero = primerPagoEscrito(cl);
  const desde = primero || cl.fechaInicio;
  if (primero) out.push(primero);
  if (!dias.length) {
    for (let i = 1; out.length < count; i++) out.push(sumarDias(desde, 15 * i));
    return out;
  }
  let [y, m] = desde.split("-").map(Number);
  let guard = 0;
  while (out.length < count && guard++ < 1200) {
    const ult = new Date(y, m, 0).getDate();
    for (const d of dias) {
      const iso = y + "-" + pad2(m) + "-" + pad2(Math.min(d, ult));
      if (iso > desde && out.length < count && out[out.length - 1] !== iso) out.push(iso);
    }
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}
// Períodos en los que se pagó SOLO el interés (no llevan número de cuota).
// Cada pago de interés guarda "periodo" (la fecha que cubre). Los pagos viejos
// (sin "periodo") usan periodosCorridos: los primeros N períodos del calendario.
function periodosCubiertos(cl) {
  const mapa = new Map();
  const sumar = (fecha, monto) => mapa.set(fecha, (mapa.get(fecha) || 0) + (monto || 0));
  const viejos = cl.cuotasInteres.filter((p) => p.refCuota && !p.periodo).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  secuenciaFechas(cl, cl.periodosCorridos || 0).forEach((f, i) => sumar(f, viejos[i] ? viejos[i].monto : 0));
  cl.cuotasInteres.filter((p) => p.periodo).forEach((p) => sumar(p.periodo, p.monto));
  return [...mapa.entries()].map(([fecha, interes]) => ({ fecha, interes })).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}
// Préstamo de 1 sola cuota y sin interés por período: la fecha se maneja a mano ("Próxima fecha pago")
// y manda sobre el calendario. Así la tabla de cuotas siempre coincide con esa fecha.
function fechaManual(cl) {
  if (moraAutomatica(cl) || (cl.numeroCuotas || 1) > 1) return "";
  return /^\d{4}-\d{2}-\d{2}$/.test(cl.proximaFechaPago || "") ? cl.proximaFechaPago : "";
}
// Préstamo de 1 cuota sin interés por período: "Próxima fecha pago" se escribe a mano y manda.
function fechaManualEditable(cl) { return !moraAutomatica(cl) && (cl.numeroCuotas || 1) <= 1; }
// Resto de préstamos: el "Primer pago" se puede corregir mientras no haya pagos registrados
// (aunque ya se haya generado interés por una fecha mal puesta).
function primerPagoEditable(cl) {
  if (fechaManualEditable(cl)) return false;
  return !(cl.cuotasCapital || []).length && !(cl.cuotasInteres || []).length && !cl.periodosCorridos;
}
function fechaEditable(cl) { return fechaManualEditable(cl) || primerPagoEditable(cl); }
// Fecha que muestra el formulario de edición.
function fechaDelFormulario(cl) {
  return primerPagoEditable(cl) ? (secuenciaFechas(cl, 1)[0] || "") : (cl.proximaFechaPago || "");
}
// Fechas BASE de las cuotas (sin correr por atrasos): solo salta los períodos donde se pagó interés.
function fechasCuotasBase(cl) {
  const man = fechaManual(cl);
  if (man) return [man];
  const cub = new Set(periodosCubiertos(cl).map((x) => x.fecha));
  const n = Math.max(1, cl.numeroCuotas || 1);
  return secuenciaFechas(cl, n + cub.size).filter((f) => !cub.has(f)).slice(0, n);
}
// ---------- Mora automática ----------
// Regla: cada fecha de pago que vence sin que se pague la cuota genera el interés de esa
// fecha ("Int." pendiente) y la cuota se corre a la fecha siguiente (conserva su número).
// Solo aplica si el préstamo tiene "interés por período" (> 0).
// - cl.moraFechas: fechas en que ya se generó interés (se guardan para que, si el cliente
//   paga tarde, el interés NO desaparezca solo: tú decides si lo cobras o no).
// - cl.interesesAnulados: fechas donde decidiste NO cobrar el interés ("pagó con atraso").
//   Ahí la cuota vuelve a su fecha original y queda anotado.
function moraAutomatica(cl) { return (cl.interes || 0) > 0 && (cl.valorCuota || 0) > 0; }
function planPrestamo(cl) {
  const hoy = hoyISO();
  const n = Math.max(1, cl.numeroCuotas || 1);
  const v = cl.valorCuota || 0;
  const interes = cl.interes || 0;
  const auto = moraAutomatica(cl);
  const corridas = periodosCubiertos(cl).map((x) => ({ tipo: "int", fecha: x.fecha, interes: x.interes }));
  const cubiertas = new Set(corridas.map((x) => x.fecha));
  const vigentes = anuladosVigentes(cl);
  const anuladas = new Set(vigentes.map((a) => a.fecha));
  // Fechas perdonadas en las que no se pagó cuota: se saltan y la cuota pasa a la siguiente.
  const saltadas = new Set(vigentes.filter((a) => a.salta && (cl.cuotasCapital || []).some((x) => x.fecha > a.fecha)).map((a) => a.fecha));
  const guardadas = new Set(cl.moraFechas || []);
  const pagos = cl.cuotasCapital || [];
  const capTotal = pagos.reduce((t, x) => t + (x.monto || 0), 0);
  const capHasta = (d) => pagos.reduce((t, x) => (x.fecha <= d ? t + (x.monto || 0) : t), 0);
  let fechas = [], pendientes = [], nuevas = [];
  let tam = n + cubiertas.size + 24;
  for (let intento = 0; intento < 8; intento++) {
    fechas = []; pendientes = []; nuevas = [];
    for (const d of secuenciaFechas(cl, tam)) {
      if (fechas.length >= n) break;
      if (cubiertas.has(d) || (auto && saltadas.has(d))) continue;
      let esInt = false;
      if (auto && d < hoy && !anuladas.has(d)) {
        const meta = v * (fechas.length + 1) - 0.5;
        if (guardadas.has(d)) esInt = capHasta(d) < meta;          // sigue pendiente aunque el pago llegue tarde
        else if (capTotal < meta) { esInt = true; nuevas.push(d); } // venció sin pago: se genera el interés
      }
      if (esInt) pendientes.push({ tipo: "intpend", fecha: d, interes, diasAtraso: diasEntreISO(d, hoy) });
      else fechas.push(d);
    }
    if (fechas.length >= n) break;
    tam *= 2;
  }
  const manual = fechaManual(cl);
  if (manual) fechas = [manual];
  let resto = capTotal;
  const filas = fechas.map((fecha, i) => {
    const abono = v > 0 ? Math.min(v, Math.max(resto, 0)) : 0;
    resto -= abono;
    const saldo = Math.max(v - abono, 0);
    const completa = v > 0 && saldo <= 0;
    const vencida = !completa && fecha < hoy;
    return { tipo: "cuota", n: i + 1, fecha, abono, saldo, completa, parcial: !completa && abono > 0, vencida, diasAtraso: vencida ? diasEntreISO(fecha, hoy) : 0, tardio: anuladas.has(fecha) };
  });
  const porFecha = (a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
  const mezcla = [...filas, ...corridas, ...pendientes].sort(porFecha);
  return { filas, corridas, pendientes, nuevas, mezcla, aFavor: Math.max(resto, 0), auto };
}
// Intereses no cobrados que siguen valiendo: si se borra el pago que los perdonó, vuelven a cobrarse.
function anuladosVigentes(cl) {
  const grupos = new Set((cl.cuotasCapital || []).map((p) => p.grupoId || p.id));
  return (cl.interesesAnulados || []).filter((a) => a && (!a.grupo || grupos.has(a.grupo)));
}
// Se decide una sola vez por fecha perdonada: si quedó sin cuota pagada, se salta.
function marcarSaltos(cl) {
  if (!cl || !moraAutomatica(cl)) return false;
  const nuevos = anuladosVigentes(cl).filter((a) => a.salta === undefined);
  if (!nuevos.length) return false;
  const filas = planPrestamo(cl).filas;
  nuevos.forEach((a) => {
    const f = filas.find((x) => x.fecha === a.fecha);
    a.salta = !!f && !f.completa && (cl.cuotasCapital || []).some((x) => x.fecha > a.fecha);
  });
  return true;
}
// Fechas de las cuotas reales (ya corridas si hubo intereses pendientes)
function fechasCuotas(cl) { return planPrestamo(cl).filas.map((f) => f.fecha); }
function calendarioCuotas(cl) { return planPrestamo(cl); }
// Simula a qué cuotas iría un pago (sin guardarlo todavía).
function aplicacionPago(cl, monto) {
  const cal = calendarioCuotas(cl);
  let resto = monto;
  const partes = [];
  for (const f of cal.filas) {
    if (f.completa) continue;
    if (resto <= 0) break;
    const aplica = Math.min(resto, f.saldo);
    resto -= aplica;
    partes.push({ n: f.n, fecha: f.fecha, aplica, completa: aplica >= f.saldo, vencida: f.vencida });
  }
  return { partes, sobrante: resto };
}
function textoAplicacion(ap) {
  const t = ap.partes.map((x) => (x.completa ? "cuota " : "abono a cuota ") + dm(x.fecha));
  if (ap.sobrante > 0) t.push(ap.partes.length ? "sobra " + cop(ap.sobrante) + " a favor" : "abono extra");
  return t.join(" + ");
}
function detalleCaja(ap) {
  const t = ap.partes.map((x) => (x.completa ? "cuota " : "abono cuota ") + dm(x.fecha));
  if (ap.sobrante > 0 && !t.length) t.push("abono extra");
  return t.join(" + ");
}
// Deja "Próxima fecha de pago" apuntando a la primera cuota que falta.
// (Préstamos de 1 sola cuota SIN interés por período no se tocan: ahí la fecha se maneja a mano.)
function sincronizarProxima(cl) {
  if (!cl) return;
  if ((cl.numeroCuotas || 1) <= 1 && !moraAutomatica(cl)) return;
  const sig = calendarioCuotas(cl).filas.find((f) => !f.completa);
  if (sig) cl.proximaFechaPago = sig.fecha;
}
// Guarda las fechas donde acaba de generarse interés por no pagar (para que no se pierdan).
function sincronizarMora(cl) {
  if (!cl || !moraAutomatica(cl)) return false;
  const nuevas = planPrestamo(cl).nuevas;
  if (!nuevas.length) return false;
  cl.moraFechas = [...new Set([...(cl.moraFechas || []), ...nuevas])].sort();
  return true;
}
// Se ejecuta al dibujar la pantalla: así el día que vence una fecha, el interés aparece solo.
function sincronizarTodo() {
  if (!state || !Array.isArray(state.clientes)) return;
  let cambio = false;
  state.clientes.forEach((cl) => {
    if (!cl || !Array.isArray(cl.cuotasCapital) || !Array.isArray(cl.cuotasInteres)) return;
    if (marcarSaltos(cl)) cambio = true;
    if (sincronizarMora(cl)) cambio = true;
    const antes = cl.proximaFechaPago;
    sincronizarProxima(cl);
    if (cl.proximaFechaPago !== antes) cambio = true;
  });
  if (cambio) save();
}
function numDe(id) { const el = document.getElementById(id); return Number(((el && el.value) || "").replace(/[^\d]/g, "")) || 0; }

// ---------- Intereses por mora (fechas extra después de la última cuota) ----------
// Devuelve un array de { fecha, monto } con los períodos de interés que se
// generaron DESPUÉS de la última cuota del préstamo y hasta hoy, siempre que
// el cliente todavía tenga capital adeudado.
function interesesMoraAntigua(cl) {
  if (!cl.fechaInicio || !cl.numeroCuotas || cl.numeroCuotas < 1) return [];
  const hoy = hoyISO();
  const fechas = fechasCuotasBase(cl);
  const ultimaFecha = fechas[fechas.length - 1];
  if (!ultimaFecha) return [];
  // Solo aplica si ya pasó la fecha de la última cuota
  if (ultimaFecha >= hoy) return [];
  // Solo aplica si aún hay capital adeudado
  const capitalPagado = cl.cuotasCapital.reduce((s, c) => s + c.monto, 0);
  const totalPagar = (cl.valorCuota || 0) * cl.numeroCuotas;
  if (capitalPagado >= totalPagar) return [];
  // Generar fechas extra siguiendo el mismo patrón de períodos
  const dias = diasDePeriodo(cl.periodoPago);
  if (!dias.length) return [];
  const extra = [];
  let [y, m] = ultimaFecha.split("-").map(Number);
  let guard = 0;
  while (guard++ < 600) {
    // Avanzar al siguiente mes para empezar a generar después de ultimaFecha
    m++; if (m > 12) { m = 1; y++; }
    const ult = new Date(y, m, 0).getDate();
    for (const d of dias) {
      const iso = y + "-" + pad2(m) + "-" + pad2(Math.min(d, ult));
      if (iso <= ultimaFecha) continue;
      if (iso > hoy) return extra;
      extra.push({ fecha: iso, monto: cl.interes || 0 });
    }
  }
  return extra;
}

// Intereses pendientes: en préstamos con interés por período salen del calendario;
// en los demás se usa la regla de antes (solo después de la última cuota).
function interesesMora(cl) {
  if (moraAutomatica(cl)) return planPrestamo(cl).pendientes.map((x) => ({ fecha: x.fecha, monto: x.interes }));
  return interesesMoraAntigua(cl);
}

// ---------- 4. Cálculos ----------
function calcCliente(cl) {
  const totalPagar = cl.valorCuota * cl.numeroCuotas;
  const capitalPagado = cl.cuotasCapital.reduce((s, c) => s + c.monto, 0);
  const capitalAdeudado = totalPagar - capitalPagado;
  const interesPagado = todosInteres(cl).reduce((s, c) => s + c.monto, 0);
  const cuotasPagadas = Math.min(cl.numeroCuotas, cl.valorCuota > 0 ? Math.floor(capitalPagado / cl.valorCuota + 1e-9) : cl.cuotasCapital.length);
  const cuotasPendientes = cl.numeroCuotas - cuotasPagadas;
  let diasAtraso = 0, estado = "AL DIA", diasRestantes = null;
  let interesPendiente = 0, fechasPendientes = [];
  const plan = calendarioCuotas(cl);
  if (plan.auto) {
    // Con interés por período: se atrasa quien tiene interés pendiente (o una cuota vencida sin cobrar interés).
    fechasPendientes = plan.pendientes.map((x) => x.fecha);
    interesPendiente = plan.pendientes.reduce((s, x) => s + (x.interes || 0), 0);
    const atrasadas = [...fechasPendientes, ...plan.filas.filter((f) => f.vencida).map((f) => f.fecha)].sort();
    if (atrasadas.length) { estado = "ATRASADO"; diasAtraso = diasEntreISO(atrasadas[0], hoyISO()); }
    else {
      const sig = plan.filas.find((f) => !f.completa);
      if (sig) diasRestantes = diasEntreISO(hoyISO(), sig.fecha);   // 0 = hoy, 1 = mañana, etc.
    }
  } else {
    const hoy = new Date(hoyISO());
    const proxima = cl.proximaFechaPago ? new Date(cl.proximaFechaPago) : null;
    if (proxima) {
      const diff = Math.round((hoy - proxima) / 86400000);
      if (diff > 0) { estado = "ATRASADO"; diasAtraso = diff; }
      else { diasRestantes = -diff; }
    }
  }
  // "En riesgo": lleva un mes o más sin pagar nada de esa cuenta.
  const enRiesgo = estado === "ATRASADO" && diasAtraso >= 30;
  let interesMoraPendiente = interesPendiente;
  if (!plan.auto) {
    const mora = interesesMora(cl);
    interesMoraPendiente = mora.reduce((s, x) => s + x.monto, 0) - cl.cuotasInteres.filter((p) => mora.some((x) => x.fecha === p.fecha)).reduce((s, p) => s + p.monto, 0);
  }
  return { totalPagar, capitalPagado, capitalAdeudado, interesPagado, cuotasPagadas, cuotasPendientes, estado, diasAtraso, diasRestantes, enRiesgo, interesMoraPendiente, interesPendiente, fechasPendientes };
}

// ---------- 5. Acciones ----------
function setTab(t) { ui.tab = t; ui.showAddCliente = false; ui.showAddMov = false; render(); }
function selectCliente(id) { ui.selectedCliente = id; ui.filaAbierta = null; ui.editPrestamo = false; ui.showAddPagoCap = false; ui.showAddPagoInt = false; ui.editPagoCapId = null; ui.editPagoIntId = null; render(); }
function toggleAddCliente() { ui.showAddCliente = !ui.showAddCliente; if (!ui.showAddCliente) ui.prefill = null; render(); if (ui.showAddCliente) setTimeout(() => { const el = document.getElementById("f-cl-nombre"); if (el) el.scrollIntoView({ block: "center" }); }, 50); }
function toggleEditPrestamo() { ui.editPrestamo = !ui.editPrestamo; render(); }
function toggleAddPagoCap() { ui.showAddPagoCap = !ui.showAddPagoCap; render(); }
function toggleAddPagoInt() { ui.showAddPagoInt = !ui.showAddPagoInt; render(); }
function toggleAddMov() { ui.showAddMov = !ui.showAddMov; render(); }
function toggleEditMov(id) { ui.editMovId = ui.editMovId === id ? null : id; render(); }
function setFiltroMes(val) { ui.filtroMes = val; render(); }
function mesLabel(key) {
  const meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const [y, m] = key.split("-");
  return meses[parseInt(m, 10) - 1] + " " + y;
}

// Reparte lo que se entregó entre efectivo y transferencia. Si solo escribes una de las dos, la otra se completa sola.
function repartirSalida(monto, efe, tra) {
  if (!efe && !tra) return { efe: monto, tra: 0, ok: true };
  if (efe && !tra && efe < monto) tra = monto - efe;
  else if (tra && !efe && tra < monto) efe = monto - tra;
  return { efe, tra, ok: efe + tra === monto };
}
// Crea en Caja la(s) salida(s) del préstamo (una por medio) y las liga al cliente.
function crearSalidaPrestamo(cl, efe, tra) {
  const ids = [];
  [["efectivo", efe], ["transferencia", tra]].forEach(([medioPago, m]) => {
    if (!m) return;
    const id = uid();
    ids.push(id);
    state.movimientos.push({ id, fecha: cl.fechaInicio, concepto: "PRESTAMO", gasto: m, ingreso: 0, obs: cl.nombre, medioPago });
  });
  cl.movId = ids[0];
  if (ids[1]) cl.movId2 = ids[1]; else delete cl.movId2;
}
function submitAddCliente() {
  const nombre = document.getElementById("f-cl-nombre").value.trim();
  const telefono = document.getElementById("f-cl-tel").value.trim();
  const fechaInicio = document.getElementById("f-cl-fecha").value || hoyISO();
  const monto = Number(document.getElementById("f-cl-monto").value.replace(/[^\d]/g, "")) || 0;
  const cuota = Number(document.getElementById("f-cl-cuota").value.replace(/[^\d]/g, "")) || 0;
  const interes = Number(document.getElementById("f-cl-interes").value.replace(/[^\d]/g, "")) || 0;
  const tasa = Number(document.getElementById("f-cl-tasa").value.replace(/[^\d.]/g, "")) || 0;
  const periodo = document.getElementById("f-cl-periodo").value.trim();
  const nCuotas = Number(document.getElementById("f-cl-ncuotas").value.replace(/[^\d]/g, "")) || 1;
  const proxima = document.getElementById("f-cl-proxima").value || fechaInicio;
  if (!nombre || !monto) return;
  const sal = repartirSalida(monto, numDe("f-cl-efe"), numDe("f-cl-tra"));
  if (!sal.ok) { alert("Efectivo + transferencia debe sumar " + cop(monto) + " (el monto prestado)."); return; }
  // movId liga este préstamo con su movimiento de salida en Caja, para
  // poder editarlo/borrarlo junto con el cliente más adelante.
  const nuevo = { id: uid(), nombre, telefono, fechaInicio, montoPrestado: monto, valorCuota: cuota || monto, interes, tasaInteres: tasa, periodoPago: periodo, numeroCuotas: nCuotas, proximaFechaPago: proxima, cuotasCapital: [], cuotasInteres: [] };
  if (proxima > fechaInicio) nuevo.primerPago = proxima;
  sincronizarProxima(nuevo);
  state.clientes.push(nuevo);
  crearSalidaPrestamo(nuevo, sal.efe, sal.tra);
  save();
  ui.selectedCliente = nuevo.id; ui.showAddCliente = false; ui.prefill = null; ui.tab = "clientes";
  render();
}

function removeCliente(id) {
  const cl = state.clientes.find((c) => c.id === id);
  if (!cl) return;
  if (!confirm(`¿Eliminar el préstamo de "${cl.nombre}" y todo su historial de pagos? Esta acción no se puede deshacer. También se borrarán sus movimientos en Caja.`)) return;
  // Se borran también los movimientos de Caja ligados a este cliente
  // (el préstamo original y cada pago), porque se está eliminando todo
  // su historial.
  const idsMov = new Set([cl.movId, cl.movId2, ...anteriores(cl).flatMap((a) => [...a.movIds, a.datos.movId, a.datos.movId2]), ...todosCapital(cl).map((p) => p.movId), ...todosInteres(cl).map((p) => p.movId)].filter(Boolean));
  const movsBorrados = state.movimientos.filter((m) => idsMov.has(m.id));
  state.movimientos = state.movimientos.filter((m) => !idsMov.has(m.id));
  state.clientes = state.clientes.filter((c) => c.id !== id);
  if (ui.selectedCliente === id) ui.selectedCliente = state.clientes.length ? state.clientes[0].id : null;
  guardarPapelera("cliente", { cliente: cl, movimientos: movsBorrados }, `Préstamo de "${cl.nombre}" eliminado.`);
  save(); render();
}

// Cuando un cliente ya pagó todas sus cuotas, se puede marcar el préstamo
// como cancelado: esto lo saca de la lista de clientes activos porque ya
// no debe nada. No borra el historial de movimientos en Caja: ese dinero
// ya entró y debe seguir apareciendo en la caja.
function cancelarCliente(id) {
  const cl = state.clientes.find((c) => c.id === id);
  if (!cl) return;
  if (!confirm(`"${cl.nombre}" ya pagó todo lo que debía. ¿Marcar el préstamo como cancelado y quitarlo de la lista de clientes?`)) return;
  state.clientes = state.clientes.filter((c) => c.id !== id);
  if (ui.selectedCliente === id) ui.selectedCliente = state.clientes.length ? state.clientes[0].id : null;
  save(); render();
}

function savePrestamo() {
  const cl = state.clientes.find((c) => c.id === ui.selectedCliente);
  // Si el préstamo salió en efectivo + transferencia, la suma debe cuadrar con el monto.
  let sal = null;
  if (document.getElementById("f-p-efe")) {
    const montoNuevo = Number(document.getElementById("f-p-monto").value.replace(/[^\d]/g, "")) || 0;
    sal = repartirSalida(montoNuevo, numDe("f-p-efe"), numDe("f-p-tra"));
    if (!sal.ok) { alert("Efectivo + transferencia debe sumar " + cop(montoNuevo) + " (el monto prestado)."); return; }
  }
  // Valores de antes de guardar: sirven para saber qué tipo de fecha mostraba el formulario.
  const modoFecha = fechaManualEditable(cl) ? "manual" : (primerPagoEditable(cl) ? "primero" : "");
  const fechaAntes = fechaDelFormulario(cl);
  const nuevoNombre = document.getElementById("f-p-nombre").value.trim();
  cl.nombre = nuevoNombre || cl.nombre;
  cl.telefono = document.getElementById("f-p-tel").value.trim();
  cl.fechaInicio = document.getElementById("f-p-fecha").value || cl.fechaInicio;
  cl.montoPrestado = Number(document.getElementById("f-p-monto").value.replace(/[^\d]/g, "")) || 0;
  cl.valorCuota = Number(document.getElementById("f-p-cuota").value.replace(/[^\d]/g, "")) || 0;
  cl.interes = Number(document.getElementById("f-p-interes").value.replace(/[^\d]/g, "")) || 0;
  cl.tasaInteres = Number(document.getElementById("f-p-tasa").value.replace(/[^\d.]/g, "")) || 0;
  cl.periodoPago = document.getElementById("f-p-periodo").value.trim();
  cl.numeroCuotas = Number(document.getElementById("f-p-ncuotas").value.replace(/[^\d]/g, "")) || 1;
  // Fecha escrita: en 1 cuota sin interés manda tal cual; en los demás es el primer pago,
  // y solo se puede cambiar mientras no haya pagos.
  const campoProx = document.getElementById("f-p-proxima");
  const escrita = campoProx && !campoProx.disabled ? campoProx.value : "";
  if (modoFecha === "manual") {
    if (escrita) cl.proximaFechaPago = escrita;
  } else if (modoFecha === "primero" && escrita && escrita !== fechaAntes) {
    if (escrita <= cl.fechaInicio) alert("El primer pago debe ser después de la fecha del préstamo.");
    else {
      cl.primerPago = escrita;
      cl.moraFechas = [];            // se borra el interés generado con la fecha equivocada
      cl.interesesAnulados = [];
    }
  }
  // La fecha de arriba se vuelve a copiar de la tabla, para que nunca difieran.
  sincronizarProxima(cl);
  // Si el monto prestado cambió, se refleja también en el movimiento de
  // Caja que se creó cuando se registró el préstamo.
  if (sal) {
    const viejos = new Set([cl.movId, cl.movId2].filter(Boolean));
    state.movimientos = state.movimientos.filter((m) => !viejos.has(m.id));
    crearSalidaPrestamo(cl, sal.efe, sal.tra);
  }
  save(); ui.editPrestamo = false; render();
}

function vistaPagoHtml(cl, efe, tra) {
  const total = efe + tra;
  if (!total) return `<div style="font-size:12.5px;color:${C.muted};">Escribe cuánto paga y por qué medio.</div>`;
  const ap = aplicacionPago(cl, total);
  const pendInt = calendarioCuotas(cl).pendientes || [];
  // Con interés pendiente la fecha de la cuota todavía puede cambiar, por eso se muestra el número.
  const lineas = ap.partes.map((x) => `<div style="display:flex;justify-content:space-between;gap:8px;"><span>${pendInt.length ? "Cuota " + x.n : "Cuota " + dm(x.fecha)}${x.vencida ? " (vencida)" : ""}</span><b style="color:${x.completa ? C.green : C.goldText};">${x.completa ? "queda pagada" : "parcial · " + cop(x.aplica)}</b></div>`).join("");
  const sobra = ap.sobrante > 0 ? `<div style="margin-top:4px;color:${C.goldText};">${ap.partes.length ? "Sobran " + cop(ap.sobrante) + ": " : ""}${ap.partes.length ? "no hay más cuotas pendientes." : "Este préstamo no tiene cuotas pendientes; se guardará como abono extra."}</div>` : "";
  const cubreCuota = ap.partes.length > 0 && ap.partes[0].completa;
  const listaInt = pendInt.map((p) => dm(p.fecha)).join(", ") + " (" + cop(pendInt.reduce((t, p) => t + (p.interes || 0), 0)) + ")";
  // Solo se avisa cuando el pago completa la cuota (ahí los intereses pendientes se dan por no cobrados).
  const avisoInt = pendInt.length && cubreCuota
    ? `<div style="margin-top:6px;color:${C.red};font-size:12px;line-height:1.4;">Interés pendiente del ${esc(listaInt)}: al guardar se da por no cobrado. Para cobrarlo, regístralo antes en «Pagos de interés».</div>`
    : "";
  return `<div style="font-size:12px;font-weight:600;color:${C.muted};margin-bottom:6px;">Total ${cop(total)} · se aplica a:</div><div style="display:flex;flex-direction:column;gap:4px;font-size:13px;">${lineas}</div>${sobra}${avisoInt}`;
}
function actualizarVistaPago() {
  const cl = state.clientes.find((c) => c.id === ui.selectedCliente);
  const el = document.getElementById("pc-preview");
  if (cl && el) el.innerHTML = vistaPagoHtml(cl, numDe("f-pc-efe"), numDe("f-pc-tra"));
}
function submitPagoCap() {
  const cl = state.clientes.find((c) => c.id === ui.selectedCliente);
  if (!cl) return;
  const fecha = document.getElementById("f-pc-fecha").value || hoyISO();
  const efe = numDe("f-pc-efe"), tra = numDe("f-pc-tra");
  const total = efe + tra;
  if (!total) return;
  const adeudado = calcCliente(cl).capitalAdeudado;
  if (total > adeudado && !confirm(`El pago (${cop(total)}) es mayor que lo que debe (${cop(Math.max(adeudado, 0))}). ¿Registrarlo igual?`)) return;
  // Regla: si el pago completa la cuota atrasada, los intereses pendientes se dan por no cobrados
  // (el cliente solo pagó tarde). Quedan anotados en "Intereses no cobrados" con "Volver a cobrar".
  // Si el pago es parcial no se borra nada. Para cobrar el interés, se registra ANTES en "Pagos de interés".
  const grupo = uid();
  const pendientes = calendarioCuotas(cl).pendientes || [];
  if (pendientes.length) {
    const ap0 = aplicacionPago(cl, total);
    if (ap0.partes.length && ap0.partes[0].completa) pendientes.forEach((p) => perdonarInteres(cl, p.fecha, p.interes, grupo));
  }
  guardarPagoCap(cl, fecha, efe, tra, grupo);
}
function guardarPagoCap(cl, fecha, efe, tra, grupo) {
  const total = efe + tra;
  // Se calcula ANTES de guardar, para saber a qué cuotas va.
  const ap = aplicacionPago(cl, total);
  const detalle = detalleCaja(ap);
  const grupoId = grupo || uid();
  [["efectivo", efe], ["transferencia", tra]].forEach(([medioPago, monto]) => {
    if (!monto) return;
    const movId = uid();
    cl.cuotasCapital.push({ id: uid(), grupoId, fecha, monto, movId, medioPago, detalle });
    state.movimientos.push({ id: movId, fecha, concepto: "PAGARON", gasto: 0, ingreso: monto, obs: cl.nombre, medioPago, detalle });
  });
  marcarSaltos(cl);
  sincronizarProxima(cl);
  save(); ui.showAddPagoCap = false;
  const atrasadas = calendarioCuotas(cl).filas.filter((f) => f.vencida).map((f) => dm(f.fecha));
  ui.modalPago = { clienteId: cl.id, resumen: textoAplicacion(ap), atrasadas, interesPend: (calendarioCuotas(cl).pendientes || []).map((f) => dm(f.fecha)) };
  render();
}
function toggleEditPagoCap(gk) { ui.editPagoCapId = ui.editPagoCapId === gk ? null : gk; render(); }
// Un "pago" puede tener varias partes (efectivo + transferencia). Se editan juntas.
function partesPago(cl, gk) { return cl.cuotasCapital.filter((p) => (p.grupoId || p.id) === gk); }
// ---------- Prestar más sobre un préstamo vigente ----------
// Lo anterior (datos y pagos) se guarda en cl.anteriores y el préstamo arranca un
// calendario nuevo con la deuda sumada. En Caja solo sale la plata nueva.
const CAMPOS_TRAMO = ["montoPrestado", "valorCuota", "interes", "tasaInteres", "periodoPago", "numeroCuotas", "fechaInicio", "proximaFechaPago", "primerPago", "periodosCorridos", "moraFechas", "interesesAnulados", "movId", "movId2"];
function anteriores(cl) { return cl.anteriores || []; }
function todosCapital(cl) { return [...anteriores(cl).flatMap((a) => a.cuotasCapital), ...cl.cuotasCapital]; }
function todosInteres(cl) { return [...anteriores(cl).flatMap((a) => a.cuotasInteres), ...cl.cuotasInteres]; }
function toggleAmpliar(id) { ui.ampliar = ui.ampliar === id ? null : id; render(); }
function baseAmpliar(cl, nuevo, sumaInt) {
  const c = calcCliente(cl);
  return Math.max(c.capitalAdeudado, 0) + nuevo + (sumaInt ? (c.interesPendiente || 0) : 0);
}
function actualizarAmpliar(campo) {
  const cl = state.clientes.find((c) => c.id === ui.selectedCliente);
  if (!cl) return;
  const el = (id) => document.getElementById(id);
  if (campo === "cuota" || campo === "interes") el("f-am-" + campo).dataset.manual = "1";
  const base = baseAmpliar(cl, numDe("f-am-monto"), el("f-am-sumaint") && el("f-am-sumaint").value === "si");
  const tasa = Number(el("f-am-tasa").value.replace(",", ".").replace(/[^\d.]/g, "")) || 0;
  const n = Math.max(1, numDe("f-am-n"));
  const intPer = Math.round(base * tasa / 100);
  if (!el("f-am-cuota").dataset.manual) el("f-am-cuota").value = Math.round(base / n) + intPer;
  if (!el("f-am-interes").dataset.manual) el("f-am-interes").value = cl.interes ? (intPer || cl.interes) : 0;
  el("am-resumen").innerHTML = `Deuda nueva: <b>${cop(base)}</b><br>Total a pagar: <b>${cop(numDe("f-am-cuota") * n)}</b> en ${n} cuota${n === 1 ? "" : "s"}`;
}
function renderAmpliar(cl) {
  const c = cl.calc;
  const saldo = Math.max(c.capitalAdeudado, 0);
  const n = Math.max(1, c.cuotasPendientes || 1);
  const tasa = cl.tasaInteres || 0;
  const intPer = Math.round(saldo * tasa / 100);
  const prox = cl.proximaFechaPago > hoyISO() ? cl.proximaFechaPago : "";
  const campo = (t, id, extra) => campoEdit(t, inputHtml(id, "0", extra));
  const fila = (a, b) => `<div style="display:flex;gap:10px;">${a}${b}</div>`;
  const num = (v, k) => 'inputmode="numeric" value="' + v + '"' + (k ? ' oninput="actualizarAmpliar(\'' + k + '\')"' : "");
  return card(`<div style="display:flex;flex-direction:column;gap:10px;">
    <div style="font-weight:700;">Prestar más · hoy debe ${cop(saldo)}</div>
    ${campo("Plata nueva que pide", "f-am-monto", num("", "monto"))}
    ${fila(campo("Entrego en efectivo", "f-am-efe", num("")), campo("Por transferencia", "f-am-tra", num("")))}
    ${c.interesPendiente ? `<div style="font-size:12.5px;color:${C.red};">Tiene ${cop(c.interesPendiente)} de interés pendiente. Si lo va a cobrar aparte, regístrelo antes de prestar más.
      <select id="f-am-sumaint" onchange="actualizarAmpliar('monto')" style="width:100%;padding:10px;border-radius:12px;margin-top:6px;font-family:inherit;">
      <option value="si">Sumarlo a la deuda</option><option value="no">No cobrarlo</option></select></div>` : ""}
    ${fila(campo("Tasa %", "f-am-tasa", 'inputmode="decimal" value="' + tasa + '" oninput="actualizarAmpliar(\'tasa\')"'), campo("N° de cuotas", "f-am-n", num(n, "n")))}
    ${fila(campo("Valor cuota (puede cambiarlo)", "f-am-cuota", num(Math.round(saldo / n) + intPer, "cuota")), campo("Interés por período", "f-am-interes", num(cl.interes ? (intPer || cl.interes) : 0, "interes")))}
    ${fila(campoEdit("Periodo de pago", inputHtml("f-am-periodo", "ej. 15 y 30", 'value="' + esc(cl.periodoPago || "") + '"')), campoEdit("Primer pago", inputHtml("f-am-proxima", "", 'type="date" value="' + prox + '"')))}
    <div id="am-resumen" style="background:${C.greenSoft};border-radius:12px;padding:10px 12px;font-size:13px;">Escriba la plata nueva que pide.</div>
    <div style="display:flex;gap:8px;">${primaryBtn("Guardar", "guardarAmpliar()")}${ghostBtn("Cancelar", "toggleAmpliar('" + cl.id + "')", false)}</div>
  </div>`, "margin-bottom:20px;");
}
function guardarAmpliar() {
  const cl = state.clientes.find((c) => c.id === ui.selectedCliente);
  if (!cl) return;
  const nuevo = numDe("f-am-monto");
  if (!nuevo) { alert("Escriba cuánta plata nueva le va a prestar."); return; }
  const sal = repartirSalida(nuevo, numDe("f-am-efe"), numDe("f-am-tra"));
  if (!sal.ok) { alert("Efectivo + transferencia debe sumar " + cop(nuevo) + "."); return; }
  const n = numDe("f-am-n"), cuota = numDe("f-am-cuota");
  if (!n || !cuota) { alert("Faltan el número de cuotas o el valor de la cuota."); return; }
  const c = calcCliente(cl);
  const sumaEl = document.getElementById("f-am-sumaint");
  const base = baseAmpliar(cl, nuevo, sumaEl && sumaEl.value === "si");
  if (cuota * n < base && !confirm(`Las cuotas suman ${cop(cuota * n)} y la deuda es ${cop(base)}. ¿Guardar así?`)) return;
  const hoy = hoyISO();
  const tasa = Number(document.getElementById("f-am-tasa").value.replace(",", ".").replace(/[^\d.]/g, "")) || 0;
  const periodo = document.getElementById("f-am-periodo").value.trim();
  const proxima = document.getElementById("f-am-proxima").value;
  const interes = numDe("f-am-interes");
  if (n <= 1 && !interes && !proxima) { alert("Escriba la fecha del próximo pago."); return; }
  const datos = {};
  CAMPOS_TRAMO.forEach((k) => { if (cl[k] !== undefined) datos[k] = cl[k]; });
  const movIds = [];
  [["efectivo", sal.efe], ["transferencia", sal.tra]].forEach(([medioPago, m]) => {
    if (!m) return;
    const id = uid();
    movIds.push(id);
    state.movimientos.push({ id, fecha: hoy, concepto: "PRESTAMO", gasto: m, ingreso: 0, obs: cl.nombre, medioPago });
  });
  cl.anteriores = [...anteriores(cl), { fecha: hoy, nuevo, saldo: Math.max(c.capitalAdeudado, 0), movIds, datos, cuotasCapital: cl.cuotasCapital, cuotasInteres: cl.cuotasInteres }];
  CAMPOS_TRAMO.forEach((k) => delete cl[k]);
  Object.assign(cl, { montoPrestado: base, valorCuota: cuota, numeroCuotas: n, interes, tasaInteres: tasa, periodoPago: periodo, fechaInicio: hoy, proximaFechaPago: proxima || hoy, cuotasCapital: [], cuotasInteres: [] });
  if (proxima > hoy) cl.primerPago = proxima;
  sincronizarProxima(cl);
  papelera = null; ui.ampliar = null; ui.filaAbierta = null;
  save(); render();
}
function deshacerAmpliar(id) {
  const cl = state.clientes.find((c) => c.id === id);
  if (!cl || !anteriores(cl).length || cl.cuotasCapital.length || cl.cuotasInteres.length) return;
  const a = cl.anteriores[cl.anteriores.length - 1];
  if (!confirm(`¿Deshacer los ${cop(a.nuevo)} que se prestaron de más el ${dm(a.fecha)}?`)) return;
  state.movimientos = state.movimientos.filter((m) => !a.movIds.includes(m.id));
  CAMPOS_TRAMO.forEach((k) => delete cl[k]);
  Object.assign(cl, a.datos, { cuotasCapital: a.cuotasCapital, cuotasInteres: a.cuotasInteres });
  cl.anteriores.pop();
  ui.filaAbierta = null;
  save(); render();
}
// Pagos hechos antes de prestar más: se ven y se puede corregir cómo pagaron.
function renderAnteriores(cl) {
  if (!anteriores(cl).length) return "";
  const ult = cl.anteriores[cl.anteriores.length - 1];
  let inner = "";
  cl.anteriores.forEach((a) => {
    inner += `<div style="font-size:13px;font-weight:700;margin:6px 0;">${fechaCorta(a.fecha)}: pidió ${cop(a.nuevo)} más (debía ${cop(a.saldo)})</div>`;
    const vistos = new Set();
    a.cuotasCapital.forEach((p) => { const gk = clavePago(p); if (vistos.has(gk)) return; vistos.add(gk); inner += detalleGrupoCap(cl, gk); });
    a.cuotasInteres.forEach((p) => { const gk = clavePago(p); if (vistos.has(gk)) return; vistos.add(gk); inner += detalleGrupoInt(cl, gk); });
  });
  if (!cl.cuotasCapital.length && !cl.cuotasInteres.length) inner += ghostBtn("Deshacer los " + cop(ult.nuevo) + " de más", "deshacerAmpliar('" + cl.id + "')");
  return `${seccion("Antes de prestar más", null, "margin-top:4px;")}${card(inner, "margin-bottom:12px;")}`;
}

// ---------- Corregir un pago (efectivo y/o transferencia) ----------
function buscarGrupo(cl, clave, gk) {
  for (const t of [cl, ...anteriores(cl)]) {
    const partes = t[clave].filter((p) => clavePago(p) === gk);
    if (partes.length) return { tramo: t, partes, viejo: t !== cl };
  }
  return null;
}
function camposReparto(pre, gk, partes) {
  const suma = (m) => partes.filter((p) => (p.medioPago || "efectivo") === m).reduce((t, p) => t + p.monto, 0) || "";
  return `<div style="display:flex;gap:8px;">${campoEdit("En efectivo", inputHtml(pre + "-efe-" + gk, "0", 'inputmode="numeric" value="' + suma("efectivo") + '"'))}${campoEdit("Transferencia", inputHtml(pre + "-tra-" + gk, "0", 'inputmode="numeric" value="' + suma("transferencia") + '"'))}</div>`;
}
function guardarReparto(clId, gk, clave, pre) {
  const cl = state.clientes.find((c) => c.id === clId);
  const g = cl && buscarGrupo(cl, clave, gk);
  if (!g) return;
  const { tramo, partes } = g;
  const efe = numDe(pre + "-efe-" + gk), tra = numDe(pre + "-tra-" + gk);
  const antes = partes.reduce((t, p) => t + p.monto, 0);
  if (!efe && !tra) { alert("Escriba cuánto recibió. Para quitar el pago use la ×."); return; }
  if (g.viejo && efe + tra !== antes) { alert("Este pago es de antes de prestar más: efectivo + transferencia debe sumar " + cop(antes) + "."); return; }
  const fecha = document.getElementById(pre + "-fecha-" + gk).value || partes[0].fecha;
  const elPer = document.getElementById("f-epi-periodo-" + gk);
  const periodo = clave === "cuotasInteres" && elPer ? (elPer.value || undefined) : partes[0].periodo;
  const texto = (lista) => lista.map((p) => cop(p.monto) + " " + medioTexto(p.medioPago).toLowerCase()).join(" + ");
  const movViejo = state.movimientos.find((m) => partes.some((p) => p.movId === m.id));
  const nuevas = [];
  [["efectivo", efe], ["transferencia", tra]].forEach(([medioPago, monto]) => {
    if (!monto) return;
    const p = { ...partes[0], id: uid(), movId: uid(), grupoId: gk, fecha, monto, medioPago, periodo };
    delete p.ajustes;
    if (nuevas.length) delete p.refCuota;
    nuevas.push(p);
  });
  const cambios = [];
  if (texto(partes) !== texto(nuevas)) cambios.push(`${texto(partes)} → ${texto(nuevas)}`);
  if (fecha !== partes[0].fecha) cambios.push(`fecha: ${fechaCorta(partes[0].fecha)} → ${fechaCorta(fecha)}`);
  if (periodo !== partes[0].periodo) cambios.push("cambió el período");
  nuevas[0].ajustes = partes.flatMap((p) => p.ajustes || []);
  if (cambios.length) nuevas[0].ajustes.push({ cuando: hoyISO(), texto: cambios.join(", ") });
  // Se cambian en el mismo lugar para no alterar el orden del historial.
  const pos = tramo[clave].indexOf(partes[0]);
  tramo[clave] = tramo[clave].filter((p) => !partes.includes(p));
  tramo[clave].splice(pos, 0, ...nuevas);
  const idsViejos = new Set(partes.map((p) => p.movId).filter(Boolean));
  state.movimientos = state.movimientos.filter((m) => !idsViejos.has(m.id));
  if (movViejo) nuevas.forEach((p) => state.movimientos.push({ ...movViejo, id: p.movId, fecha, ingreso: p.monto, medioPago: p.medioPago }));
  else nuevas.forEach((p) => delete p.movId);
  sincronizarProxima(cl);
  ui.editPagoCapId = null; ui.editPagoIntId = null;
  save(); render();
}
function savePagoCap(clId, gk) { guardarReparto(clId, gk, "cuotasCapital", "f-epc"); }
function removePagoCap(clId, gk) {
  const cl = state.clientes.find((c) => c.id === clId);
  if (!cl) return;
  const partes = partesPago(cl, gk);
  if (!partes.length) return;
  const total = partes.reduce((s, p) => s + p.monto, 0);
  if (!confirm(`¿Eliminar este pago a capital de ${cop(total)}?`)) return;
  const ids = new Set(partes.map((p) => p.movId).filter(Boolean));
  const movs = state.movimientos.filter((m) => ids.has(m.id));
  state.movimientos = state.movimientos.filter((m) => !ids.has(m.id));
  cl.cuotasCapital = cl.cuotasCapital.filter((p) => (p.grupoId || p.id) !== gk);
  sincronizarProxima(cl);
  guardarPapelera("pagoCapGrupo", { clienteId: clId, pagos: partes, movs }, `Pago a capital de ${cop(total)} eliminado.`);
  save(); render();
}
// Avanza periodosCorridos en 1 para que fechasCuotas desplace todas las fechas un período.
function correrFechasUnPeriodo(cl) {
  cl.periodosCorridos = (cl.periodosCorridos || 0) + 1;
}
function submitPagoInt() {
  const cl = state.clientes.find((c) => c.id === ui.selectedCliente);
  if (!cl) return;
  const fecha = document.getElementById("f-pi-fecha").value || hoyISO();
  const efe = numDe("f-pi-efe"), tra = numDe("f-pi-tra");
  if (!efe && !tra) return;
  const periodo = (document.getElementById("f-pi-periodo") || {}).value || "";
  const grupoId = uid();
  [["efectivo", efe], ["transferencia", tra]].forEach(([medioPago, monto]) => {
    if (!monto) return;
    const movId = uid();
    cl.cuotasInteres.push({ id: uid(), grupoId, fecha, monto, movId, medioPago, periodo: periodo || undefined });
    state.movimientos.push({ id: movId, fecha, concepto: "INTERESES", gasto: 0, ingreso: monto, obs: cl.nombre, medioPago });
  });
  sincronizarProxima(cl);
  save(); ui.showAddPagoInt = false;
  ui.modalPago = { clienteId: cl.id, proxima: cl.proximaFechaPago };
  render();
}
// Registra un interés pendiente como pagado (efectivo por defecto)
function registrarMora(clId, fecha, monto) {
  const cl = state.clientes.find((c) => c.id === clId);
  if (!cl) return;
  if (!confirm(`¿Registrar el interés de ${cop(monto)} del ${dm(fecha)} como pagado en efectivo?`)) return;
  registrarInteresPagado(cl, fecha, monto);
  sincronizarProxima(cl);
  save(); render();
}
// Guarda un interés pendiente como pagado en efectivo (sin preguntar, sin dibujar).
function registrarInteresPagado(cl, fecha, monto) {
  const movId = uid();
  if (moraAutomatica(cl)) cl.cuotasInteres.push({ id: uid(), fecha: hoyISO(), monto, movId, medioPago: "efectivo", periodo: fecha });
  else cl.cuotasInteres.push({ id: uid(), fecha, monto, movId, medioPago: "efectivo" });
  state.movimientos.push({ id: movId, fecha: hoyISO(), concepto: "INTERESES", gasto: 0, ingreso: monto, obs: cl.nombre + " · interés " + dm(fecha), medioPago: "efectivo" });
}
// Marca un interés pendiente como "no cobrado" (pagó con atraso), sin preguntar.
function perdonarInteres(cl, fecha, monto, grupo) {
  cl.interesesAnulados = (cl.interesesAnulados || []).filter((a) => a.fecha !== fecha);
  cl.interesesAnulados.push({ fecha, monto, cuando: hoyISO(), grupo });
}
// "Pagó con atraso": no se cobra el interés de esa fecha. La cuota vuelve a su fecha y queda anotado.
function anularInteres(clId, fecha) {
  const cl = state.clientes.find((c) => c.id === clId);
  if (!cl) return;
  const plan = planPrestamo(cl);
  const pend = plan.pendientes.find((x) => x.fecha === fecha);
  if (!pend) return;
  const antes = plan.filas.filter((f) => f.fecha < fecha).length;   // cuotas que quedan antes de esa fecha
  const sinPago = cl.cuotasCapital.reduce((t, x) => t + x.monto, 0) < (cl.valorCuota || 0) * (antes + 1) - 0.5;
  const aviso = sinPago ? "\n\nOjo: todavía no hay un pago a capital registrado. Registra el pago para que el calendario cuadre." : "";
  if (!confirm(`¿${nombreBonito(cl.nombre)} pagó la cuota con atraso y NO se le cobra el interés de ${cop(pend.interes)} del ${dm(fecha)}?\n\nLa cuota vuelve a esa fecha y el interés queda anotado como "no cobrado".${aviso}`)) return;
  cl.interesesAnulados = cl.interesesAnulados || [];
  if (!cl.interesesAnulados.some((a) => a.fecha === fecha)) cl.interesesAnulados.push({ fecha, monto: pend.interes, cuando: hoyISO() });
  sincronizarProxima(cl);
  save(); render();
}
// Deshace "Pagó con atraso": el interés vuelve a estar pendiente.
function cobrarInteresDeNuevo(clId, fecha) {
  const cl = state.clientes.find((c) => c.id === clId);
  if (!cl) return;
  cl.interesesAnulados = (cl.interesesAnulados || []).filter((a) => a.fecha !== fecha);
  sincronizarProxima(cl);
  save(); render();
}
function removePagoInt(clId, gk) {
  const cl = state.clientes.find((c) => c.id === clId);
  if (!cl) return;
  const partes = cl.cuotasInteres.filter((p) => clavePago(p) === gk);
  if (!partes.length) return;
  const total = partes.reduce((t, p) => t + p.monto, 0);
  if (!confirm(`¿Eliminar este pago de interés de ${cop(total)}?`)) return;
  const ids = new Set(partes.map((p) => p.movId).filter(Boolean));
  const movs = state.movimientos.filter((m) => ids.has(m.id));
  state.movimientos = state.movimientos.filter((m) => !ids.has(m.id));
  cl.cuotasInteres = cl.cuotasInteres.filter((p) => clavePago(p) !== gk);
  partes.forEach((p) => { if (p.refCuota && !p.periodo && (cl.periodosCorridos || 0) > 0) cl.periodosCorridos--; });
  ui.filaAbierta = null;
  sincronizarProxima(cl);
  guardarPapelera("pagoIntGrupo", { clienteId: clId, pagos: partes, movs }, `Pago de interés de ${cop(total)} eliminado.`);
  save(); render();
}
function toggleEditPagoInt(gk) { ui.editPagoIntId = ui.editPagoIntId === gk ? null : gk; render(); }
function savePagoInt(clId, gk) { guardarReparto(clId, gk, "cuotasInteres", "f-epi"); }

function submitAddMov() {
  const fecha = document.getElementById("f-mov-fecha").value || hoyISO();
  const concepto = document.getElementById("f-mov-concepto").value.trim();
  const monto = Number(document.getElementById("f-mov-monto").value.replace(/[^\d]/g, "")) || 0;
  const gasto = ui.movTipo === "gasto" ? monto : 0;
  const ingreso = ui.movTipo === "gasto" ? 0 : monto;
  const obs = document.getElementById("f-mov-obs").value.trim();
  const medioPago = document.getElementById("f-mov-medio").value || "efectivo";
  if (!fecha || !concepto || !monto) return;
  state.movimientos.push({ id: uid(), fecha, concepto, gasto, ingreso, obs, medioPago });
  save(); ui.showAddMov = false; render();
}
function removeMovimiento(id) {
  const mov = state.movimientos.find((m) => m.id === id);
  if (!mov) return;
  if (!confirm(`¿Eliminar el movimiento "${mov.concepto}" del ${fechaCorta(mov.fecha)}?`)) return;
  state.movimientos = state.movimientos.filter((m) => m.id !== id);
  guardarPapelera("movimiento", { mov }, `Movimiento "${mov.concepto}" eliminado.`);
  save(); render();
}
function saveMov(id) {
  const m = state.movimientos.find((x) => x.id === id);
  if (!m) return;
  const fecha = document.getElementById("f-emov-fecha-" + id).value || m.fecha;
  const concepto = document.getElementById("f-emov-concepto-" + id).value.trim();
  const gasto = Number(document.getElementById("f-emov-gasto-" + id).value.replace(/[^\d]/g, "")) || 0;
  const ingreso = Number(document.getElementById("f-emov-ingreso-" + id).value.replace(/[^\d]/g, "")) || 0;
  const obs = document.getElementById("f-emov-obs-" + id).value.trim();
  const medioSel = document.getElementById("f-emov-medio-" + id);
  m.fecha = fecha; m.concepto = concepto || m.concepto; m.gasto = gasto; m.ingreso = ingreso; m.obs = obs;
  if (medioSel) m.medioPago = medioSel.value || "efectivo";
  ui.editMovId = null;
  save(); render();
}

// ---------- 6. Exportar / importar (respaldo) ----------
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const fecha = hoyISO();
  a.href = url; a.download = `negocio-prestamos-backup-${fecha}.json`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  state.meta = state.meta || {};
  state.meta.lastExportISO = fecha;
  save(); render();
}
function triggerImport() { document.getElementById("f-import-file").click(); }
function importData(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || !Array.isArray(parsed.clientes)) { alert("El archivo no tiene un formato válido."); return; }
      if (!confirm("Esto reemplazará todos los datos actuales con los del archivo. ¿Continuar?")) return;
      state = parsed;
      if (!Array.isArray(state.movimientos)) state.movimientos = [];
      if (!Array.isArray(state.cierres)) state.cierres = [];
      if (!state.meta || typeof state.meta !== "object") state.meta = {};
      if (state.clientes.length) ui.selectedCliente = state.clientes[0].id;
      save(); render();
      alert("Datos restaurados correctamente.");
    } catch (err) { alert("No se pudo leer el archivo. Verifica que sea un backup válido."); }
  };
  reader.readAsText(file);
  input.value = "";
}

// ---------- 7. Renderizado ----------
// Paleta de colores de la app: cambia estos valores para retocar el look
// (también actualiza theme-color en index.html y los colores en manifest.json).
// Fondo oscuro verde + tarjetas crema (mismo estilo que Negocio Comida).
const C = {
  bg: "#122018", surface: "#FBF9F0", surface2: "#F1EEDF", border: "#E3DFCB",
  text: "#1B2A21", muted: "#6F8076",
  red: "#D2543A", green: "#3F8A5F", gold: "#F2A93B", goldText: "#A8700A",
  greenSoft: "#E4F1E8", redSoft: "#FBEAE4",
  // Colores para texto que va directo sobre el fondo oscuro
  dText: "#E9F3EC", dMuted: "#9DB5A6", dLine: "#2A4437",
  redL: "#F4967B", goldL: "#F5BC57", greenL: "#79D1A0",
};
const FONT_D = 'Fraunces, Georgia, serif';
const ROSETA = "url(&quot;data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='60' fill='none' stroke='%23d4b84c' stroke-opacity='.16'%3E%3Cellipse cx='30' cy='30' rx='28' ry='10'/%3E%3Cellipse cx='30' cy='30' rx='28' ry='10' transform='rotate(60 30 30)'/%3E%3Cellipse cx='30' cy='30' rx='28' ry='10' transform='rotate(120 30 30)'/%3E%3C/svg%3E&quot;)";

// ---------- Textos bonitos (solo para mostrar; no cambian lo guardado) ----------
function nombreBonito(s) {
  return String(s || "").trim().toLowerCase().replace(/(^|[\s\-\/.])([a-záéíóúñü])/g, (m, p, l) => p + l.toUpperCase());
}
function capital(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }
const CONCEPTOS = { PRESTAMO: "Préstamo", PAGARON: "Pagaron", INTERESES: "Intereses", INVERSION: "Inversión" };
function conceptoBonito(s) {
  const k = String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
  return CONCEPTOS[k] || capital(String(s || "").trim().toLowerCase());
}

// ---------- Iconos (SVG simples, sin emojis) ----------
const ICONOS = {
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  moneda: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>',
  sube: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
  baja: '<path d="m7 7 10 10"/><path d="M17 7v10H7"/>',
  mas: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  inicio: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  clientes: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  corona: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
  candado: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h1"/>',
  calc: '<rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><path d="M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01M16 14v4"/>',
};
function ico(n, size, color) {
  return `<svg width="${size || 18}" height="${size || 18}" viewBox="0 0 24 24" fill="none" stroke="${color || "currentColor"}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;">${ICONOS[n] || ""}</svg>`;
}

// ---------- Piezas reutilizables ----------
function badge(text, color) {
  return `<span style="display:inline-flex;align-items:center;background:${color}1F;color:${color};border-radius:999px;padding:3px 10px;font-size:11.5px;font-weight:700;white-space:nowrap;">${esc(text)}</span>`;
}
function stat(label, value, accent) {
  const col = accent === C.gold ? C.goldText : accent;
  return `<div style="min-width:0;"><div style="font-size:12px;font-weight:600;color:${C.muted};margin-bottom:3px;">${esc(label)}</div>
    <div style="font-weight:700;font-size:17px;color:${col || C.text};font-variant-numeric:tabular-nums;overflow-wrap:anywhere;">${value}</div></div>`;
}
function card(inner, extra) { return `<div style="background:${C.surface};border:1px solid ${C.surface};border-radius:20px;padding:18px;${extra || ""}">${inner}</div>`; }
function seccion(texto, color, extra) {
  return `<div style="font-size:14px;font-weight:700;color:${color || C.dText};margin:0 0 10px;${extra || ""}">${texto}</div>`;
}
function inputHtml(id, placeholder, extra) {
  return `<input id="${id}" placeholder="${esc(placeholder)}" style="background:${C.surface2};border:1.5px solid ${C.border};border-radius:12px;color:${C.text};padding:10px 12px;font-size:14px;font-family:inherit;width:100%;box-sizing:border-box;min-width:0;" ${extra || ""}/>`;
}
function primaryBtn(label, onclick) {
  return `<button onclick="${onclick}" style="background:${C.gold};color:${C.bg};border:none;border-radius:999px;padding:11px 20px;font-weight:700;font-size:14px;font-family:inherit;cursor:pointer;">${esc(label)}</button>`;
}
function ghostBtn(label, onclick, full) {
  return `<button onclick="${onclick}" style="background:${C.greenSoft};color:${C.green};border:none;border-radius:999px;padding:11px 20px;font-weight:700;font-size:14px;font-family:inherit;cursor:pointer;${full !== false ? "width:100%;" : ""}">${esc(label)}</button>`;
}
function selectMedioPago(id, value) {
  const v = value || "efectivo";
  return `<select id="${id}" style="background:${C.surface2};border:1.5px solid ${C.border};border-radius:12px;color:${C.text};padding:10px 12px;font-size:14px;font-family:inherit;width:100%;box-sizing:border-box;">
    <option value="efectivo" ${v === "efectivo" ? "selected" : ""}>Efectivo</option>
    <option value="transferencia" ${v === "transferencia" ? "selected" : ""}>Transferencia</option>
  </select>`;
}
function medioTexto(m) { return m === "transferencia" ? "Transferencia" : "Efectivo"; }
function chipEstilo(activo) {
  return `flex-shrink:0;background:${activo ? C.gold : "#17301F"};color:${activo ? C.bg : C.dText};border:1px solid ${activo ? C.gold : C.dLine};border-radius:999px;padding:8px 16px;font-weight:700;font-size:13px;font-family:inherit;cursor:pointer;white-space:nowrap;`;
}

function renderModalPago() {
  if (!ui.modalPago) return "";
  const cl = state.clientes.find((c) => c.id === ui.modalPago.clienteId);
  if (!cl) { ui.modalPago = null; return ""; }
  const m = ui.modalPago;
  const resumen = m.resumen ? `<div style="background:${C.surface2};border-radius:12px;padding:10px 12px;font-size:13px;margin-bottom:12px;">Se aplicó a: <b>${esc(m.resumen)}</b></div>` : "";
  const atras = m.atrasadas && m.atrasadas.length ? `<div style="font-size:12.5px;color:${C.red};margin-bottom:12px;">Todavía debe ${m.atrasadas.length === 1 ? "la cuota vencida" : "las cuotas vencidas"} del ${esc(m.atrasadas.join(", "))}.</div>` : "";
  const ip = m.interesPend && m.interesPend.length ? `<div style="font-size:12.5px;color:${C.red};margin-bottom:12px;">Queda interés pendiente del ${esc(m.interesPend.join(", "))}.</div>` : "";
  const auto = moraAutomatica(cl);
  const campoFecha = auto
    ? `<div style="font-size:13px;color:${C.muted};margin-bottom:4px;">Próxima fecha de pago para ${esc(nombreBonito(cl.nombre))}:</div><div style="font-size:16px;font-weight:700;color:${C.text};">${fechaCorta(cl.proximaFechaPago)}</div>`
    : `<div style="font-size:13px;color:${C.muted};margin-bottom:8px;">Próxima fecha de pago para ${esc(nombreBonito(cl.nombre))}:</div>
      ${inputHtml("f-modal-proxima", "", 'type="date" value="' + cl.proximaFechaPago + '"')}`;
  return `<div style="position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:60;padding:20px;">
    <div style="background:${C.surface};border-radius:22px;padding:22px;max-width:340px;width:100%;">
      <div style="font-size:16px;font-weight:700;color:${C.green};margin-bottom:10px;">Pago registrado</div>
      ${resumen}${atras}${ip}
      ${campoFecha}
      <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap;">
        ${auto ? "" : primaryBtn("Actualizar y cerrar", "guardarProximaModal()")}
        ${ghostBtn("Cerrar", "cerrarModalPago()", false)}
      </div>
    </div>
  </div>`;
}
function guardarProximaModal() {
  const cl = state.clientes.find((c) => c.id === ui.modalPago.clienteId);
  const campo = document.getElementById("f-modal-proxima");
  const val = campo ? campo.value : "";
  if (cl && val) cl.proximaFechaPago = val;
  ui.modalPago = null;
  save(); render();
}
function cerrarModalPago() { ui.modalPago = null; render(); }

const TABS = [["dashboard", "Resumen", "inicio", "Resumen"], ["clientes", "Clientes", "clientes", "Clientes"], ["caja", "Caja", "wallet", "Libro de Caja"], ["mas", "Más", "menu", "Más"]];
function renderTabs() {
  return `<nav style="position:fixed;left:0;right:0;bottom:0;z-index:20;background:${C.surface};border-radius:24px 24px 0 0;padding-bottom:env(safe-area-inset-bottom,0px);">
    <div style="max-width:640px;margin:0 auto;display:flex;">${TABS.map(([k, l, ic]) => {
      const on = ui.tab === k;
      return `<button onclick="setTab('${k}')" style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 4px 9px;background:none;border:none;cursor:pointer;font-family:inherit;color:${on ? C.green : C.muted};">
        <span style="display:flex;padding:3px 16px;border-radius:99px;background:${on ? C.greenSoft : "transparent"};">${ico(ic, 21)}</span><span style="font-size:11px;font-weight:${on ? 700 : 500};">${l}</span></button>`;
    }).join("")}</div></nav>`;
}

function ordenarPorNombre(arr) {
  return [...arr].sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }));
}

function renderClienteCard(c) {
  const atrasado = c.calc.estado === "ATRASADO";
  // "Pagado" cuenta dos casos: se completaron todas las cuotas, o el
  // capital adeudado ya llegó a 0 (por ejemplo si pagó de más y quedó saldado).
  const pagado = c.calc.cuotasPendientes === 0 || c.calc.capitalAdeudado <= 0;
  const acento = atrasado ? C.red : (pagado ? C.green : (c.calc.diasRestantes !== null && c.calc.diasRestantes <= 1 ? C.gold : C.green));
  const fondo = atrasado ? "#FDECE6" : C.surface;
  const n = c.calc.cuotasPendientes;
  const redondo = (extra) => `border-radius:50%;width:28px;height:28px;border:none;cursor:pointer;font-size:14px;font-family:inherit;display:flex;align-items:center;justify-content:center;flex-shrink:0;${extra}`;
  const cobrar = !pagado && (atrasado || (c.calc.diasRestantes !== null && c.calc.diasRestantes <= 1));
  const accion = pagado
    ? `<button onclick="cancelarCliente('${c.id}')" title="Ya pagó todo: marcar como cancelado" style="${redondo(`background:${C.greenSoft};color:${C.green};`)}">✓</button>`
    : cobrar
      ? `<button onclick="cobrarWhatsApp('${c.id}')" title="Cobrar por WhatsApp" style="${redondo("background:#E3F8EA;color:#1DA851;")}">💬</button>`
      : "";
  const sello = atrasado ? "ATRASADO" : (pagado ? "PAGADO" : "AL DÍA");
  const detalle = pagado ? "Sin saldo pendiente"
    : atrasado ? `${c.calc.diasAtraso} días · ${cop(c.valorCuota)}`
    : `Próx. ${fechaMuyCorta(c.proximaFechaPago)} · ${cop(c.valorCuota)}`;
  const total = c.numeroCuotas || 1;
  const hechas = Math.max(0, Math.min(total, total - n));
  const puntos = pagado ? "" : `<span style="display:inline-flex;align-items:center;gap:3px;flex-shrink:0;">${Array.from({ length: Math.min(total, 6) }, (_, i) =>
    `<span style="width:7px;height:7px;border-radius:50%;background:${i < hechas ? C.gold : atrasado ? C.red : C.border};"></span>`).join("")}
    <span style="margin-left:2px;">${hechas}/${total}</span></span>`;
  const nombre = nombreBonito(c.nombre);
  const iniciales = nombre.split(/\s+/).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join("");
  return `<div style="display:flex;align-items:center;gap:4px;background:${C.surface};border-radius:10px;padding-right:6px;overflow:hidden;">
      <span style="align-self:stretch;width:6px;flex-shrink:0;background:${acento};"></span>
      <button onclick="selectCliente('${c.id}');setTab('clientes')" style="flex:1;min-width:0;display:flex;align-items:center;gap:8px;text-align:left;background:none;border:none;padding:7px 4px;cursor:pointer;color:${C.text};font-family:inherit;">
        <span style="width:30px;height:30px;border-radius:50%;border:1.5px solid ${acento};color:${acento};display:flex;align-items:center;justify-content:center;font-family:${FONT_D};font-size:12px;font-weight:700;flex-shrink:0;">${esc(iniciales)}</span>
        <span style="flex:1;min-width:0;">
          <span style="display:flex;align-items:center;justify-content:space-between;gap:6px;"><span style="font-weight:700;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(nombre)}</span>
            <span style="border:1.5px solid ${atrasado ? C.red : C.green};color:${atrasado ? C.red : C.green};border-radius:4px;padding:0 4px;font-size:9px;font-weight:700;letter-spacing:.5px;white-space:nowrap;">${sello}</span></span>
          <span style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;color:${C.muted};margin-top:2px;"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${detalle}</span>${puntos}</span>
        </span>
      </button>
      <div style="display:flex;align-items:center;">${accion}</div>
    </div>`;
}

function renderDashboard() {
  const clCalc = ordenarPorNombre(state.clientes.map((c) => ({ ...c, calc: calcCliente(c) })));
  const tot = clCalc.reduce((a, c) => ({
    capitalPrestado: a.capitalPrestado + c.montoPrestado,
    enMora: a.enMora + (c.calc.estado === "ATRASADO" ? 1 : 0),
    capitalEnCalle: a.capitalEnCalle + Math.max(c.calc.capitalAdeudado, 0),
  }), { capitalPrestado: 0, enMora: 0, capitalEnCalle: 0 });
  const saldoCaja = state.movimientos.reduce((s, m) => s + m.ingreso - m.gasto, 0);
  // Lo más útil para el día a día: cuánto debería entrar en los próximos 7 días
  // (cuotas ya vencidas + las que vencen esta semana) de los préstamos que siguen activos.
  const porCobrar7 = clCalc.filter((c) => c.calc.cuotasPendientes > 0 && c.calc.capitalAdeudado > 0 && (c.calc.estado === "ATRASADO" || (c.calc.diasRestantes !== null && c.calc.diasRestantes <= 7)))
    .reduce((s, c) => s + c.valorCuota, 0);

  // Recordatorio de respaldo: si hace más de 5 días que no se exporta.
  const meta = state.meta || {};
  let diasSinRespaldo = null;
  if (meta.lastExportISO) diasSinRespaldo = Math.round((new Date(hoyISO()) - new Date(meta.lastExportISO)) / 86400000);

  let html = "";
  let aviso = "";
  if (diasSinRespaldo === null || diasSinRespaldo >= 5) {
    aviso = card(`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
      <span style="font-size:12.5px;color:${C.text};">🔒 ${diasSinRespaldo === null ? "Aún no tienes una copia de seguridad." : `Hace ${diasSinRespaldo} días que no haces una copia de seguridad.`} Tus datos solo viven en este celular.</span>
      ${primaryBtn("Respaldar ahora", "exportData()")}
    </div>`, `margin-bottom:16px;padding:12px;background:#F8E6C8;border:1px dashed ${C.goldText};`);
  }

  const recuperado = tot.capitalPrestado > 0 ? Math.max(0, Math.min(100, Math.round((1 - tot.capitalEnCalle / tot.capitalPrestado) * 100))) : 0;
  html += `<div style="background:${ROSETA}, linear-gradient(135deg,#1F5A3D,#163D2B);border:1px solid #8C7A32;border-radius:20px;padding:18px;margin-bottom:12px;color:${C.dText};">
    <div style="font-size:12px;font-weight:600;letter-spacing:1px;">CAPITAL EN LA CALLE</div>
    <div style="font-family:${FONT_D};font-size:36px;font-weight:700;color:#fff;margin:4px 0;overflow-wrap:anywhere;">${cop(tot.capitalEnCalle)}</div>
    <div style="font-size:13px;">${clCalc.length} clientes · <b style="color:${C.redL};">${tot.enMora} en mora</b></div>
    <div style="height:8px;background:#0F2418;border-radius:9px;margin:14px 0 8px;"><div style="height:8px;width:${recuperado}%;background:${C.goldL};border-radius:9px;"></div></div>
    <div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;"><span>Recuperado ${recuperado}%</span><span>Prestado ${cop(tot.capitalPrestado)}</span></div>
  </div>
  <div style="display:grid;grid-template-columns:1.2fr 1.2fr .8fr;gap:8px;margin-bottom:14px;">${[["Caja", cop(saldoCaja), C.goldText, C.gold], ["Cobrar 7 días", cop(porCobrar7), C.green, C.green], ["En mora", tot.enMora, C.red, C.red]].map(([l, v, col, borde]) =>
    `<div style="background:${C.surface};border-left:4px solid ${borde};border-radius:12px;padding:9px 10px;min-width:0;"><div style="font-size:11.5px;color:${C.muted};">${l}</div><div style="font-size:15px;font-weight:700;color:${col};margin-top:3px;overflow-wrap:anywhere;">${v}</div></div>`).join("")}</div>${aviso}`;

  const filtroTexto = (ui.busquedaCliente || "").trim().toLowerCase();
  const clFiltrados = filtroTexto ? clCalc.filter((c) => c.nombre.toLowerCase().includes(filtroTexto)) : clCalc;

  const masAtrasado = (a, b) => (b.calc.diasAtraso || 0) - (a.calc.diasAtraso || 0);
  const riesgo = clFiltrados.filter((c) => c.calc.enRiesgo).sort(masAtrasado);
  const atrasados = clFiltrados.filter((c) => c.calc.estado === "ATRASADO" && !c.calc.enRiesgo).sort(masAtrasado);
  const pronto = clFiltrados.filter((c) => c.calc.estado !== "ATRASADO" && c.calc.diasRestantes !== null && c.calc.diasRestantes <= 1).sort((a, b) => a.calc.diasRestantes - b.calc.diasRestantes);
  const alDia = clFiltrados.filter((c) => c.calc.estado !== "ATRASADO" && !(c.calc.diasRestantes !== null && c.calc.diasRestantes <= 1));

  const formNuevo = card(`<div style="display:flex;flex-direction:column;gap:10px;">
      ${inputHtml("f-cl-nombre", "Nombre del deudor")}
      ${inputHtml("f-cl-tel", "WhatsApp del cliente (opcional)", 'inputmode="tel"')}
      <div style="display:flex;gap:10px;"><div style="flex:1;"><div style="font-size:12px;font-weight:600;color:${C.muted};margin-bottom:4px;">Fecha del préstamo</div>${inputHtml("f-cl-fecha", "", 'type="date" value="' + hoyISO() + '"')}</div>
      <div style="flex:1;"><div style="font-size:12px;font-weight:600;color:${C.muted};margin-bottom:4px;">Primer pago</div>${inputHtml("f-cl-proxima", "", 'type="date"' + (ui.prefill ? ' value="' + ui.prefill.proxima + '"' : ""))}</div></div>
      <div style="display:flex;gap:10px;">${inputHtml("f-cl-monto", "Monto prestado", 'inputmode="numeric"' + (ui.prefill ? ' value="' + ui.prefill.monto + '"' : ""))}${inputHtml("f-cl-cuota", "Valor cuota", 'inputmode="numeric"' + (ui.prefill ? ' value="' + ui.prefill.cuota + '"' : ""))}</div>
      <div style="display:flex;gap:10px;">${inputHtml("f-cl-interes", "Interés por período", 'inputmode="numeric"' + (ui.prefill ? ' value="' + ui.prefill.interes + '"' : ""))}${inputHtml("f-cl-tasa", "Tasa interés %", 'inputmode="decimal"' + (ui.prefill ? ' value="' + ui.prefill.tasa + '"' : ""))}</div>
      <div style="display:flex;gap:10px;">${inputHtml("f-cl-periodo", "Periodo de pago (ej. 6 y 21)", ui.prefill ? 'value="' + esc(ui.prefill.periodo) + '"' : "")}${inputHtml("f-cl-ncuotas", "N° de cuotas", 'inputmode="numeric" value="' + (ui.prefill ? ui.prefill.n : 1) + '"')}</div>
      <div><div style="font-size:12px;font-weight:600;color:${C.muted};margin-bottom:4px;">Cómo entregaste el dinero</div>
        <div style="display:flex;gap:10px;">${inputHtml("f-cl-efe", "Efectivo", 'inputmode="numeric"')}${inputHtml("f-cl-tra", "Transferencia", 'inputmode="numeric"')}</div>
        <div style="font-size:11.5px;color:${C.muted};margin-top:4px;">Si lo dejas vacío, se toma todo como efectivo. Si llenas uno, el otro se completa solo.</div></div>
      <div style="display:flex;gap:8px;">${primaryBtn("Guardar", "submitAddCliente()")}${ghostBtn("Cancelar", "toggleAddCliente()", false)}</div>
    </div>`);;
  html += `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
    <div style="font-size:14px;font-weight:700;color:${C.dText};">Cartera por cliente</div>
    ${ui.showAddCliente ? "" : `<button onclick="toggleAddCliente()" style="background:${C.gold};color:${C.bg};border:none;border-radius:999px;padding:7px 15px;font-weight:700;font-size:13px;font-family:inherit;cursor:pointer;">+ Nuevo</button>`}
  </div>`;
  if (ui.showAddCliente) html += `<div style="margin-bottom:16px;">${formNuevo}</div>`;
  // Barra fija: el buscador y los filtros se quedan arriba al bajar por la lista
  const chips = [["todos", "Todos", clFiltrados.length], ["riesgo", "🚨 Riesgo", riesgo.length], ["atrasados", "⚠️ Atrasados", atrasados.length], ["pronto", "🔔 Pronto", pronto.length], ["aldia", "Al día", alDia.length]];
  html += `<div style="position:sticky;top:var(--hdr,88px);z-index:10;background:${C.bg};margin:0 -18px 12px;padding:8px 18px 8px;box-shadow:0 8px 8px -8px rgba(0,0,0,.55);">
    <div style="margin-bottom:8px;">${inputHtml("f-buscar-cliente", "Buscar cliente por nombre...", 'value="' + esc(ui.busquedaCliente || "") + '" oninput="buscarCliente(this.value)"')}</div>
    <div style="display:flex;gap:8px;overflow-x:auto;">${chips.map(([k, l, n]) =>
      `<button onclick="setFiltroEstado('${k}')" style="${chipEstilo(ui.filtroEstado === k)}">${l} ${n}</button>`).join("")}</div>
  </div>`;
  const ver = (k) => ui.filtroEstado === "todos" || ui.filtroEstado === k;

  if (filtroTexto && !clFiltrados.length) html += `<div style="color:${C.dMuted};font-size:13px;margin-bottom:16px;">Ningún cliente coincide con "${esc(ui.busquedaCliente)}".</div>`;

  if (riesgo.length && ver("riesgo")) {
    html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
      <span style="font-size:14px;color:${C.redL};font-weight:700;">🚨 En riesgo · 30+ días sin pagar (${riesgo.length})</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:7px;margin-bottom:18px;">
      ${riesgo.map(renderClienteCard).join("")}
    </div>`;
  }

  if (atrasados.length && ver("atrasados")) {
    html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
      <span style="font-size:14px;color:${C.redL};font-weight:700;">⚠️ Atrasados (${atrasados.length})</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:7px;margin-bottom:18px;">
      ${atrasados.map(renderClienteCard).join("")}
    </div>`;
  }

  if (pronto.length && ver("pronto")) {
    html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
      <span style="font-size:14px;color:${C.goldL};font-weight:700;">🔔 Pagan pronto (${pronto.length})</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:7px;margin-bottom:18px;">
      ${pronto.map(renderClienteCard).join("")}
    </div>`;
  }

  if (alDia.length && ver("aldia")) {
    html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
      <span style="font-size:14px;color:${C.greenL};font-weight:700;">Al día (${alDia.length})</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:7px;margin-bottom:20px;">
      ${alDia.map(renderClienteCard).join("")}
    </div>`;
  }

  return html;
}

// Cuadros "Capital pendiente" e "Interés pendiente" (por separado, sin sumarlos)
function resumenDeudaHtml(cl) {
  if (!moraAutomatica(cl)) return "";
  const cap = Math.max(cl.calc.capitalAdeudado, 0);
  const abonado = cl.cuotasCapital.reduce((t, x) => t + x.monto, 0);
  const ip = cl.calc.interesPendiente || 0;
  const np = (cl.calc.fechasPendientes || []).length;
  return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px;">
    <div style="background:${C.greenSoft};border-radius:14px;padding:12px;">
      <div style="font-size:12px;color:${C.muted};">Capital pendiente</div>
      <div style="font-size:20px;font-weight:700;color:${C.green};margin-top:2px;font-variant-numeric:tabular-nums;">${cop(cap)}</div>
      <div style="font-size:11px;color:${C.muted};margin-top:2px;">${abonado > 0 ? "Abonado " + cop(abonado) : "Sin abonos todavía"}</div>
    </div>
    <div style="background:${ip > 0 ? C.redSoft : C.surface2};border-radius:14px;padding:12px;">
      <div style="font-size:12px;color:${C.muted};">Interés pendiente</div>
      <div style="font-size:20px;font-weight:700;color:${ip > 0 ? C.red : C.goldText};margin-top:2px;font-variant-numeric:tabular-nums;">${cop(ip)}</div>
      <div style="font-size:11px;color:${C.muted};margin-top:2px;">${np > 0 ? np + (np === 1 ? " período vencido" : " períodos vencidos") : "Al día"}</div>
    </div>
  </div>`;
}
function renderClientes() {
  const todos = ordenarPorNombre(state.clientes.map((c) => ({ ...c, calc: calcCliente(c) })));
  if (!todos.length) return `<div style="color:${C.dMuted};">No hay préstamos registrados todavía.</div>`;
  const cl = todos.find((c) => c.id === ui.selectedCliente) || todos[0];
  const atrasado = cl.calc.estado === "ATRASADO";

  let html = `<div style="margin-bottom:18px;">
    <div style="font-size:13px;font-weight:600;color:${C.dMuted};margin-bottom:6px;">Cliente</div>
    <div style="position:relative;">
      <select onchange="selectCliente(this.value)" style="width:100%;box-sizing:border-box;appearance:none;-webkit-appearance:none;background:${C.surface};border:none;border-left:5px solid ${atrasado ? C.red : C.green};border-radius:16px;padding:14px 38px 14px 14px;color:${C.text};font-family:inherit;font-weight:700;font-size:15px;cursor:pointer;">
        ${todos.map((c) => `<option value="${c.id}" ${c.id === cl.id ? "selected" : ""}>${esc(nombreBonito(c.nombre))} · ${fechaMuyCorta(c.fechaInicio)}${c.calc.estado === "ATRASADO" ? " · Atrasado" : ""}</option>`).join("")}
      </select>
      <span style="position:absolute;right:14px;top:50%;transform:translateY(-50%);color:${C.muted};pointer-events:none;font-size:11px;">▼</span>
    </div>
  </div>`;

  html += card(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
      ${badge(atrasado ? `Atrasado · ${cl.calc.diasAtraso} día${cl.calc.diasAtraso === 1 ? "" : "s"}` : "Al día", atrasado ? C.red : C.green)}
      <span style="font-size:12px;color:${C.muted};">Próx. pago: ${fechaCorta(cl.proximaFechaPago)}</span>
    </div>
    ${resumenDeudaHtml(cl)}
    ${ui.editPrestamo || ui.showAddPagoCap || ui.showAddPagoInt ? "" : `<button onclick="abrirPago('auto')" style="width:100%;background:${C.gold};color:${C.bg};border:none;border-radius:999px;padding:13px;margin:0 0 14px;font-weight:700;font-size:15px;font-family:inherit;cursor:pointer;">+ Registrar pago</button>`}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px 10px;color:${C.text};">
      ${[["Prestado", cop(cl.montoPrestado), C.text], ["Total a pagar", cop(cl.calc.totalPagar), C.text],
         [`Cuota (${cl.numeroCuotas})`, cop(cl.valorCuota), C.green], ...(cl.interes ? [["Interés por período", cop(cl.interes), C.goldText]] : [])]
        .map(([l, v, col]) => `<div style="min-width:0;"><div style="font-size:12px;color:${C.muted};">${l}</div><div style="font-size:16px;font-weight:700;color:${col};overflow-wrap:anywhere;">${v}</div></div>`).join("")}
    </div>
    <div style="font-size:12.5px;color:${C.muted};margin-top:12px;line-height:1.6;"><span style="color:${cl.calc.cuotasPendientes > 0 ? C.goldText : C.green};font-weight:700;">${cl.calc.cuotasPendientes} cuota${cl.calc.cuotasPendientes === 1 ? "" : "s"} pendiente${cl.calc.cuotasPendientes === 1 ? "" : "s"}</span> · Desde ${fechaCorta(cl.fechaInicio)}${textoHace(diasDesdeISO(cl.fechaInicio)) ? " · " + textoHace(diasDesdeISO(cl.fechaInicio)) : ""}${cl.telefono ? " · 📞 " + esc(cl.telefono) : ""}</div>
    <div style="margin-top:12px;padding-top:12px;border-top:1px solid ${C.border};">
      ${!ui.editPrestamo
        ? `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <button onclick="toggleEditPrestamo()" style="background:${C.greenSoft};color:${C.green};border:none;border-radius:999px;padding:8px 13px;font-weight:700;font-size:12.5px;font-family:inherit;cursor:pointer;">✎ Editar</button>
            <button onclick="toggleAmpliar('${cl.id}')" style="background:${C.surface2};color:${C.text};border:none;border-radius:999px;padding:8px 13px;font-weight:700;font-size:12.5px;font-family:inherit;cursor:pointer;">+ Prestar más</button>
            <button onclick="abrirEstadoCuenta('${cl.id}')" style="background:${C.surface2};color:${C.text};border:none;border-radius:999px;padding:8px 13px;font-weight:700;font-size:12.5px;font-family:inherit;cursor:pointer;">🧾 Estado</button>
            ${(cl.calc.cuotasPendientes > 0 && cl.calc.capitalAdeudado > 0) ? `<button onclick="cobrarWhatsApp('${cl.id}')" style="background:#E3F8EA;color:#1DA851;border:none;border-radius:999px;padding:8px 13px;font-weight:700;font-size:12.5px;font-family:inherit;cursor:pointer;">💬 Cobrar</button>` : ""}
            ${(cl.calc.cuotasPendientes === 0 || cl.calc.capitalAdeudado <= 0) ? `<button onclick="cancelarCliente('${cl.id}')" style="background:${C.greenSoft};color:${C.green};border:none;border-radius:999px;padding:8px 13px;font-weight:700;font-size:12.5px;font-family:inherit;cursor:pointer;">✓ Cancelado</button>` : ""}
          </div>`
        : `<div style="display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;gap:10px;"><span style="font-size:12px;color:${C.muted};width:108px;flex-shrink:0;line-height:1.25;">Nombre</span>${inputHtml("f-p-nombre", "", 'value="' + esc(cl.nombre) + '"')}</div>
            <div style="display:flex;align-items:center;gap:10px;"><span style="font-size:12px;color:${C.muted};width:108px;flex-shrink:0;line-height:1.25;">WhatsApp</span>${inputHtml("f-p-tel", "Ej. 3001234567", 'inputmode="tel" value="' + esc(cl.telefono || "") + '"')}</div>
            <div style="display:flex;align-items:center;gap:10px;"><span style="font-size:12px;color:${C.muted};width:108px;flex-shrink:0;line-height:1.25;">Fecha del préstamo</span>${inputHtml("f-p-fecha", "", 'type="date" value="' + (cl.fechaInicio || "") + '"')}</div>
            <div style="display:flex;align-items:center;gap:10px;"><span style="font-size:12px;color:${C.muted};width:108px;flex-shrink:0;line-height:1.25;">Monto prestado</span>${inputHtml("f-p-monto", "", 'inputmode="numeric" value="' + cl.montoPrestado + '"')}</div>
            <div style="display:flex;align-items:center;gap:10px;"><span style="font-size:12px;color:${C.muted};width:108px;flex-shrink:0;line-height:1.25;">Valor cuota (capital)</span>${inputHtml("f-p-cuota", "", 'inputmode="numeric" value="' + cl.valorCuota + '"')}</div>
            <div style="display:flex;align-items:center;gap:10px;"><span style="font-size:12px;color:${C.muted};width:108px;flex-shrink:0;line-height:1.25;">Interés por período</span>${inputHtml("f-p-interes", "", 'inputmode="numeric" value="' + cl.interes + '"')}</div>
            <div style="display:flex;align-items:center;gap:10px;"><span style="font-size:12px;color:${C.muted};width:108px;flex-shrink:0;line-height:1.25;">Tasa interés %</span>${inputHtml("f-p-tasa", "", 'inputmode="decimal" value="' + cl.tasaInteres + '"')}</div>
            <div style="display:flex;align-items:center;gap:10px;"><span style="font-size:12px;color:${C.muted};width:108px;flex-shrink:0;line-height:1.25;">Periodo de pago</span>${inputHtml("f-p-periodo", "", 'value="' + esc(cl.periodoPago) + '"')}</div>
            <div style="display:flex;align-items:center;gap:10px;"><span style="font-size:12px;color:${C.muted};width:108px;flex-shrink:0;line-height:1.25;">N° de cuotas</span>${inputHtml("f-p-ncuotas", "", 'inputmode="numeric" value="' + cl.numeroCuotas + '"')}</div>
            <div style="display:flex;align-items:center;gap:10px;"><span style="font-size:12px;color:${C.muted};width:108px;flex-shrink:0;line-height:1.25;">${primerPagoEditable(cl) ? "Primer pago" : "Próxima fecha pago"}</span>${inputHtml("f-p-proxima", "", 'type="date" value="' + fechaDelFormulario(cl) + '"' + (fechaEditable(cl) ? "" : ' disabled style="opacity:.6"'))}</div>
            ${fechaEditable(cl) ? "" : `<div style="font-size:11.5px;color:${C.muted};line-height:1.4;margin-top:-4px;">La calcula la app a partir de los pagos registrados.</div>`}
            ${(() => {
              const movs = [cl.movId, cl.movId2].map((id) => state.movimientos.find((x) => x.id === id)).filter(Boolean);
              if (!movs.length) return "";
              const efe = movs.filter((m) => (m.medioPago || "efectivo") === "efectivo").reduce((t, m) => t + (m.gasto || 0), 0);
              const tra = movs.filter((m) => m.medioPago === "transferencia").reduce((t, m) => t + (m.gasto || 0), 0);
              return `<div style="display:flex;align-items:center;gap:10px;"><span style="font-size:12px;color:${C.muted};width:108px;flex-shrink:0;line-height:1.25;">Entregué en efectivo</span>${inputHtml("f-p-efe", "0", 'inputmode="numeric" value="' + (efe || "") + '"')}</div>
              <div style="display:flex;align-items:center;gap:10px;"><span style="font-size:12px;color:${C.muted};width:108px;flex-shrink:0;line-height:1.25;">Entregué por transferencia</span>${inputHtml("f-p-tra", "0", 'inputmode="numeric" value="' + (tra || "") + '"')}</div>`;
            })()}
            <button onclick="savePrestamo()" style="background:${C.greenSoft};color:${C.green};border:none;border-radius:999px;padding:8px 13px;font-weight:700;font-size:12.5px;font-family:inherit;cursor:pointer;align-self:flex-start;">Listo</button>
            <button onclick="removeCliente('${cl.id}')" style="background:${C.redSoft};color:${C.red};border:none;border-radius:999px;padding:8px 13px;font-weight:700;font-size:12.5px;font-family:inherit;cursor:pointer;align-self:flex-end;margin-top:10px;">Eliminar préstamo</button>
          </div>`}
    </div>`, "margin-bottom:20px;");

  html += renderRegistrarPago(cl);   // el formulario sale justo debajo de la tarjeta
  if (ui.ampliar === cl.id) html += renderAmpliar(cl);
  html += renderHistorial(cl);
  html += renderAnteriores(cl);
  return html;
}

// ---------- Historial único del cliente ----------
// Una sola lista con cuotas, intereses y pagos. Cada fila muestra con un ícono si se pagó
// en efectivo (💵) o por transferencia (🏦). Al tocar una fila se ve el detalle del pago
// y desde ahí se edita o se borra.
const _porFecha = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
function clavePago(p) { return p.grupoId || p.id; }
function iconosMedio(lista) {
  const s = new Set(lista.map((m) => (m === "transferencia" ? "transferencia" : "efectivo")));
  return (s.has("efectivo") ? "💵" : "") + (s.has("transferencia") ? "🏦" : "");
}
// A qué cuota va cada pago a capital (se reparte en orden, igual que el calendario).
function repartoCapital(cl, cal) {
  const pagos = [...cl.cuotasCapital].sort((a, b) => _porFecha(a.fecha, b.fecha));
  let i = 0, resto = pagos.length ? pagos[0].monto : 0;
  const tomar = (cant) => {
    const seg = [];
    let falta = cant;
    while (falta > 0 && i < pagos.length) {
      const usar = Math.min(falta, resto);
      if (usar > 0) seg.push({ p: pagos[i], monto: usar });
      falta -= usar; resto -= usar;
      if (resto <= 0) { i++; resto = i < pagos.length ? pagos[i].monto : 0; }
    }
    return seg;
  };
  const porCuota = new Map();
  cal.filas.forEach((f) => porCuota.set(f.n, tomar(f.abono)));
  return { porCuota, favor: tomar(Infinity) };
}
// Qué pagos de interés cubren cada período (igual que periodosCubiertos).
function repartoInteres(cl) {
  const mapa = new Map(), usados = new Set();
  const add = (fecha, p) => { if (!mapa.has(fecha)) mapa.set(fecha, []); mapa.get(fecha).push(p); usados.add(p.id); };
  const viejos = cl.cuotasInteres.filter((p) => p.refCuota && !p.periodo).sort((a, b) => _porFecha(a.fecha, b.fecha));
  secuenciaFechas(cl, cl.periodosCorridos || 0).forEach((f, i) => { if (viejos[i]) add(f, viejos[i]); });
  cl.cuotasInteres.filter((p) => p.periodo).forEach((p) => add(p.periodo, p));
  return { mapa, sueltos: cl.cuotasInteres.filter((p) => !usados.has(p.id)) };
}
function filasHistorial(cl, cal) {
  const cap = repartoCapital(cl, cal);
  const int = repartoInteres(cl);
  const filas = [];
  cal.mezcla.forEach((f) => {
    if (f.tipo === "cuota") filas.push({ k: "c" + f.n, tipo: "cuota", fecha: f.fecha, f, segs: cap.porCuota.get(f.n) || [], anulado: anuladosVigentes(cl).find((a) => a.fecha === f.fecha) });
    else if (f.tipo === "int") filas.push({ k: "i" + f.fecha, tipo: "int", fecha: f.fecha, interes: f.interes, pagos: int.mapa.get(f.fecha) || [] });
    else filas.push({ k: "p" + f.fecha, tipo: "intpend", fecha: f.fecha, interes: f.interes });
  });
  // Solo si no hay una cuota con esa fecha, el interés no cobrado queda como fila suelta
  anuladosVigentes(cl).filter((a) => /^\d{4}-\d{2}-\d{2}$/.test(a.fecha) && !filas.some((r) => r.tipo === "cuota" && r.fecha === a.fecha)).forEach((a) => {
    filas.push({ k: "n" + a.fecha, tipo: "nocobrado", fecha: a.fecha, monto: Number(a.monto) || 0, cuando: a.cuando });
  });
  const sueltos = [];
  int.sueltos.forEach((p) => {
    const gk = clavePago(p);
    let g = sueltos.find((x) => x.gk === gk);
    if (!g) { g = { gk, fecha: p.fecha, pagos: [] }; sueltos.push(g); }
    g.pagos.push(p);
  });
  sueltos.forEach((g) => filas.push({ k: "s" + g.gk, tipo: "int", suelto: true, fecha: g.fecha, interes: g.pagos.reduce((t, p) => t + p.monto, 0), pagos: g.pagos }));
  if (cap.favor.length) filas.push({ k: "favor", tipo: "favor", fecha: "9999-12-31", segs: cap.favor, monto: cap.favor.reduce((t, x) => t + x.monto, 0) });
  return filas.sort((a, b) => _porFecha(a.fecha, b.fecha));
}
function toggleFila(k) { ui.filaAbierta = ui.filaAbierta === k ? null : k; render(); }

function filaHistorial(cl, r, cols) {
  let c1 = "", c2 = r.tipo === "favor" ? "" : dm(r.fecha), c3 = "", c4 = "", bg = "", clic = true;
  if (r.tipo === "cuota") {
    const f = r.f;
    let estado, col;
    const ultPago = r.segs.length ? r.segs.map((x) => x.p.fecha).sort().pop() : null;
    if (f.completa) {
      estado = f.tardio ? `Pagada el ${ultPago ? dm(ultPago) : "—"} · con atraso` : "Pagada";
      col = C.green;
      if (r.anulado) { estado += " · sin cobrar interés"; col = C.muted; }
    }
    else if (f.parcial) { estado = `Parcial · falta ${cop(f.saldo)}`; col = f.vencida ? C.red : C.goldText; }
    else if (f.vencida) { estado = "Vencida"; col = C.red; }
    else { estado = "Pendiente"; col = C.muted; }
    c1 = `<span style="color:${C.muted};font-weight:700;">${f.n}</span>`;
    c3 = `<div style="font-variant-numeric:tabular-nums;color:${f.abono ? C.green : C.muted};">${f.abono ? cop(f.abono) : "$ -"}</div><div style="font-size:12px;color:${col};font-weight:${f.completa ? 500 : 700};">${estado}</div>`;
    c4 = iconosMedio(r.segs.map((x) => x.p.medioPago || "efectivo"));
    clic = r.segs.length > 0;
  } else if (r.tipo === "int") {
    c1 = `<span style="color:${C.goldText};font-weight:700;">Int.</span>`;
    c3 = `<div style="font-variant-numeric:tabular-nums;color:${C.goldText};">${r.interes ? cop(r.interes) : "$ -"}</div><div style="font-size:12px;color:${C.goldText};font-weight:700;">Interés pagado</div>`;
    c4 = iconosMedio(r.pagos.map((p) => p.medioPago || "efectivo"));
    clic = r.pagos.length > 0;
  } else if (r.tipo === "intpend") {
    bg = C.redSoft;
    c1 = `<span style="color:${C.goldText};font-weight:700;">Int.</span>`;
    c3 = `<div style="font-variant-numeric:tabular-nums;color:${C.red};">Debe ${cop(r.interes)}</div><div style="font-size:12px;color:${C.red};font-weight:700;">Interés pendiente</div>`;
  } else if (r.tipo === "nocobrado") {
    bg = C.surface2;
    c1 = `<span style="color:${C.muted};font-weight:700;">Int.</span>`;
    c3 = `<div style="font-variant-numeric:tabular-nums;color:${C.muted};">${cop(r.monto)}</div><div style="font-size:12px;color:${C.muted};font-weight:700;">No cobrado</div>`;
  } else {
    c1 = `<span style="color:${C.goldText};font-weight:700;">+</span>`;
    c3 = `<div style="font-variant-numeric:tabular-nums;color:${C.goldText};">${cop(r.monto)}</div><div style="font-size:12px;color:${C.goldText};font-weight:700;">A favor (pagado de más)</div>`;
    c4 = iconosMedio(r.segs.map((x) => x.p.medioPago || "efectivo"));
  }
  const abierta = ui.filaAbierta === r.k;
  return `<div ${clic ? `onclick="toggleFila('${r.k}')"` : ""} style="display:grid;grid-template-columns:${cols};gap:6px;padding:10px 12px;font-size:13px;border-bottom:1px solid ${C.surface2};align-items:center;${bg ? "background:" + bg + ";" : ""}${clic ? "cursor:pointer;" : ""}">
      <div>${c1}</div><div>${c2}</div><div style="min-width:0;">${c3}</div>
      <div style="text-align:right;font-size:14px;color:${C.muted};">${c4 || (clic ? (abierta ? "⌃" : "›") : "")}</div>
    </div>${abierta ? detalleFila(cl, r) : ""}`;
}

function detalleFila(cl, r) {
  let inner = "";
  const vistos = new Set();
  if (r.tipo === "cuota" || r.tipo === "favor") {
    r.segs.forEach((x) => { const gk = clavePago(x.p); if (vistos.has(gk)) return; vistos.add(gk); inner += detalleGrupoCap(cl, gk); });
    if (r.anulado) {
      inner += `<div style="margin-top:8px;padding-top:8px;border-top:1px solid ${C.border};font-size:13px;color:${C.text};margin-bottom:8px;">Pagó con atraso y <b>no se cobró ${cop(Number(r.anulado.monto) || 0)}</b> de interés${/^\d{4}-\d{2}-\d{2}$/.test(r.anulado.cuando || "") ? " (anotado el " + fechaCorta(r.anulado.cuando) + ")" : ""}.</div>
        <button onclick="cobrarInteresDeNuevo('${cl.id}','${r.anulado.fecha}')" style="background:${C.surface};color:${C.text};border:1.5px solid ${C.border};border-radius:999px;padding:8px 14px;font-weight:700;font-size:12.5px;font-family:inherit;cursor:pointer;">Volver a cobrar</button>`;
    }
  } else if (r.tipo === "int") {
    r.pagos.forEach((p) => { const gk = clavePago(p); if (vistos.has(gk)) return; vistos.add(gk); inner += detalleGrupoInt(cl, gk); });
  } else if (r.tipo === "intpend") {
    inner = `<div style="font-size:13px;color:${C.text};margin-bottom:8px;">Debe <b style="color:${C.red};">${cop(r.interes)}</b> de interés del ${dm(r.fecha)}.</div>${ghostBtn("Registrar pago de este interés", "abrirPago('interes')")}`;
  } else if (r.tipo === "nocobrado") {
    inner = `<div style="font-size:13px;color:${C.text};margin-bottom:8px;">Pagó con atraso y no se cobró este interés${/^\d{4}-\d{2}-\d{2}$/.test(r.cuando || "") ? " (anotado el " + fechaCorta(r.cuando) + ")" : ""}.</div>
      <button onclick="cobrarInteresDeNuevo('${cl.id}','${r.fecha}')" style="background:${C.surface};color:${C.text};border:1.5px solid ${C.border};border-radius:999px;padding:8px 14px;font-weight:700;font-size:12.5px;font-family:inherit;cursor:pointer;">Volver a cobrar</button>`;
  }
  return `<div style="padding:10px 12px 12px;background:${C.surface2};border-bottom:1px solid ${C.border};">${inner}</div>`;
}

// Un pago a capital (puede tener efectivo + transferencia): vista y edición
function detalleGrupoCap(cl, gk) {
  const g = buscarGrupo(cl, "cuotasCapital", gk);
  if (!g) return "";
  const partes = g.partes;
  const fecha = partes[0].fecha;
  const total = partes.reduce((s, p) => s + p.monto, 0);
  if (ui.editPagoCapId === gk) {
    return `<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:8px;">
      ${campoEdit("Fecha en que pagó", inputHtml("f-epc-fecha-" + gk, "", 'type="date" value="' + fecha + '"'))}
      ${camposReparto("f-epc", gk, partes)}
      <div style="display:flex;gap:8px;">${primaryBtn("Guardar", "savePagoCap('" + cl.id + "','" + gk + "')")}${ghostBtn("Cancelar", "toggleEditPagoCap('" + gk + "')", false)}</div>
    </div>`;
  }
  const detalle = partes[0].detalle;
  const ajustes = partes.flatMap((p) => p.ajustes || []);
  const ult = ajustes.length ? ajustes[ajustes.length - 1] : null;
  return `<div style="display:grid;grid-template-columns:1fr 26px 26px;align-items:center;gap:4px;margin-bottom:6px;">
    <div style="min-width:0;">
      <div style="font-size:13px;">Pago a capital · <b>${fechaCorta(fecha)}</b> · <span style="color:${C.green};font-weight:700;font-variant-numeric:tabular-nums;">${cop(total)}</span></div>
      <div style="font-size:12px;color:${C.muted};margin-top:2px;">${partes.map((p) => cop(p.monto) + " " + medioTexto(p.medioPago).toLowerCase()).join(" + ")}${detalle ? " · " + esc(detalle) : ""}</div>
      ${ult ? `<div style="font-size:11px;color:${C.goldText};margin-top:2px;">Corregido el ${fechaCorta(ult.cuando)} (${esc(ult.texto)})</div>` : ""}
    </div>
    <button onclick="toggleEditPagoCap('${gk}')" aria-label="Editar" style="background:none;border:none;color:${C.gold};cursor:pointer;font-size:15px;">✎</button>
    ${g.viejo ? "<span></span>" : `<button onclick="removePagoCap('${cl.id}','${gk}')" aria-label="Borrar" style="background:none;border:none;color:${C.muted};cursor:pointer;font-size:17px;">×</button>`}
  </div>`;
}
// Un pago de interés (también puede ser efectivo + transferencia)
function detalleGrupoInt(cl, gk) {
  const g = buscarGrupo(cl, "cuotasInteres", gk);
  if (!g) return "";
  const partes = g.partes;
  const fecha = partes[0].fecha;
  const total = partes.reduce((s, p) => s + p.monto, 0);
  const periodo = partes[0].periodo || (partes[0].refCuota && partes[0].refCuota.fecha) || "";
  if (ui.editPagoIntId === gk) {
    const verPeriodo = !(partes[0].refCuota && !partes[0].periodo);
    return `<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:8px;">
      ${campoEdit("Fecha en que pagó", inputHtml("f-epi-fecha-" + gk, "", 'type="date" value="' + fecha + '"'))}
      ${camposReparto("f-epi", gk, partes)}
      ${verPeriodo ? campoEdit("Período que cubre", inputHtml("f-epi-periodo-" + gk, "", 'type="date" value="' + (partes[0].periodo || "") + '"')) : ""}
      <div style="display:flex;gap:8px;">${primaryBtn("Guardar", "savePagoInt('" + cl.id + "','" + gk + "')")}${ghostBtn("Cancelar", "toggleEditPagoInt('" + gk + "')", false)}</div>
    </div>`;
  }
  const ajustes = partes.flatMap((p) => p.ajustes || []);
  const ult = ajustes.length ? ajustes[ajustes.length - 1] : null;
  return `<div style="display:grid;grid-template-columns:1fr 26px 26px;align-items:center;gap:4px;margin-bottom:6px;">
    <div style="min-width:0;">
      <div style="font-size:13px;">Pago de interés · <b>${fechaCorta(fecha)}</b> · <span style="color:${C.goldText};font-weight:700;font-variant-numeric:tabular-nums;">${cop(total)}</span></div>
      <div style="font-size:12px;color:${C.muted};margin-top:2px;">${partes.map((p) => cop(p.monto) + " " + medioTexto(p.medioPago).toLowerCase()).join(" + ")}${periodo ? " · cubre el período del " + dm(periodo) : ""}</div>
      ${ult ? `<div style="font-size:11px;color:${C.goldText};margin-top:2px;">Corregido el ${fechaCorta(ult.cuando)} (${esc(ult.texto)})</div>` : ""}
    </div>
    <button onclick="toggleEditPagoInt('${gk}')" aria-label="Editar" style="background:none;border:none;color:${C.goldText};cursor:pointer;font-size:15px;">✎</button>
    ${g.viejo ? "<span></span>" : `<button onclick="removePagoInt('${cl.id}','${gk}')" aria-label="Borrar" style="background:none;border:none;color:${C.muted};cursor:pointer;font-size:17px;">×</button>`}
  </div>`;
}

function renderHistorial(cl) {
  const cal = calendarioCuotas(cl);
  const filas = filasHistorial(cl, cal);
  const cols = "36px 48px 1fr 34px";
  let html = `${seccion("Historial", null, "margin-top:4px;")}
    <div style="background:${C.surface};border-radius:18px;overflow:hidden;margin-bottom:12px;">
    <div style="display:grid;grid-template-columns:${cols};gap:6px;padding:10px 12px;font-size:12px;font-weight:600;color:${C.muted};border-bottom:1px solid ${C.border};"><div>Tipo</div><div>Vence</div><div>Pagado · estado</div><div></div></div>`;
  filas.forEach((r) => { html += filaHistorial(cl, r, cols); });
  if (!cal.filas.length) html += `<div style="padding:12px;font-size:13px;color:${C.muted};">Pon la fecha del préstamo para ver las cuotas.</div>`;
  const capAbonado = cl.cuotasCapital.reduce((t, x) => t + x.monto, 0);
  const intPagado = cl.cuotasInteres.reduce((t, x) => t + x.monto, 0);
  html += `<div style="padding:10px 12px;font-size:12px;color:${C.muted};line-height:1.7;">Capital abonado <b style="color:${C.green};">${cop(capAbonado)}</b> · Falta por pagar <b style="color:${C.text};">${cop(Math.max(cl.calc.capitalAdeudado, 0))}</b>${cl.cuotasInteres.length ? ` · Interés pagado <b style="color:${C.goldText};">${cop(intPagado)}</b>` : ""}<br>💵 efectivo · 🏦 transferencia · toca una fila para ver el detalle</div>
  </div>`;
  return html;
}

// ---------- Registrar pago (capital o interés, en un solo botón) ----------
function abrirPago(t) {
  const cl = state.clientes.find((c) => c.id === ui.selectedCliente);
  if (t === "auto") t = cl && (calendarioCuotas(cl).pendientes || []).length ? "interes" : "capital";
  ui.showAddPagoCap = t === "capital";
  ui.showAddPagoInt = t === "interes";
  render();
  setTimeout(() => { const el = document.getElementById("form-pago"); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 60);
}
function cerrarPago() { ui.showAddPagoCap = false; ui.showAddPagoInt = false; render(); }
function renderRegistrarPago(cl) {
  if (!ui.showAddPagoCap && !ui.showAddPagoInt) return "";   // el botón está en la tarjeta del cliente
  const cal = calendarioCuotas(cl);
  const esInt = !!ui.showAddPagoInt;
  const chip = (activo) => `flex:1;background:${activo ? C.gold : C.surface2};color:${activo ? C.bg : C.text};border:none;border-radius:999px;padding:10px 12px;font-weight:700;font-size:13px;font-family:inherit;cursor:pointer;`;
  const selector = `<div style="display:flex;gap:8px;margin-bottom:12px;">
    <button onclick="abrirPago('capital')" style="${chip(!esInt)}">Cuota (capital)</button>
    <button onclick="abrirPago('interes')" style="${chip(esInt)}">Interés</button></div>`;
  let form;
  if (!esInt) {
    const sig = cal.filas.find((f) => !f.completa);
    const pend = cal.filas.filter((f) => !f.completa && (f.vencida || f === sig));
    const sugerido = sig ? sig.saldo : 0;
    form = `<div style="display:flex;flex-direction:column;gap:10px;">
      ${pend.length ? `<div style="background:${C.surface2};border-radius:12px;padding:10px 12px;font-size:12.5px;">
        <div style="font-weight:700;margin-bottom:4px;">Cuotas pendientes</div>
        ${pend.map((f) => `<div style="display:flex;justify-content:space-between;gap:8px;color:${f.vencida ? C.red : C.text};"><span>${dm(f.fecha)} · ${f.vencida ? "vencida" : "próxima"}</span><b>${cop(f.saldo)}</b></div>`).join("")}
      </div>` : ""}
      <div><div style="font-size:12px;font-weight:600;color:${C.muted};margin-bottom:4px;">Fecha en que paga</div>${inputHtml("f-pc-fecha", "", 'type="date" value="' + hoyISO() + '"')}</div>
      <div style="display:flex;gap:10px;">
        ${campoEdit("En efectivo", inputHtml("f-pc-efe", "0", 'inputmode="numeric" oninput="actualizarVistaPago()" value="' + (sugerido || "") + '"'))}
        ${campoEdit("Transferencia", inputHtml("f-pc-tra", "0", 'inputmode="numeric" oninput="actualizarVistaPago()"'))}
      </div>
      <div id="pc-preview" style="background:${C.greenSoft};border-radius:12px;padding:10px 12px;">${vistaPagoHtml(cl, sugerido, 0)}</div>
      <div style="display:flex;gap:8px;">${primaryBtn("Guardar", "submitPagoCap()")}${ghostBtn("Cancelar", "cerrarPago()", false)}</div>
    </div>`;
  } else {
    const pend0 = cal.pendientes && cal.pendientes[0];
    const sugerido = pend0 ? pend0.interes : (cl.interes || 0);
    const perSug = (pend0 || cal.filas.find((f) => !f.completa) || {}).fecha || "";
    form = `<div style="display:flex;flex-direction:column;gap:10px;">
      ${pend0 ? `<div style="background:${C.redSoft};border-radius:12px;padding:10px 12px;font-size:12.5px;color:${C.red};font-weight:700;">Interés pendiente: ${cop(cl.calc.interesPendiente || 0)}</div>` : ""}
      <div><div style="font-size:12px;font-weight:600;color:${C.muted};margin-bottom:4px;">Fecha en que paga</div>${inputHtml("f-pi-fecha", "", 'type="date" value="' + hoyISO() + '"')}</div>
      <div style="display:flex;gap:10px;">
        ${campoEdit("En efectivo", inputHtml("f-pi-efe", "0", 'inputmode="numeric"' + (sugerido ? ' value="' + sugerido + '"' : "")))}
        ${campoEdit("Transferencia", inputHtml("f-pi-tra", "0", 'inputmode="numeric"'))}
      </div>
      <div><div style="font-size:12px;font-weight:600;color:${C.muted};margin-bottom:4px;">¿Qué período cubre este interés?</div>${inputHtml("f-pi-periodo", "", 'type="date" value="' + perSug + '"')}</div>
      <div style="display:flex;gap:8px;">${primaryBtn("Guardar", "submitPagoInt()")}${ghostBtn("Cancelar", "cerrarPago()", false)}</div>
    </div>`;
  }
  return `<div id="form-pago" style="margin-bottom:20px;">${card(selector + form)}</div>`;
}

// ---------- Fechas para el filtro de la Caja ----------
function fechaISODe(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function hoyMasDias(n) { const d = new Date(); d.setDate(d.getDate() + n); return fechaISODe(d); }
function inicioMesActual() { const d = new Date(); return fechaISODe(new Date(d.getFullYear(), d.getMonth(), 1)); }
function finMesActual() { const d = new Date(); return fechaISODe(new Date(d.getFullYear(), d.getMonth() + 1, 0)); }
function finMesAnterior() { const d = new Date(); return fechaISODe(new Date(d.getFullYear(), d.getMonth(), 0)); }
function setCajaRango(desde, hasta) { ui.cajaDesde = desde || ""; ui.cajaHasta = hasta || ""; render(); }
function cajaPreset(k) {
  if (k === "hoy") setCajaRango(hoyISO(), hoyISO());
  else if (k === "ayer") setCajaRango(hoyMasDias(-1), hoyMasDias(-1));
  else if (k === "mes") setCajaRango(inicioMesActual(), finMesActual());
  else setCajaRango("", "");
}
// Si el usuario no ha elegido nada, la Caja abre mostrando solo el día de hoy (Desde = Hasta = hoy).
// "Todo" guarda fechas vacías a propósito, por eso se distingue "sin elegir" (undefined) de "vacío".
function rangoCaja() {
  if (ui.cajaDesde === undefined && ui.cajaHasta === undefined) return { desde: hoyISO(), hasta: hoyISO() };
  return { desde: ui.cajaDesde || "", hasta: ui.cajaHasta || "" };
}
function cambiarCajaFecha(cual, val) {
  const r = rangoCaja();
  let d = r.desde, h = r.hasta;
  if (cual === "desde") { d = val || ""; if (val && h && val > h) h = val; }
  else { h = val || ""; if (val && d && val < d) d = val; }
  ui.cajaDesde = d; ui.cajaHasta = h;
  render();
}

function renderCaja() {
  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
  const movs = state.movimientos.slice().sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  let saldo = 0;
  const filas = movs.map((m) => { saldo += m.ingreso - m.gasto; return { ...m, saldo }; });
  const saldoTotal = filas.length ? filas[filas.length - 1].saldo : 0;

  // Filtro por fechas (Desde / Hasta). Vacío = se ve todo.
  const { desde, hasta } = rangoCaja();
  const hayRango = !!(desde || hasta);
  const esHoy = desde === hoyISO() && hasta === hoyISO();
  const filasMostradas = filas.filter((m) => (!desde || m.fecha >= desde) && (!hasta || m.fecha <= hasta));

  let saldoInicial = 0;
  if (desde) {
    const antes = filas.filter((m) => m.fecha < desde);
    saldoInicial = antes.length ? antes[antes.length - 1].saldo : 0;
  }
  // Los "Saldo de cierre" (resumen de meses viejos) no cuentan como ingresos ni gastos del período.
  const reales = filasMostradas.filter((m) => !m.cierre);
  const ingresosPeriodo = reales.reduce((s, m) => s + m.ingreso, 0);
  const gastosPeriodo = reales.reduce((s, m) => s + m.gasto, 0);
  const saldoFinalPeriodo = filasMostradas.length ? filasMostradas[filasMostradas.length - 1].saldo : saldoInicial;
  // Saldo por medio de pago: se calcula sobre TODOS los movimientos (no
  // solo el período filtrado), porque representa cuánto tienes en mano
  // ahora mismo en efectivo vs. en la cuenta bancaria.
  const saldoEfectivo = filas.reduce((s, m) => s + ((m.medioPago || "efectivo") === "efectivo" ? m.ingreso - m.gasto : 0), 0);
  const saldoTransferencia = filas.reduce((s, m) => s + ((m.medioPago || "efectivo") === "transferencia" ? m.ingreso - m.gasto : 0), 0);

  // --- Saldo grande ---
  const textoRango = `${desde ? fechaMuyCorta(desde) : "el inicio"} al ${hasta ? fechaMuyCorta(hasta) : "hoy"}`;
  let html = card(`<div style="font-size:13px;font-weight:600;color:${C.muted};">Saldo actual (total)</div>
    <div style="font-size:30px;font-weight:700;margin-top:2px;color:${saldoTotal >= 0 ? C.green : C.red};font-variant-numeric:tabular-nums;">${cop(saldoTotal)}</div>
    <div style="display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13px;margin-top:8px;"><span>💵 Efectivo <b>${cop(saldoEfectivo)}</b></span><span>🏦 Transferencias <b>${cop(saldoTransferencia)}</b></span></div>
    ${hayRango ? `<div style="font-size:12px;color:${C.muted};margin-top:6px;">Del ${esc(textoRango)}: empezó con ${cop(saldoInicial)} y cerró con ${cop(saldoFinalPeriodo)}</div>` : ""}`,
    "margin-bottom:14px;border-radius:24px;padding:20px;");

  // --- Botones Ingreso / Gasto ---
  const btnMov = (tipo, texto, fg, bg) => `<button onclick="nuevoMov('${tipo}')" style="background:${bg};color:${fg};border:none;border-radius:999px;padding:12px;font-weight:700;font-size:15px;font-family:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;">${ico("mas", 17)} ${texto}</button>`;
  html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px;">
    ${btnMov("ingreso", "Ingreso", C.green, "#E4F1E8")}
    ${btnMov("gasto", "Gasto", C.red, C.redSoft)}
  </div>`;

  // --- Cierre de caja: contar el efectivo y comparar con lo que debería haber ---
  html += `<button onclick="toggleCuadre()" style="width:100%;display:flex;align-items:center;justify-content:center;gap:8px;background:${C.gold};color:${C.bg};border:none;border-radius:999px;padding:13px;font-weight:700;font-size:15px;font-family:inherit;cursor:pointer;margin:-4px 0 12px;">${ico("candado", 18)} Cierre de caja</button>`;
  if (ui.showCuadre) html += htmlCuadre();

  if (ui.showAddMov) {
    const esIng = ui.movTipo !== "gasto";
    html += card(`<div style="font-size:15px;font-weight:700;margin-bottom:12px;color:${esIng ? C.green : C.red};">${esIng ? "Nuevo ingreso" : "Nuevo gasto"}</div>
      <div style="display:flex;flex-direction:column;gap:10px;">
      <div style="display:flex;gap:10px;">${inputHtml("f-mov-fecha", "", 'type="date" value="' + hoyISO() + '"')}${inputHtml("f-mov-monto", "Monto", 'inputmode="numeric"')}</div>
      ${inputHtml("f-mov-concepto", esIng ? "Concepto (Pagaron, Intereses…)" : "Concepto (Préstamo, Inversión…)")}
      ${selectMedioPago("f-mov-medio", "efectivo")}
      ${inputHtml("f-mov-obs", "Observaciones (opcional)")}
      <div style="display:flex;gap:8px;">${primaryBtn("Guardar", "submitAddMov()")}${ghostBtn("Cancelar", "toggleAddMov()", false)}</div>
    </div>`, "margin-bottom:16px;");
  }

  // --- Filtro por fechas: botones rápidos + Desde / Hasta ---
  const hoy = hoyISO();
  const activo = {
    hoy: desde === hoy && hasta === hoy,
    ayer: desde === hoyMasDias(-1) && hasta === hoyMasDias(-1),
    mes: desde === inicioMesActual() && hasta === finMesActual(),
    todo: !hayRango,
  };
  html += `<div style="display:flex;gap:8px;overflow-x:auto;margin-bottom:12px;padding-bottom:2px;">
    <button onclick="cajaPreset('hoy')" style="${chipEstilo(activo.hoy)}">Hoy</button>
    <button onclick="cajaPreset('ayer')" style="${chipEstilo(activo.ayer)}">Ayer</button>
    <button onclick="cajaPreset('mes')" style="${chipEstilo(activo.mes)}">Este mes</button>
    <button onclick="cajaPreset('todo')" style="${chipEstilo(activo.todo)}">Todo</button>
  </div>`;
  // --- Fechas y resumen: plegados para que la Caja quede corta ---
  html += `<button onclick="toggleResumenCaja()" style="width:100%;background:none;border:1px solid ${C.dLine};border-radius:999px;padding:10px;margin-bottom:14px;color:${C.dText};font-weight:700;font-size:13px;font-family:inherit;cursor:pointer;">${ui.verResumenCaja ? "Ocultar fechas y resumen ▲" : "Ver fechas y resumen ▼"}</button>`;
  if (ui.verResumenCaja) {
  html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
    <div><div style="font-size:12.5px;font-weight:600;color:${C.dMuted};margin-bottom:5px;">Desde</div>${inputHtml("f-caja-desde", "", 'type="date" value="' + desde + '" onchange="cambiarCajaFecha(\'desde\', this.value)"')}</div>
    <div><div style="font-size:12.5px;font-weight:600;color:${C.dMuted};margin-bottom:5px;">Hasta</div>${inputHtml("f-caja-hasta", "", 'type="date" value="' + hasta + '" onchange="cambiarCajaFecha(\'hasta\', this.value)"')}</div>
  </div>`;

  // --- Ingresos y gastos del período ---
  const sufijo = esHoy ? "de hoy" : hayRango ? "del período" : "(total)";
  const mini = (label, valor, color, icono) => `<div style="background:${C.surface};border-radius:18px;padding:14px;min-width:0;display:flex;flex-direction:column;justify-content:space-between;gap:6px;">
    <div style="display:flex;align-items:center;gap:8px;">${icono || ""}<div style="font-size:12px;font-weight:600;color:${C.muted};">${label}</div></div>
    <div style="font-size:17px;font-weight:700;color:${color};font-variant-numeric:tabular-nums;overflow-wrap:anywhere;">${valor}</div></div>`;
  html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
    ${mini("Ingresos " + sufijo, cop(ingresosPeriodo), C.green)}
    ${mini("Gastos " + sufijo, cop(gastosPeriodo), C.red)}
  </div>`;
  // --- Resumen: el período elegido o, si se ve todo, el mes actual ---
  const mesActual = hoyISO().slice(0, 7);
  const movMes = hayRango ? filasMostradas : filas.filter((m) => m.fecha.slice(0, 7) === mesActual);
  const prestadoMes = movMes.filter((m) => norm(m.concepto) === "PRESTAMO").reduce((s, m) => s + m.gasto, 0);
  const cobradoMes = movMes.filter((m) => norm(m.concepto) === "PAGARON" || norm(m.concepto) === "INTERESES").reduce((s, m) => s + m.ingreso, 0);
  const nuevosMes = state.clientes.map((c) => anteriores(c).length ? c.anteriores[0].datos : c).filter((c) => hayRango ? ((!desde || (c.fechaInicio || "") >= desde) && (!hasta || (c.fechaInicio || "") <= hasta)) : (c.fechaInicio || "").slice(0, 7) === mesActual).length;
  const pagosMes = movMes.filter((m) => norm(m.concepto) === "PAGARON" || norm(m.concepto) === "INTERESES").length;
  html += card(`<div style="font-size:14px;font-weight:700;margin-bottom:14px;">${esHoy ? "Resumen de hoy" : hayRango ? "Resumen del período" : "Resumen de " + esc(mesLabel(mesActual))}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px 14px;">
        ${stat("Prestado", cop(prestadoMes), C.red)}
        ${stat("Cobrado", cop(cobradoMes), C.green)}
        ${stat("Préstamos nuevos", nuevosMes)}
        ${stat("Pagos recibidos", pagosMes)}
      </div>
      <div style="margin-top:14px;font-size:12.5px;color:${C.muted};">Cobrado − prestado: <b style="color:${cobradoMes - prestadoMes >= 0 ? C.green : C.red};">${cop(cobradoMes - prestadoMes)}</b></div>`,
    "margin-bottom:14px;");

  }

  // --- Lista de movimientos (lo más reciente arriba) ---
  html += `<div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:10px;gap:8px;">
    <span style="font-size:14px;font-weight:700;color:${C.dText};">Movimientos (${filasMostradas.length})</span>
    <span style="font-size:12px;color:${C.dMuted};">Toca uno para editar</span></div>`;
  if (!filasMostradas.length) html += `<div style="font-size:13px;color:${C.dMuted};">Sin movimientos en este período.</div>`;
  html += `<div style="display:flex;flex-direction:column;gap:8px;">`;
  [...filasMostradas].reverse().forEach((m) => {
    if (ui.editMovId === m.id) {
      html += card(`<div style="display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;gap:8px;">${campoEdit("Fecha", inputHtml("f-emov-fecha-" + m.id, "", 'type="date" value="' + m.fecha + '"'))}${campoEdit("Concepto", inputHtml("f-emov-concepto-" + m.id, "Concepto", 'value="' + esc(m.concepto) + '"'))}</div>
          <div style="display:flex;gap:8px;">${campoEdit("Gasto", inputHtml("f-emov-gasto-" + m.id, "Gasto", 'inputmode="numeric" value="' + (m.gasto || "") + '"'))}${campoEdit("Ingreso", inputHtml("f-emov-ingreso-" + m.id, "Ingreso", 'inputmode="numeric" value="' + (m.ingreso || "") + '"'))}</div>
          ${campoEdit("Pagado por", selectMedioPago("f-emov-medio-" + m.id, m.medioPago || "efectivo"))}
          ${campoEdit("Observaciones", inputHtml("f-emov-obs-" + m.id, "Observaciones", 'value="' + esc(m.obs || "") + '"'))}
          <div style="display:flex;gap:8px;flex-wrap:wrap;">${primaryBtn("Guardar", "saveMov('" + m.id + "')")}${ghostBtn("Cancelar", "toggleEditMov('" + m.id + "')", false)}
            <button onclick="removeMovimiento('${m.id}')" style="background:${C.redSoft};color:${C.red};border:none;border-radius:999px;padding:11px 20px;font-weight:700;font-size:14px;font-family:inherit;cursor:pointer;">Eliminar</button></div>
        </div>`, "padding:14px;");
    } else {
      const neto = m.ingreso - m.gasto;
      const esIng = neto >= 0;
      const col = m.cierre ? C.goldText : esIng ? C.green : C.red;
      html += `<button onclick="toggleEditMov('${m.id}')" style="width:100%;text-align:left;border:none;background:${C.surface};border-left:4px solid ${col};border-radius:16px;padding:12px;display:flex;align-items:center;gap:10px;cursor:pointer;font-family:inherit;color:${C.text};">
        <span style="width:32px;height:32px;border-radius:50%;background:${m.cierre ? "#FBF3E1" : esIng ? C.greenSoft : C.redSoft};display:flex;align-items:center;justify-content:center;flex-shrink:0;">${ico(m.cierre ? "candado" : esIng ? "sube" : "baja", 16, col)}</span>
        <span style="flex:1;min-width:0;">
          <span style="display:block;font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(conceptoBonito(m.concepto))}${m.obs ? `<span style="font-weight:400;color:${C.muted};"> · ${esc(["PRESTAMO", "PAGARON", "INTERESES"].includes(norm(m.concepto)) ? nombreBonito(m.obs) : capital(m.obs))}</span>` : ""}</span>
          <span style="display:block;font-size:12px;color:${C.muted};margin-top:2px;">${fechaCorta(m.fecha)} · ${medioTexto(m.medioPago)}${m.detalle ? " · " + esc(m.detalle) : ""}</span>
        </span>
        <span style="text-align:right;flex-shrink:0;">
          <span style="display:block;font-size:15px;font-weight:700;color:${col};font-variant-numeric:tabular-nums;white-space:nowrap;">${esIng ? "+" : "−"}${cop(Math.abs(neto))}</span>
          <span style="display:block;font-size:11px;color:${C.muted};margin-top:2px;font-variant-numeric:tabular-nums;">Saldo ${cop(m.saldo)}</span>
        </span>
      </button>`;
    }
  });
  html += `</div>`;

  html += `<button onclick="toggleCierre()" style="width:100%;display:flex;align-items:center;justify-content:center;gap:8px;background:${C.greenSoft};color:${C.green};border:none;border-radius:999px;padding:13px;font-weight:700;font-size:15px;font-family:inherit;cursor:pointer;margin:20px 0 16px;">${ico("candado", 18)} Limpiar movimientos viejos</button>`;

  if (ui.showCierre) {
    const cf = ui.cierreFecha || finMesAnterior();
    const aBorrar = filas.filter((m) => m.fecha <= cf);
    const netoMedio = (medio) => aBorrar.filter((m) => (m.medioPago || "efectivo") === medio).reduce((s, m) => s + m.ingreso - m.gasto, 0);
    html += card(`<div style="font-size:15px;font-weight:700;margin-bottom:6px;">Limpiar movimientos viejos</div>
      <div style="font-size:12.5px;color:${C.muted};margin-bottom:12px;">Borra los movimientos viejos para que la Caja no se llene. <b>Tu saldo no cambia</b>: todo lo anterior queda resumido en un solo movimiento de “Saldo de cierre”.</div>
      <div style="font-size:12.5px;font-weight:600;color:${C.muted};margin-bottom:5px;">Borrar movimientos hasta (incluye ese día)</div>
      ${inputHtml("f-cierre-fecha", "", 'type="date" max="' + hoyISO() + '" value="' + cf + '" onchange="setCierreFecha(this.value)"')}
      <div style="background:${C.surface2};border-radius:14px;padding:12px;margin:12px 0;font-size:13px;line-height:1.5;">
        ${aBorrar.length
          ? `Se borrarán <b>${aBorrar.length}</b> movimiento${aBorrar.length === 1 ? "" : "s"}.<br>Quedará un saldo de cierre de <b>${cop(netoMedio("efectivo"))}</b> en efectivo y <b>${cop(netoMedio("transferencia"))}</b> en transferencias.<br>Tu saldo total sigue en <b style="color:${saldoTotal >= 0 ? C.green : C.red};">${cop(saldoTotal)}</b>.`
          : `No hay movimientos hasta esa fecha.`}
      </div>
      <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin-bottom:14px;cursor:pointer;"><input type="checkbox" ${ui.cierreBackup !== false ? "checked" : ""} onchange="setCierreBackup(this.checked)" style="width:18px;height:18px;accent-color:${C.green};" /> Descargar una copia de seguridad antes de borrar</label>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">${primaryBtn("Limpiar", "hacerCierre()")}${ghostBtn("Cancelar", "toggleCierre()", false)}</div>`, "margin-bottom:16px;");
  }

  return html;
}

function toggleResumenCaja() { ui.verResumenCaja = !ui.verResumenCaja; render(); }
function toggleCierre() { ui.showCierre = !ui.showCierre; ui.cierreFecha = ""; render(); }
function setCierreFecha(v) { ui.cierreFecha = v || ""; render(); }
function setCierreBackup(v) { ui.cierreBackup = !!v; }
function hacerCierre() {
  const cf = ui.cierreFecha || finMesAnterior();
  const aBorrar = state.movimientos.filter((m) => m.fecha <= cf);
  if (!aBorrar.length) { alert("No hay movimientos hasta esa fecha."); return; }
  const neto = (medio) => aBorrar.filter((m) => (m.medioPago || "efectivo") === medio).reduce((s, m) => s + m.ingreso - m.gasto, 0);
  const saldoAntes = state.movimientos.reduce((s, m) => s + m.ingreso - m.gasto, 0);
  if (!confirm(`Se borrarán ${aBorrar.length} movimientos hasta el ${fechaCorta(cf)}. Tu saldo seguirá siendo ${cop(saldoAntes)}. ¿Hacer el cierre?`)) return;
  if (ui.cierreBackup !== false) exportData();
  const ids = new Set(aBorrar.map((m) => m.id));
  const nuevos = [];
  ["efectivo", "transferencia"].forEach((medio) => {
    const n = neto(medio);
    if (n !== 0) nuevos.push({ id: uid(), fecha: cf, concepto: "Saldo de cierre", ingreso: n > 0 ? n : 0, gasto: n < 0 ? -n : 0, obs: "Hasta " + fechaCorta(cf), medioPago: medio, cierre: true });
  });
  state.movimientos = [...nuevos, ...state.movimientos.filter((m) => !ids.has(m.id))];
  ui.showCierre = false; ui.editMovId = null;
  guardarPapelera("cierre", { borrados: aBorrar, nuevosIds: nuevos.map((n) => n.id) }, `Limpieza hecha: ${aBorrar.length} movimientos resumidos.`);
  save(); render();
}

function campoEdit(titulo, html) {
  return `<div style="flex:1;min-width:0;"><div style="font-size:12px;font-weight:600;color:${C.muted};margin-bottom:4px;">${titulo}</div>${html}</div>`;
}

function nuevoMov(tipo) {
  ui.movTipo = tipo;
  ui.showAddMov = true;
  render();
  const el = document.getElementById("f-mov-monto");
  if (el) { el.focus(); el.scrollIntoView({ block: "center" }); }
}

function render() {
  try { sincronizarTodo(); } catch (e) { /* si algo falla, la pantalla se dibuja igual */ }
  // Como toda la pantalla se repinta con innerHTML, si el usuario está
  // escribiendo en un input (ej. el buscador) hay que devolverle el foco
  // y la posición del cursor después de repintar, o parecería que la
  // app "se traba" tras cada letra.
  const activo = document.activeElement;
  const activoId = activo && activo.id;
  const activoSel = activo && typeof activo.selectionStart === "number" ? activo.selectionStart : null;

  let body;
  if (ui.tab === "dashboard") body = renderDashboard();
  else if (ui.tab === "clientes") body = renderClientes();
  else if (ui.tab === "mas") body = renderMas();
  else body = renderCaja();

  const subtitulo = (TABS.find((t) => t[0] === ui.tab) || TABS[2])[3];
  const fechaHoy = capital(new Date().toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" }));

  document.getElementById("root").innerHTML = `
    <header style="position:sticky;top:0;z-index:15;background:${C.bg};border-bottom:1px solid ${C.dLine};padding:calc(14px + env(safe-area-inset-top,0px)) 18px 12px;">
      <div style="max-width:640px;margin:0 auto;display:flex;align-items:center;gap:10px;">
        <div style="width:42px;height:42px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#FFE39A,#D9952B);color:${C.bg};display:flex;align-items:center;justify-content:center;font-family:${FONT_D};font-size:22px;font-weight:700;flex-shrink:0;">$</div>
        <div style="flex:1;min-width:0;">
          <div style="font-family:${FONT_D};font-size:22px;font-weight:700;color:#F2A93B;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:55vw;">${esc((state.meta && state.meta.negocio) || "Préstamos")}</div>
          <div style="font-size:13px;color:${C.dMuted};margin-top:3px;">${subtitulo}</div>
        </div>
        <div style="font-size:12px;color:${C.dMuted};text-align:right;">${fechaHoy}</div>
      </div>
    </header>
    <main style="max-width:640px;margin:0 auto;padding:16px 18px 110px;">
      ${body}
    </main>
    ${renderTabs()}
    ${renderPapelera()}
    ${renderModalPago()}
    ${renderEstadoCuenta()}`;

  const hdr = document.querySelector("header");
  if (hdr) document.documentElement.style.setProperty("--hdr", hdr.offsetHeight + "px");

  if (activoId) {
    const restaurado = document.getElementById(activoId);
    if (restaurado) {
      restaurado.focus();
      if (activoSel !== null && typeof restaurado.setSelectionRange === "function") {
        try { restaurado.setSelectionRange(activoSel, activoSel); } catch (e) { /* ignore */ }
      }
    }
  }
}

// ---------- 9. Copia de seguridad en Drive -> ver respaldo.js ----------

// ---------- Cierre de caja: conteo de efectivo ----------
// Compara el efectivo que dice la app con el que cuentas en la mano.
// Solo cuenta los movimientos en efectivo (las transferencias no se cuentan con la mano).
function esperadoEfectivo() {
  return state.movimientos.filter((m) => (m.medioPago || "efectivo") === "efectivo").reduce((t, m) => t + (m.ingreso || 0) - (m.gasto || 0), 0);
}
function textoCuadre(dif) {
  if (dif === 0) return { t: "✓ La caja cuadra", c: C.green };
  return dif > 0 ? { t: "Sobran " + cop(dif), c: C.goldText } : { t: "Faltan " + cop(-dif), c: C.red };
}
function toggleCuadre() { ui.showCuadre = !ui.showCuadre; render(); }
function calcCuadre() {
  const el = document.getElementById("f-cuadre-contado"), res = document.getElementById("cuadre-res");
  if (!el || !res) return;
  if (!String(el.value).replace(/[^\d]/g, "")) { res.style.color = C.muted; res.innerHTML = "Escribe cuánto efectivo contaste."; return; }
  const r = textoCuadre(numDe("f-cuadre-contado") - esperadoEfectivo());
  res.style.color = r.c; res.innerHTML = esc(r.t);
}
function guardarCuadre() {
  const el = document.getElementById("f-cuadre-contado");
  if (!el || !String(el.value).replace(/[^\d]/g, "")) { alert("Escribe cuánto efectivo contaste."); return; }
  const nota = ((document.getElementById("f-cuadre-nota") || {}).value || "").trim();
  const c = { id: uid(), fecha: hoyISO(), hora: new Date().toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" }), esperado: esperadoEfectivo(), contado: numDe("f-cuadre-contado"), nota };
  state.cierres.push(c);
  ui.showCuadre = false;
  save();
  guardarPapelera("cuadreNuevo", { id: c.id }, "Cierre guardado: " + textoCuadre(c.contado - c.esperado).t.replace("✓ ", ""));
  render();
}
function removeCuadre(id) {
  const c = state.cierres.find((x) => x.id === id);
  if (!c) return;
  state.cierres = state.cierres.filter((x) => x.id !== id);
  save();
  guardarPapelera("cuadre", { c }, "Cierre del " + fechaCorta(c.fecha) + " eliminado.");
  render();
}
function htmlCuadre() {
  const esp = esperadoEfectivo();
  const hist = state.cierres.slice().sort((a, b) => ((b.fecha + " " + b.id) < (a.fecha + " " + a.id) ? -1 : 1)).slice(0, 10);
  const filas = hist.map((c) => {
    const r = textoCuadre(c.contado - c.esperado);
    return `<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid ${C.border};">
      <div style="flex:1;min-width:0;">
        <div style="font-size:13px;font-weight:600;">${fechaCorta(c.fecha)} · ${esc(c.hora || "")}</div>
        <div style="font-size:12px;color:${C.muted};">Debía haber ${cop(c.esperado)} · Contado ${cop(c.contado)}${c.nota ? " · " + esc(c.nota) : ""}</div>
      </div>
      <div style="font-size:12.5px;font-weight:700;color:${r.c};white-space:nowrap;">${esc(r.t.replace("✓ ", ""))}</div>
      <button class="del-btn" onclick="removeCuadre('${c.id}')" style="background:transparent;border:none;color:${C.muted};font-size:18px;cursor:pointer;padding:4px 8px;border-radius:8px;" aria-label="Eliminar">✕</button>
    </div>`;
  }).join("");
  return card(`<div style="font-size:15px;font-weight:700;margin-bottom:6px;">Cierre de caja</div>
    <div style="font-size:12.5px;color:${C.muted};margin-bottom:12px;">Cuenta el efectivo que tienes en la mano y compáralo con lo que dice la app. Las transferencias no se cuentan.</div>
    <div style="background:${C.surface2};border-radius:14px;padding:12px;margin-bottom:12px;">
      <div style="font-size:12px;color:${C.muted};">Efectivo que debería haber</div>
      <div style="font-size:22px;font-weight:700;">${cop(esp)}</div>
    </div>
    <div style="font-size:12.5px;font-weight:600;color:${C.muted};margin-bottom:5px;">Efectivo que contaste</div>
    ${inputHtml("f-cuadre-contado", "Ej. 850000", 'inputmode="numeric" oninput="calcCuadre()"')}
    <div id="cuadre-res" style="font-size:15px;font-weight:700;margin:10px 0 12px;color:${C.muted};">Escribe cuánto efectivo contaste.</div>
    <div style="font-size:12.5px;font-weight:600;color:${C.muted};margin-bottom:5px;">Nota (opcional)</div>
    ${inputHtml("f-cuadre-nota", "Ej. cambio de un cliente")}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">${primaryBtn("Guardar cierre", "guardarCuadre()")}${ghostBtn("Cancelar", "toggleCuadre()", false)}</div>
    ${hist.length ? `<div style="font-size:14px;font-weight:700;margin:18px 0 4px;">Historial de cierres</div>${filas}` : `<div style="font-size:12.5px;color:${C.muted};margin-top:16px;">Aún no hay cierres guardados.</div>`}`, "margin-bottom:16px;");
}

// ---------- Pantalla "Más": plan, negocio, medios de pago, copia de seguridad ----------
function toggleSim() { ui.simAbierto = !ui.simAbierto; render(); }
function suaveBtn(label, onclick) {
  return `<button onclick="${onclick}" style="background:${C.greenSoft};color:${C.green};border:none;border-radius:999px;padding:11px 20px;font-weight:700;font-size:14px;font-family:inherit;cursor:pointer;">${label}</button>`;
}
function renderMas() {
  const meta = state.meta || {};
  let h = `<button onclick="toggleSim()" style="width:100%;display:flex;align-items:center;gap:12px;text-align:left;background:${C.surface};border:none;border-radius:20px;padding:16px 18px;margin-bottom:16px;cursor:pointer;font-family:inherit;color:${C.text};">
    ${ico("calc", 22, C.green)}
    <span style="flex:1;min-width:0;"><span style="display:block;font-size:15px;font-weight:700;">Simulador de préstamo</span><span style="display:block;font-size:12.5px;color:${C.muted};margin-top:2px;">Calcula la cuota y la ganancia antes de prestar</span></span>
    <span style="color:${C.muted};font-size:12px;">${ui.simAbierto ? "▲" : "▼"}</span></button>`;
  if (ui.simAbierto) h += `<div style="margin-bottom:16px;">${renderSimulador()}</div>`;

  const ult = meta.lastExportISO ? "Última copia: " + fechaCorta(meta.lastExportISO) : "Aún no has hecho una copia";
  let drive;
  if (!GOOGLE_CLIENT_ID) {
    drive = `<div style="display:flex;gap:8px;flex-wrap:wrap;">${suaveBtn("Enviar copia a Drive u otra app", "subirRespaldoDrive()")}</div>`;
  } else if (!driveConectado()) {
    drive = `<div style="display:flex;gap:8px;flex-wrap:wrap;">${suaveBtn("Conectar Google Drive", "conectarDrive()")}</div>`;
  } else {
    drive = `<div style="font-size:12.5px;color:${C.green};font-weight:600;margin-bottom:8px;">Google Drive conectado${meta.lastDriveISO ? " · último respaldo: " + new Date(meta.lastDriveISO).toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : ""}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">${suaveBtn("Respaldar ahora", "subirRespaldoDrive()")}${suaveBtn("Restaurar", "restaurarDesdeDrive()")}${ghostBtn("Desconectar", "desconectarDrive()", false)}</div>`;
  }
  h += card(`<div style="font-size:15px;font-weight:700;margin-bottom:4px;">Copia de seguridad</div>
    <div style="font-size:12.5px;color:${C.muted};margin-bottom:12px;">Tus datos se guardan en este celular. ${esc(ult)}.</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
      ${primaryBtn("Descargar copia (.json)", "exportData()")}
      ${ghostBtn("Restaurar desde archivo", "triggerImport()", false)}
      ${suaveBtn("Exportar a Excel (.xlsx)", "exportExcel()")}
    </div>
    <div style="font-size:13px;font-weight:700;margin-bottom:6px;">Google Drive</div>
    ${drive}
    <input id="f-import-file" type="file" accept="application/json" onchange="importData(this)" style="display:none;" />`, "margin-bottom:16px;");

  h += card(`<div style="font-size:15px;font-weight:700;margin-bottom:8px;">Acerca de</div>
    <div style="font-size:12.5px;color:${C.muted};line-height:1.7;">Versión ${esc(APP_VERSION)}<br>
      <a href="./privacidad.html" target="_blank" rel="noopener" style="color:${C.muted};">Política de privacidad</a></div>`, "margin-bottom:16px;");
  return h;
}

// ---------- 8. Arranque ----------
// Las funciones se cuelgan en window porque el HTML las llama con
// onclick="..." (por ejemplo onclick="setTab('caja')").
window.setTab = setTab; window.selectCliente = selectCliente; window.toggleAddCliente = toggleAddCliente;
window.submitAddCliente = submitAddCliente; window.removeCliente = removeCliente; window.cancelarCliente = cancelarCliente;
window.toggleEditPrestamo = toggleEditPrestamo; window.savePrestamo = savePrestamo;
window.toggleAddPagoCap = toggleAddPagoCap; window.submitPagoCap = submitPagoCap; window.removePagoCap = removePagoCap;
window.toggleEditPagoCap = toggleEditPagoCap; window.savePagoCap = savePagoCap;
window.toggleAddPagoInt = toggleAddPagoInt; window.submitPagoInt = submitPagoInt; window.removePagoInt = removePagoInt; window.registrarMora = registrarMora; window.anularInteres = anularInteres; window.cobrarInteresDeNuevo = cobrarInteresDeNuevo;
window.toggleEditPagoInt = toggleEditPagoInt; window.savePagoInt = savePagoInt;
window.toggleResumenCaja = toggleResumenCaja; window.toggleSim = toggleSim; window.toggleFila = toggleFila; window.abrirPago = abrirPago; window.cerrarPago = cerrarPago; window.toggleAddMov = toggleAddMov; window.setCajaRango = setCajaRango; window.cajaPreset = cajaPreset; window.cambiarCajaFecha = cambiarCajaFecha; window.toggleCierre = toggleCierre; window.setCierreFecha = setCierreFecha; window.setCierreBackup = setCierreBackup; window.hacerCierre = hacerCierre; window.conectarDrive = conectarDrive; window.subirRespaldoDrive = subirRespaldoDrive; window.restaurarDesdeDrive = restaurarDesdeDrive; window.desconectarDrive = desconectarDrive; window.nuevoMov = nuevoMov; window.submitAddMov = submitAddMov; window.removeMovimiento = removeMovimiento;
window.toggleEditMov = toggleEditMov; window.saveMov = saveMov; window.setFiltroMes = setFiltroMes;
window.exportData = exportData; window.triggerImport = triggerImport; window.importData = importData;
window.deshacerBorrado = deshacerBorrado; window.guardarProximaModal = guardarProximaModal; window.cerrarModalPago = cerrarModalPago;
window.buscarCliente = buscarCliente; window.setFiltroEstado = setFiltroEstado; window.cobrarWhatsApp = cobrarWhatsApp; window.abrirEstadoCuenta = abrirEstadoCuenta; window.cerrarEstadoCuenta = cerrarEstadoCuenta; window.compartirEstadoCuenta = compartirEstadoCuenta; window.copiarEstadoCuenta = copiarEstadoCuenta; window.exportExcel = exportExcel; window.setSim = setSim; window.usarSimulacion = usarSimulacion;

window.toggleCuadre = toggleCuadre; window.calcCuadre = calcCuadre; window.guardarCuadre = guardarCuadre; window.removeCuadre = removeCuadre;

load();
render();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
