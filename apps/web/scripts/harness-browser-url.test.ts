import assert from "node:assert/strict";
import { test } from "node:test";
import { harnessBrowserUrl } from "../src/lib/harness-browser-url";

test("loopback iframe uses the console hostname for SameSite authentication", () => {
    assert.equal(harnessBrowserUrl("http://127.0.0.1:3080/?token=example", "localhost"), "http://localhost:3080/?token=example");
    assert.equal(harnessBrowserUrl("http://localhost:3080/?token=example", "127.0.0.1"), "http://127.0.0.1:3080/?token=example");
    assert.equal(harnessBrowserUrl("https://harness.example.com/", "localhost"), "https://harness.example.com/");
    assert.equal(harnessBrowserUrl("http://127.0.0.1:3080/", "console.example.com"), "http://127.0.0.1:3080/");
    assert.equal(harnessBrowserUrl("", "localhost"), "");
    assert.equal(harnessBrowserUrl("invalid", "localhost"), "");
});
