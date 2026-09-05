import assert from "node:assert/strict";
import { test } from "node:test";
import { getDeepSeekHarnessConfig, harnessStatusSchema, isSameOrigin } from "../src/lib/deepseek-harness";

test("requires explicit local gateway and internal credential", () => {
    assert.equal(getDeepSeekHarnessConfig({}), null);
    assert.equal(getDeepSeekHarnessConfig({ HARNESS_GATEWAY_URL: "http://127.0.0.1:8630" }), null);
    assert.deepEqual(getDeepSeekHarnessConfig({ HARNESS_GATEWAY_URL: "http://127.0.0.1:8630", HARNESS_INTERNAL_TOKEN: "test" }), { url: "http://127.0.0.1:8630", token: "test" });
    for (const url of ["https://example.com", "http://192.168.1.1", "file:///tmp/test", "http://user:pass@localhost", "http://localhost/path", "http://localhost/?token=x"]) {
        assert.throws(() => getDeepSeekHarnessConfig({ HARNESS_GATEWAY_URL: url, HARNESS_INTERNAL_TOKEN: "test" }));
    }
});
test("public status schema strips all credential fields", () => {
    const data = harnessStatusSchema.parse({ state: "running", online: true, installed: true, active: true, port: 3081, startedAt: null, message: null, token: "secret", url: "http://127.0.0.1/?token=secret" });
    assert.equal(JSON.stringify(data).includes("secret"), false);
});
test("state changes require the exact application origin", () => {
    const expected = "http://localhost:3000";
    assert.equal(isSameOrigin(new Request(expected, { headers: { origin: expected } }), expected), true);
    for (const origin of ["http://evil.example", "http://localhost:3001", "null", ""]) assert.equal(isSameOrigin(new Request(expected, { headers: { origin } }), expected), false);
    assert.equal(isSameOrigin(new Request(expected, { headers: { origin: expected, "sec-fetch-site": "cross-site" } }), expected), false);
});
