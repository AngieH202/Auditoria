// Servidor local de la aplicación de Auditoría TI.
// Sirve la página (auditoria-ti.html) y una API mínima para leer y guardar
// la evaluación en un archivo JSON. Solo usa módulos nativos de Node.js.
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const ROOT = __dirname;
const MAX_BODY_BYTES = 1024 * 1024;
const HTML_FILE = path.join(ROOT, "auditoria-ti.html");

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Valida la forma mínima de una evaluación, la misma que usa la página:
//   h  = datos generales (empresa, área, equipo, fecha…)
//   s  = estado de cada control (c, p, n, e, x)
//   n  = observaciones o evidencia por control
//   f  = ediciones hechas a los hallazgos automáticos
//   m  = hallazgos manuales
//   cc = controles propios agregados por el usuario
function isEvaluation(value) {
  return isRecord(value)
    && isRecord(value.h)
    && isRecord(value.s)
    && isRecord(value.n)
    && isRecord(value.f)
    && Array.isArray(value.m)
    && Array.isArray(value.cc);
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(body));
}

// Lee el cuerpo de la petición y lo convierte a JSON.
// Rechaza con 413 si supera MAX_BODY_BYTES y con 400 si no es JSON válido.
function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    let tooLarge = false;

    req.on("data", chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (tooLarge) {
        reject(Object.assign(new Error("El respaldo supera el límite de 1 MB."), { status: 413 }));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("El cuerpo debe contener JSON válido."), { status: 400 }));
      }
    });

    req.on("error", reject);
  });
}

// Crea el servidor HTTP. dataFile es el archivo donde se guarda la evaluación;
// por defecto data/evaluation.json (las pruebas pasan uno temporal).
function createAppServer(dataFile = path.join(ROOT, "data", "evaluation.json")) {
  return http.createServer(async (req, res) => {
    const pathname = new URL(req.url, "http://localhost").pathname;

    if (req.method === "GET" && pathname === "/api/health") {
      sendJson(res, 200, { ok: true });
      return;
    }

    // GET /api/state: devuelve la evaluación guardada, o null si aún no hay ninguna.
    if (req.method === "GET" && pathname === "/api/state") {
      try {
        const content = await fs.readFile(dataFile, "utf8");
        const state = JSON.parse(content);
        if (!isEvaluation(state)) {
          sendJson(res, 500, { error: "El archivo de evaluación guardado no es válido." });
          return;
        }
        sendJson(res, 200, { state });
      } catch (error) {
        // ENOENT = el archivo todavía no existe: es el primer uso, no un error.
        if (error.code === "ENOENT") {
          sendJson(res, 200, { state: null });
          return;
        }
        console.error("No se pudo leer la evaluación:", error);
        sendJson(res, 500, { error: "No se pudo leer la evaluación guardada." });
      }
      return;
    }

    // PUT /api/state: valida y guarda la evaluación completa, reemplazando la anterior.
    if (req.method === "PUT" && pathname === "/api/state") {
      let state;
      try {
        state = await readJson(req);
      } catch (error) {
        sendJson(res, error.status || 400, { error: error.message || "No se pudo leer el respaldo." });
        return;
      }

      if (!isEvaluation(state)) {
        sendJson(res, 400, { error: "La evaluación no tiene el formato esperado." });
        return;
      }

      // Se escribe primero en un archivo temporal y luego se renombra:
      // así evaluation.json nunca queda a medio escribir si algo falla.
      const temporaryFile = `${dataFile}.${randomUUID()}.tmp`;
      try {
        await fs.mkdir(path.dirname(dataFile), { recursive: true });
        await fs.writeFile(temporaryFile, JSON.stringify(state), "utf8");
        await fs.rename(temporaryFile, dataFile);
        sendJson(res, 200, { savedAt: new Date().toISOString() });
      } catch (error) {
        await fs.rm(temporaryFile, { force: true }).catch(() => {});
        console.error("No se pudo guardar la evaluación:", error);
        sendJson(res, 500, { error: "No se pudo guardar la evaluación." });
      }
      return;
    }

    // Solo se sirve la página; no se exponen otros archivos de la carpeta.
    if (req.method === "GET" && (pathname === "/" || pathname === "/auditoria-ti.html")) {
      try {
        const html = await fs.readFile(HTML_FILE);
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache",
          "X-Content-Type-Options": "nosniff",
        });
        res.end(html);
      } catch (error) {
        console.error("No se pudo servir la página:", error);
        sendJson(res, 500, { error: "No se pudo abrir la página." });
      }
      return;
    }

    sendJson(res, 404, { error: "No se encontró el recurso solicitado." });
  });
}

// Arranca solo con npm start, no cuando las pruebas importan el archivo.
// Escucha en 127.0.0.1: accesible solo desde este equipo.
if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const server = createAppServer();
  server.listen(port, "127.0.0.1", () => {
    console.log(`Auditoría TI disponible en http://127.0.0.1:${port}`);
  });
  server.on("error", error => {
    console.error("No se pudo iniciar el servidor:", error);
    process.exitCode = 1;
  });
}

module.exports = { createAppServer };
