const { test, before, after } = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const app = require("../app");
const Translator = require("../utils/translator");

let server;
let baseUrl;

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://localhost:${server.address().port}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

function postTranslate(body) {
  return fetch(`${baseUrl}/translate/api/v1`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
}

test("empty body returns 400", async () => {
  const response = await postTranslate({});
  assert.strictEqual(response.status, 400);
  assert.strictEqual((await response.json()).code, 400);
});

test("exportLangs given as a string returns 400 without calling Google", async (t) => {
  const translate = t.mock.method(Translator.prototype, "translateJson", async () => ({}));
  const response = await postTranslate({ json: { a: "b" }, sourceLang: "fr", exportLangs: "en", apiKey: "x" });
  assert.strictEqual(response.status, 400);
  assert.strictEqual(translate.mock.callCount(), 0);
});

test("unexpected translator failure returns 500 and the server keeps serving", async (t) => {
  t.mock.method(Translator.prototype, "translateJson", async () => {
    throw new Error("network down");
  });
  const response = await postTranslate({ json: { a: "b" }, sourceLang: "fr", exportLangs: ["en"], apiKey: "x" });
  assert.strictEqual(response.status, 500);
  assert.strictEqual((await fetch(`${baseUrl}/`)).status, 200);
});

test("Google API errors keep their status and body", async (t) => {
  const googleError = { code: 403, message: "API key not valid", status: "PERMISSION_DENIED" };
  t.mock.method(Translator.prototype, "translateJson", async () => {
    throw { error: { error: googleError } };
  });
  const response = await postTranslate({ json: { a: "b" }, sourceLang: "fr", exportLangs: ["en"], apiKey: "x" });
  assert.strictEqual(response.status, 403);
  assert.deepStrictEqual(await response.json(), googleError);
});
