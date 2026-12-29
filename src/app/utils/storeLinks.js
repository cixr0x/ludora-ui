export function storeOfferUrl(offer) {
  return storeOfferLink(offer).url;
}

export function storeOfferLink(offer) {
  const affiliateUrl = normalizeHttpUrl(offer?.affiliate_link);
  if (affiliateUrl) return { url: affiliateUrl, isAffiliateLink: true };
  return {
    url: normalizeHttpUrl(offer?.source_url)
      ?? normalizeHttpUrl(offer?.source_listing_url)
      ?? normalizeHttpUrl(offer?.store_website_url),
  };
}

export function hasStoreOfferLinks(stores) {
  return Array.isArray(stores) && stores.some((store) => typeof store?.url === "string" && store.url.trim().length > 0);
}

export function storeDisplayName(storeName, platform) {
  const name = typeof storeName === "string" ? storeName.trim() : "";
  const normalizedPlatform = typeof platform === "string" ? platform.trim().toLowerCase() : "";
  if (!name || !["amazon", "amazon_brand"].includes(normalizedPlatform)) return name;
  return name.toLowerCase().endsWith(" en amazon") ? name : `${name} en Amazon`;
}

function normalizeHttpUrl(value) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) return undefined;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
  } catch {
    return undefined;
  }

  return undefined;
}
