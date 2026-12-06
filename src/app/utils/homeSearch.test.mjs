import assert from "node:assert/strict";
import test from "node:test";
import { HOME_SEARCH_LIMIT, homeSearchQuery } from "./homeSearch.js";

test("homeSearchQuery trims input and requires at least two characters", () => {
  assert.equal(homeSearchQuery(" s "), "");
  assert.equal(homeSearchQuery(" se "), "se");
  assert.equal(homeSearchQuery("  call zombie  "), "call zombie");
});

test("HOME_SEARCH_LIMIT leaves two additional results after ten visible suggestions", () => {
  assert.equal(HOME_SEARCH_LIMIT, 12);
});
