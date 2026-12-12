import assert from "node:assert/strict";
import test from "node:test";
import { coverWidth, emptyShelfWindow, updateShelfWindow } from "./shelfWindow.js";

const change = (id, isIntersecting) => ({ target: { dataset: { gameId: id } }, isIntersecting });

test("portrait, square and landscape covers keep their natural width at one common height", () => {
  assert.equal(coverWidth(164, 240, 320), 123);
  assert.equal(coverWidth(164, 320, 320), 164);
  assert.equal(coverWidth(164, 360, 240), 246);
  assert.equal(coverWidth(126, 240, 320), 94.5);
  assert.equal(coverWidth(126, 360, 240), 189);
});

test("missing or invalid cover dimensions retain the initial square footprint", () => {
  assert.equal(coverWidth(164, 320, 0), 164);
  assert.equal(coverWidth(126, 0, 300), 126);
  assert.equal(coverWidth(126, undefined, undefined), 126);
});

test("visible links can trigger mounting before the preload observer reports", () => {
  const initial = emptyShelfWindow();
  const first = updateShelfWindow(initial, "visible", [change("a", true), change("b", false)]);
  assert.deepEqual([...first.mounted], ["a"]);
  assert.deepEqual([...first.visible], ["a"]);
  assert.equal(first.buffered.size, 0);
  assert.equal(initial.mounted.size, 0);
  assert.equal(updateShelfWindow(first, "visible", [change("a", true)]), first);
});

test("scrolling, wrapping and collapsing keep loaded images but update the measured windows", () => {
  const rail = updateShelfWindow(emptyShelfWindow(), "buffered", [change("a", true), change("b", true)]);
  const grid = updateShelfWindow(rail, "buffered", [change("a", false), change("c", true)]);
  const collapsed = updateShelfWindow(grid, "buffered", [change("a", true), change("c", false)]);
  assert.deepEqual([...rail.buffered], ["a", "b"]);
  assert.deepEqual([...grid.buffered], ["b", "c"]);
  assert.deepEqual([...collapsed.buffered], ["b", "a"]);
  assert.deepEqual([...collapsed.mounted], ["a", "b", "c"]);
});
