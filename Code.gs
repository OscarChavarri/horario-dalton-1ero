// ═══════════════════════════════════════════════════════════════════
//  HORARIO DALTON 1ERO — Auto-actualizador instantáneo
//  Google Apps Script — Code.gs
//
//  Funciona así:
//  - Cada correo nuevo en tu Gmail dispara checkNewMail()
//  - Si es de dalton@sieweb.edu.pe, procesa inmediatamente
//  - Filtra solo los de 1er grado o generales, ignora personales
//  - Publica en Netlify → el link se actualiza en segundos
// ═══════════════════════════════════════════════════════════════════

// ─── CONFIGURACIÓN (completar estos 3 valores) ───────────────────
const CONFIG = {
  NETLIFY_URL:    "https://TU-SITIO.netlify.app",  // sin / al final
  UPDATE_TOKEN:   "TU_TOKEN_SECRETO",
  ANTHROPIC_KEY:  "sk-ant-...",
};
// ─────────────────────────────────────────────────────────────────

const REMITENTE_DALTON = "dalton@sieweb.edu.pe";

const CURSOS_1ERO = [
  "TUTORÍA","COMUNICACIÓN","MATEMÁTICA","CALIGRAFÍA","LECTO-ESCRITURA",
  "P. SOCIAL","RELIGIÓN","ARTE","COMPUTACIÓN","INGLÉS",
  "CIENCIA Y TECN","RAZ. VERBAL","P. LECTOR","ED. FÍSICA"
];

// Palabras que identifican correos de 1er grado o generales del colegio
const KEYWORDS_INCLUIR = [
  "1er grado","1er. grado","danna","comunicado","aviso general",
  "padres de familia","organización","fichas de actividades",
  "semana del","material","actividad","ficha","religión","inglés",
  "matemática","computación","arte","lecto","tutoría","caligrafía"
];

// Palabras que identifican correos personales/privados a excluir
const KEYWORDS_EXCLUIR = [
  "corte de","atención médica","sieweb medico","tópico","topico",
  "pensión","pago","fin de pronto","factura"
];

// ───────────────────────────────────────────────────────────────────
//  FUNCIÓN PRINCIPAL — se activa con cada correo nuevo
// ───────────────────────────────────────────────────────────────────
function checkNewMail(e) {
  // Obtener el ID del último mensaje procesado
  const props = PropertiesService.getScriptProperties();
  const lastHistoryId = props.getProperty("lastHistoryId") || "0";

  // Buscar correos nuevos de Dalton no procesados
  const query = `from:${REMITENTE_DALTON} is:unread newer_than:1d`;
  const threads = GmailApp.search(query, 0, 20);

  if (threads.length === 0) return;

  let procesadoAlgo = false;

  for (const thread of threads) {
    const msgs = thread.getMessages();
    for (const msg of msgs) {
      // Evitar reprocesar mensajes ya marcados
      if (!msg.isUnread()) continue;

      const subject = msg.getSubject();
      const body    = msg.getPlainBody();
      const msgId   = msg.getId();

      // ¿Ya procesamos este mensaje?
      if (props.getProperty("proc_" + msgId)) continue;

      // ¿Es relevante para 1er grado?
      if (!esRelevante(subject, body)) {
        // Marcar como procesado sin publicar
        props.setProperty("proc_" + msgId, "skip");
        continue;
      }

      Logger.log(`✉️ Correo relevante detectado: "${subject}"`);
      procesadoAlgo = true;
      props.setProperty("proc_" + msgId, "ok");
    }
  }

  // Si llegó algo relevante, procesar toda la semana actual
  if (procesadoAlgo) {
    Logger.log("Iniciando actualización de la semana actual...");
    procesarSemana();
  }
}

