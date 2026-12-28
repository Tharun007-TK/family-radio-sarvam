import { test } from "node:test";
import assert from "node:assert/strict";
import { isIphoneAgent } from "./install.ts";

test("iPhones and iPads get the Add to Home Screen steps", () => {
  assert.ok(isIphoneAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1", 5));
  assert.ok(isIphoneAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15", 5)); // iPad
});

test("Android and laptops do not", () => {
  assert.ok(!isIphoneAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36", 5));
  assert.ok(!isIphoneAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15", 0)); // a Mac
});
