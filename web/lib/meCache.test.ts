// Run with: npm test (Node's own test runner; no extra library).
import { test } from "node:test";
import assert from "node:assert/strict";
import { forgetSavedMe, ownerOf, readSavedMe, saveMe } from "./meCache.ts";

function memoryStore() {
  const items = new Map<string, string>();
  return {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
    items,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const pickleHouse = { family: { id: "f1", name: "Pickle House" }, members: [], notes: [] } as any;

test("the same person gets their last screen back", () => {
  const store = memoryStore();
  saveMe(store, ownerOf("guest-token-a", null), pickleHouse);
  assert.deepEqual(readSavedMe(store, ownerOf("guest-token-a", null)), pickleHouse);
});

test("another guest on this phone never sees it", () => {
  const store = memoryStore();
  saveMe(store, ownerOf("guest-token-a", null), pickleHouse);
  assert.equal(readSavedMe(store, ownerOf("guest-token-b", null)), null);
});

test("another Google-account family never sees it, nor a guest", () => {
  const store = memoryStore();
  saveMe(store, ownerOf(null, "family-1"), pickleHouse);
  assert.equal(readSavedMe(store, ownerOf(null, "family-2")), null);
  assert.equal(readSavedMe(store, ownerOf("guest-token-a", null)), null);
});

test("after signing out there is no owner, so nothing is shown", () => {
  const store = memoryStore();
  saveMe(store, ownerOf("guest-token-a", null), pickleHouse);
  assert.equal(readSavedMe(store, ownerOf(null, null)), null);
});

test("forgetting removes it completely", () => {
  const store = memoryStore();
  saveMe(store, ownerOf("guest-token-a", null), pickleHouse);
  forgetSavedMe(store);
  assert.equal(store.items.size, 0);
  assert.equal(readSavedMe(store, ownerOf("guest-token-a", null)), null);
});

test("the token itself is not stored", () => {
  const store = memoryStore();
  saveMe(store, ownerOf("guest-token-a", null), pickleHouse);
  assert.ok(![...store.items.values()].some((v) => v.includes("guest-token-a")));
});

test("broken saved data or no storage just means loading as usual", () => {
  const store = memoryStore();
  store.setItem("family-radio-last-me", "{not json");
  assert.equal(readSavedMe(store, ownerOf("guest-token-a", null)), null);
  assert.equal(readSavedMe(null, ownerOf("guest-token-a", null)), null);
  saveMe(null, "x", pickleHouse); // does not throw
  forgetSavedMe(null);
});

test("a refresh that finishes after signing out is not saved", () => {
  const store = memoryStore();
  const startedFor = ownerOf("guest-token-a", null);
  forgetSavedMe(store); // signed out while the refresh was still loading
  saveMe(store, startedFor, pickleHouse, ownerOf(null, null));
  assert.equal(store.items.size, 0);
  saveMe(store, startedFor, pickleHouse, ownerOf("guest-token-b", null)); // or someone else came in
  assert.equal(store.items.size, 0);
});