// ───────────────────────────────────────────────────────────────────
//  PROCESAR TODOS LOS CORREOS DE LA SEMANA ACTUAL
// ───────────────────────────────────────────────────────────────────
function procesarSemana() {
  const hoy    = new Date();
  const lunes  = getLunes(hoy);
  const viernes = addDays(lunes, 4);
  const weekKey = isoDate(lunes);

  const after  = fmtGmail(lunes);
  const before = fmtGmail(addDays(viernes, 1));

  Logger.log(`Semana: ${weekKey} | Buscando correos ${after} → ${before}`);

  const query = `from:${REMITENTE_DALTON} after:${after} before:${before}`;
  const threads = GmailApp.search(query, 0, 40);

  Logger.log(`${threads.length} hilos encontrados`);

  const correos = [];
  const idsVistos = new Set();

  for (const thread of threads) {
    for (const msg of thread.getMessages()) {
      // Desduplicar por asunto+fecha para no repetir el mismo correo
      const key = msg.getSubject() + "|" + msg.getDate().toDateString();
      if (idsVistos.has(key)) continue;
      idsVistos.add(key);

      const subject = msg.getSubject();
      const body    = msg.getPlainBody().slice(0, 1000);
      const date    = Utilities.formatDate(msg.getDate(), "America/Lima", "EEE dd MMM");

      if (!esRelevante(subject, body)) {
        Logger.log(`  SKIP (personal): ${subject}`);
        continue;
      }

      Logger.log(`  ✓ Incluido: ${subject}`);
      correos.push({ subject, body, date });
    }
  }

  if (correos.length === 0) {
    Logger.log("Sin correos relevantes para publicar esta semana.");
    return;
  }

  Logger.log(`Clasificando ${correos.length} correos con Claude...`);
  const jsonData = clasificarConClaude(correos, weekKey);

  if (!jsonData) {
    Logger.log("Error al clasificar. Abortando.");
    return;
  }

  const nc = Object.keys(jsonData.cursos || {}).length;
  const no = (jsonData.otros || []).length;
  Logger.log(`Resultado: ${nc} cursos con correo, ${no} avisos`);

  const ok = publicarEnNetlify(weekKey, jsonData);
  Logger.log(ok
    ? `✅ Semana ${weekKey} publicada — ${nc} cursos, ${no} avisos`
    : "❌ Error al publicar en Netlify"
  );
}

// ───────────────────────────────────────────────────────────────────
//  FILTRO DE RELEVANCIA
// ───────────────────────────────────────────────────────────────────
function esRelevante(subject, body) {
  const texto = (subject + " " + body).toLowerCase();

  // Excluir si tiene palabras personales
  for (const k of KEYWORDS_EXCLUIR) {
    if (texto.includes(k)) return false;
  }

  // Excluir mensajes privados con conversación (reply entre padre y profesor)
  // que no sean comunicados ni materiales
  const esRespuestaPrivada = texto.includes("escribió:") &&
    !texto.includes("comunicado") &&
    !texto.includes("material") &&
    !texto.includes("ficha") &&
    !texto.includes("actividad") &&
    !texto.includes("grado");
  if (esRespuestaPrivada) return false;

  // Incluir si es comunicado general
  if (subject.toLowerCase().includes("comunicado")) return true;

  // Incluir si menciona keywords relevantes
  for (const k of KEYWORDS_INCLUIR) {
    if (texto.includes(k)) return true;
  }

  return false;
}

