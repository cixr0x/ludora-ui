import assert from "node:assert/strict";
import test from "node:test";

import * as storeLinks from "./storeLinks.js";

const { storeDisplayName, storeOfferUrl } = storeLinks;

test("storeOfferUrl keeps the usual fallback for null, blank and unsafe affiliate links", () => {
  const source_url = "https://store.example/products/azul";
  for (const affiliate_link of [null, "  ", "invalid", "javascript:alert(1)"]) {
    assert.equal(storeOfferUrl({ affiliate_link, source_url }), source_url);
  }
});

test("storeOfferUrl prefers the product URL over listing and store URLs", () => {
  assert.equal(
    storeOfferUrl({
      source_listing_url: "https://store.example/collections/board-games",
      source_url: "https://store.example/products/azul",
      store_website_url: "https://store.example",
    }),
    "https://store.example/products/azul",
  );
});

test("storeOfferUrl falls back through source listing URL and store website", () => {
  assert.equal(
    storeOfferUrl({
      source_listing_url: "https://store.example/collections/board-games",
      store_website_url: "https://store.example",
    }),
    "https://store.example/collections/board-games",
  );

  assert.equal(
    storeOfferUrl({
      source_listing_url: " ",
      store_website_url: "https://store.example",
    }),
    "https://store.example/",
  );
});

test("storeOfferUrl omits missing or blank URLs", () => {
  assert.equal(storeOfferUrl({}), undefined);
  assert.equal(storeOfferUrl({ source_listing_url: " ", source_url: "" }), undefined);
});

test("hasStoreOfferLinks detects whether any store offer can be opened", () => {
  assert.equal(typeof storeLinks.hasStoreOfferLinks, "function");
  assert.equal(storeLinks.hasStoreOfferLinks([{ name: "No URL" }, { url: "https://store.example/product" }]), true);
  assert.equal(storeLinks.hasStoreOfferLinks([{ name: "No URL" }, { url: " " }]), false);
  assert.equal(storeLinks.hasStoreOfferLinks([]), false);
});

test("storeDisplayName identifies Amazon and Amazon brand storefronts", () => {
  assert.equal(storeDisplayName("Asmodee", "amazon"), "Asmodee en Amazon");
  assert.equal(storeDisplayName("Devir", "amazon_brand"), "Devir en Amazon");
  assert.equal(storeDisplayName("Central de Juegos", "shopify"), "Central de Juegos");
  assert.equal(storeDisplayName("Asmodee en Amazon", "amazon_brand"), "Asmodee en Amazon");
});
