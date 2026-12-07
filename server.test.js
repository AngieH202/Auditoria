const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { createAppServer } = require("./server");

// Pruebas de la API del servidor. Se ejecutan con: npm test

let server;
let dataDirectory;
let baseUrl;

// Antes de las pruebas: levanta el servidor con un archivo de datos en una
// carpeta temporal, para no tocar el data/evaluation.json real.
before(async () => {
  dataDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "auditoria-ti-"));
  server = createAppServer(path.join(dataDirectory, "evaluation.json"));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise(resolve => server.close(resolve));
  await fs.rm(dataDirectory, { recursive: true, force: true });
});

test("the API returns an empty state and persists valid evaluations", async () => {
  const initial = await fetch(`${baseUrl}/api/state`);
  assert.equal(initial.status, 200);
  assert.deepEqual(await initial.json(), { state: null });

  const state = { h: {}, s: {}, n: {}, f: {}, m: [], cc: [] };
  const saved = await fetch(`${baseUrl}/api/state`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
  });
  assert.equal(saved.status, 200);
  assert.ok((await saved.json()).savedAt);

  const loaded = await fetch(`${baseUrl}/api/state`);
  assert.deepEqual((await loaded.json()).state, state);
});

test("the API rejects malformed and oversized evaluations", async () => {
  const malformed = await fetch(`${baseUrl}/api/state`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ h: {} }),
  });
  assert.equal(malformed.status, 400);

  const oversized = await fetch(`${baseUrl}/api/state`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ h: {}, s: {}, n: {}, f: {}, m: [], cc: [], extra: "x".repeat(1024 * 1024) }),
  });
  assert.equal(oversized.status, 413);
});

test("the server only serves the app page and declared API routes", async () => {
  const page = await fetch(`${baseUrl}/`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-type"), /text\/html/);

  const missing = await fetch(`${baseUrl}/not-found`);
  assert.equal(missing.status, 404);
});