// ───────────────────────────────────────────────────────────────────
//  CLASIFICAR CON CLAUDE API
// ───────────────────────────────────────────────────────────────────
function clasificarConClaude(correos, weekKey) {
  const resumen = correos.map((c, i) =>
    `[${i+1}] Fecha: ${c.date}\nAsunto: ${c.subject}\nContenido: ${c.body}`
  ).join("\n\n---\n\n");

  const system = `Eres el asistente del horario de Danna Sofía Chavarri García, 1er grado I.E.P. Dalton.

Clasifica estos correos en dos categorías:
1. "cursos": materiales o avisos de alguno de estos cursos: ${CURSOS_1ERO.join(", ")}
2. "otros": comunicados, avisos académicos generales, recordatorios (NO mensajes privados ni incidentes)

Devuelve SOLO JSON válido sin markdown:
{
  "cursos": {
    "NOMBRE_CURSO": {"asunto":"...","de":"Nombre Profesor","fecha":"...","detalle":"resumen claro del contenido"}
  },
  "otros": [
    {"fecha":"...","asunto":"...","tag":"tag-com|tag-av|tag-rec","tagLabel":"COMUNICADO|AVISO|RECORDATORIO","adj":null,"cuerpo":"resumen del contenido"}
  ]
}
Si no hay nada relevante: {"cursos":{},"otros":[]}`;

  try {
    const resp = UrlFetchApp.fetch("https://api.anthropic.com/v1/messages", {
      method: "post",
      contentType: "application/json",
      headers: {
        "x-api-key": CONFIG.ANTHROPIC_KEY,
        "anthropic-version": "2023-06-01"
      },
      payload: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 2000,
        system,
        messages: [{ role: "user", content: `Semana ${weekKey}:\n\n${resumen}` }]
      }),
      muteHttpExceptions: true
    });

    const data = JSON.parse(resp.getContentText());
    if (resp.getResponseCode() !== 200) {
      Logger.log("Claude API error: " + resp.getContentText().slice(0, 200));
      return null;
    }

    const raw = data.content[0].text.replace(/```json|```/g, "").trim();
    const match = raw.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : null;
  } catch (e) {
    Logger.log("Error Claude: " + e.toString());
    return null;
  }
}

// ───────────────────────────────────────────────────────────────────
//  PUBLICAR EN NETLIFY
// ───────────────────────────────────────────────────────────────────
function publicarEnNetlify(weekKey, data) {
  try {
    const resp = UrlFetchApp.fetch(`${CONFIG.NETLIFY_URL}/api/save-week`, {
      method: "post",
      contentType: "application/json",
      headers: { "x-update-token": CONFIG.UPDATE_TOKEN },
      payload: JSON.stringify({ weekKey, data }),
      muteHttpExceptions: true
    });
    const code = resp.getResponseCode();
    if (code !== 200) Logger.log("Netlify error: " + resp.getContentText().slice(0, 150));
    return code === 200;
  } catch (e) {
    Logger.log("Error Netlify: " + e.toString());
    return false;
  }
}

// ───────────────────────────────────────────────────────────────────
//  SETUP — ejecutar UNA sola vez
// ───────────────────────────────────────────────────────────────────
function setupTrigger() {
  // Borrar triggers anteriores del mismo handler
  ScriptApp.getProjectTriggers()
    .filter(t => ["checkNewMail","procesarSemana"].includes(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));

  // Trigger instantáneo: se activa con cada correo nuevo
  ScriptApp.newTrigger("checkNewMail")
    .forUserCalendar(Session.getActiveUser().getEmail())
    .eventUpdated()
    .create();

  // Fallback: también cada 15 minutos por si el trigger instantáneo falla
  ScriptApp.newTrigger("checkNewMail")
    .timeBased()
    .everyMinutes(15)
    .create();

  Logger.log("✅ Triggers configurados:");
  Logger.log("   • Instantáneo: se activa con cada correo nuevo");
  Logger.log("   • Fallback: cada 15 minutos");
  Logger.log("Ejecutando primera búsqueda ahora...");
  procesarSemana();
}

// ───────────────────────────────────────────────────────────────────
//  EJECUTAR MANUALMENTE (para pruebas o forzar actualización)
// ───────────────────────────────────────────────────────────────────
function actualizarAhora() {
  procesarSemana();
}

// ───────────────────────────────────────────────────────────────────
//  UTILIDADES DE FECHA
// ───────────────────────────────────────────────────────────────────
function getLunes(d) {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  const day = r.getDay();
  r.setDate(r.getDate() + (day === 0 ? -6 : 1 - day));
  return r;
}
function addDays(d, n) {
  const r = new Date(d); r.setDate(r.getDate() + n); return r;
}
function fmtGmail(d) {
  return Utilities.formatDate(d, "UTC", "yyyy/MM/dd");
}
function isoDate(d) {
  return Utilities.formatDate(d, "UTC", "yyyy-MM-dd");
}
