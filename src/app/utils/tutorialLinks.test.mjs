import assert from "node:assert/strict";
import test from "node:test";

import { fetchTikTokCreatorName, tiktokProfileUrl, tiktokTutorialFromUrl, youtubeIdFromUrl } from "./tutorialLinks.js";

test("extracts TikTok tutorial id and user from canonical video URLs", () => {
  assert.deepEqual(
    tiktokTutorialFromUrl("https://www.tiktok.com/@lacaravanacdmx/video/7296316474635963653"),
    {
      id: "7296316474635963653",
      user: "lacaravanacdmx",
    },
  );
});

test("only creates attribution links for usable TikTok handles", () => {
  assert.equal(tiktokProfileUrl("super.games_"), "https://www.tiktok.com/@super.games_");
  assert.equal(tiktokProfileUrl("supergames?x=123"), undefined);
  assert.equal(tiktokProfileUrl(undefined), undefined);
  assert.equal(tiktokTutorialFromUrl("https://nottiktok.com/@supergames/video/123"), undefined);
  assert.deepEqual(tiktokTutorialFromUrl("https://www.tiktok.com/video/123"), { id: "123", user: undefined });
});

test("fetches the display name from the matching TikTok profile without credentials or a referrer", async t => {
  const profileUrl = "https://www.tiktok.com/@supergames";
  const { signal } = new AbortController();
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({
    author_name: " Super Games ",
    author_url: "https://www.tiktok.com/@SuperGames/",
  }));

  assert.equal(await fetchTikTokCreatorName(profileUrl, signal), "Super Games");
  assert.equal(fetch.mock.callCount(), 1);
  const [lookupUrl, options] = fetch.mock.calls[0].arguments;
  assert.equal(lookupUrl.origin + lookupUrl.pathname, "https://www.tiktok.com/oembed");
  assert.equal(lookupUrl.searchParams.get("url"), profileUrl);
  assert.deepEqual(options, { credentials: "omit", referrerPolicy: "no-referrer", signal });
});

test("ignores unavailable or mismatched TikTok creator attribution", async t => {
  const profileUrl = "https://www.tiktok.com/@supergames";
  const responses = [
    new Response(null, { status: 404 }),
    Response.json({ author_url: profileUrl, author_name: null }),
    Response.json({ author_url: profileUrl, author_name: "   " }),
    Response.json({ author_name: "Missing author URL" }),
    Response.json({ author_url: "https://www.tiktok.com/@someoneelse", author_name: "Wrong author" }),
  ];
  const fetch = t.mock.method(globalThis, "fetch");

  for (const response of responses) {
    fetch.mock.mockImplementationOnce(async () => response);
    assert.equal(await fetchTikTokCreatorName(profileUrl), undefined);
  }
});

test("extracts YouTube video ids from watch URLs", () => {
  assert.equal(youtubeIdFromUrl("https://www.youtube.com/watch?v=zFHqkHhpVSc"), "zFHqkHhpVSc");
});
