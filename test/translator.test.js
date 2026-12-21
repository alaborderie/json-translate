const { test } = require("node:test");
const assert = require("node:assert");
const Translator = require("../utils/translator");
const { TranslateApiError } = require("../utils/translator");

function googleResponse(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

test("translates nested JSON with one POST per string and language", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url: new URL(url), method: options.method });
    const q = new URL(url).searchParams.get("q");
    const target = new URL(url).searchParams.get("target");
    return googleResponse(200, { data: { translations: [{ translatedText: `${q}@${target}` }] } });
  });

  const result = await new Translator("fr", ["en", "es"], "k").translateJson({ a: "un", b: { c: "deux" } });

  assert.deepStrictEqual(result, {
    en: { a: "un@en", b: { c: "deux@en" } },
    es: { a: "un@es", b: { c: "deux@es" } },
  });
  assert.strictEqual(calls.length, 4);
  assert.ok(calls.every((c) => c.method === "POST"));
  assert.strictEqual(calls[0].url.origin + calls[0].url.pathname, "https://translation.googleapis.com/language/translate/v2");
  assert.deepStrictEqual(Object.fromEntries(calls[0].url.searchParams), { source: "fr", target: "en", q: "un", key: "k" });
});

test("omits undefined parameters instead of sending the string 'undefined'", async (t) => {
  let sent;
  t.mock.method(globalThis, "fetch", async (url) => {
    sent = new URL(url).searchParams;
    return googleResponse(200, { data: { translations: [{ translatedText: "x" }] } });
  });

  await new Translator("fr", ["en"], undefined).translateJson({ a: "un" });

  assert.strictEqual(sent.has("key"), false);
});

test("Google errors keep the status and body the API route forwards", async (t) => {
  const googleError = { error: { code: 403, message: "API key not valid", status: "PERMISSION_DENIED" } };
  t.mock.method(globalThis, "fetch", async () => googleResponse(403, googleError));

  await assert.rejects(new Translator("fr", ["en"], "bad").translateJson({ a: "un" }), (e) => {
    assert.ok(e instanceof TranslateApiError);
    assert.strictEqual(e.statusCode, 403);
    assert.deepStrictEqual(e.error, googleError);
    return true;
  });
});
