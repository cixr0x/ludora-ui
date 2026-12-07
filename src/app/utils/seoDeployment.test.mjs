import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, writeFile, readFile, rm, realpath, cp, rename, access, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as worker from "../../../scripts/refresh-seo.mjs";
import { withGenerationLock, fileHash } from "../../../scripts/seo/publish.mjs";
import * as deployment from "../../../scripts/seo/deployment.mjs";

const sha = "a".repeat(40);
const nextSha = "b".repeat(40);
const item = { id: 1, canonical_name: "Game", canonical_path: "/game/1/game", categories: [], mechanics: [],
  families: [], designers: [], publishers: [], parent_items: [], related_items: [], expansion_items: [], offers: [] };

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "ludoradar-deploy-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const stateDirectory = join(root, "state"), livePath = join(root, "dist");
  const runtimeDirectory = join(stateDirectory, "runtimes", "aaaaaaaaaaaa-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  await mkdir(join(runtimeDirectory, "static", "assets"), { recursive: true });
  await writeFile(join(runtimeDirectory, "static", "assets", "app-old.js"), "old client asset");
  await writeFile(join(runtimeDirectory, "static", "assets", "app-old.css"), "old stylesheet");
  await writeFile(join(runtimeDirectory, "template.html"), '<head><meta name="robots" content="index, follow" /><link rel="canonical" href="https://www.ludoradar.mx/" /><script type="module" crossorigin src="/assets/app-old.js"></script><link rel="stylesheet" crossorigin href="/assets/app-old.css"></head><div id="root"></div>');
  await writeFile(join(runtimeDirectory, "entry-server.mjs"), `
    const aboutOnly = false;
    function html(template,path,body) {
      if (aboutOnly && path !== "/que-es-ludo-radar") throw new Error("Unexpected render: " + path);
      return template.replace('href="https://www.ludoradar.mx/"','href="https://www.ludoradar.mx'+path+'"').replace('<div id="root"></div>','<div id="root">'+body+'</div>');
    }
    export function renderHomepageDocument({template}) { return html(template,'/','<a href="/juegos-de-mesa">catalog</a><a href="/categorias">categories</a><a href="/que-es-ludo-radar">about</a>'); }
    export function renderAboutDocument({template}) { return {canonicalPath:'/que-es-ludo-radar',document:html(template,'/que-es-ludo-radar','About')}; }
    export function renderCatalogDocument({template,model}) { return {canonicalPath:model.canonicalPath,document:html(template,model.canonicalPath,(model.items??[]).map(item=>'<a href="'+item.canonicalPath+'">game</a>').join(''))}; }
    export function renderProductDocument({template,item,publishedAt}) { return {canonicalPath:item.canonical_path,document:html(template,item.canonical_path,publishedAt)}; }
  `);
  await writeFile(join(runtimeDirectory, "refresh-worker.mjs"), "fixture worker");
  const files = {};
  for (const name of ["entry-server.mjs", "refresh-worker.mjs", "template.html"]) files[name] = await fileHash(join(runtimeDirectory, name));
  await writeFile(join(runtimeDirectory, "release.json"), JSON.stringify({ version: 1, uiSha: sha, siteUrl: "https://www.ludoradar.mx", indexingEnabled: true, files }));
  let requests = 0;
  const fetchImpl = async value => {
    requests++;
    const url = new URL(value), after = Number(url.searchParams.get("after_id"));
    return new Response(JSON.stringify(url.pathname === "/api/front-page" ? {
      data: [{ products: [item] }], meta: { tracked_store_count: 1 },
    } : {
      data: after === 0 ? [item] : [], meta: { export_version: 2, max_id: 1, count: after === 0 ? 1 : 0, limit: 50,
        pagination: "keyset", after_id: after, next_after_id: 1 },
    }));
  };
  return { root, runtimeDirectory, stateDirectory, livePath, lockPath: join(root, "lock"), apiOrigin: "https://api.example", fetchImpl,
    log: () => {}, requests: () => requests };
}

test("a cold stage requires a genuine lease, generates every page and never publishes or prunes", async t => {
  const config = await fixture(t);
  await worker.refreshSeo({ ...config, now: () => "2026-09-01T00:00:00.000Z" });
  const previous = await realpath(config.livePath);
  const stageDirectory = join(config.stateDirectory, "pending-deployments", "11111111-1111-4111-8111-111111111111", "stage", "generation");
  const staged = { ...config, stageDirectory, reusePages: false, statusPath: join(config.root, "stage-status.json"), now: () => "2026-09-02T00:00:00.000Z" };
  await assert.rejects(() => worker.generateSeoStage({ ...staged, lease: { active: true, lockPath: config.lockPath } }), /active shared lock/);
  const result = await withGenerationLock(config.lockPath, lease => worker.generateSeoStage({ ...staged, lease }));
  assert.equal(result.status, "generated");
  assert.equal(result.rendered, 5);
  assert.equal(result.reused, 0);
  assert.equal(await realpath(config.livePath), previous);
  assert.equal(await readFile(join(stageDirectory, "public/game/1/game.html"), "utf8"), await readFile(join(previous, "game/1/game.html"), "utf8"), "cold rendering preserves significant publication time");
  assert.equal(JSON.parse(await readFile(join(stageDirectory, "validation.json"), "utf8")).complete, true);
  assert.equal(result.baseIdentity.publicDirectory, previous);
  assert.equal(result.publicationCompleted, false);
  assert.equal(config.requests(), 6, "one complete export per generation");
});

const id = "11111111-1111-4111-8111-111111111111", stageId = "22222222-2222-4222-8222-222222222222";
async function preparedFixture(t, { reusePublishedCatalog = false, changeTemplate = template => template } = {}) {
  const config = await fixture(t);
  await worker.refreshSeo(config);
  config.projectRoot = config.root;
  config.serviceRoot = config.root;
  config.nginxPath = join(config.root, "nginx.conf");
  await writeFile(config.nginxPath, "old nginx");
  await mkdir(join(config.root, "ops/nginx"), { recursive: true });
  await writeFile(join(config.root, "ops/nginx/ludora-app.conf"), reusePublishedCatalog ? "old nginx" : "new nginx");
  const uiSha = reusePublishedCatalog ? nextSha : sha;
  let compilations = 0, sourceSha = uiSha, installs = 0;
  const deps = {
    source: { prepare: async () => {}, verify: async (_, requested) => { if (requested.uiSha !== sourceSha) throw new Error("Source SHA changed"); },
      verifyCatalogReuse: async (_, base, candidate) => { assert.equal(base, sha); assert.equal(candidate, nextSha); } },
    compile: async ({ outputDirectory }) => {
      compilations++;
      await cp(config.runtimeDirectory, outputDirectory, { recursive: true });
      if (!reusePublishedCatalog) return;
      const template = join(outputDirectory, "template.html"), renderer = join(outputDirectory, "entry-server.mjs");
      await writeFile(template, changeTemplate((await readFile(template, "utf8")).replaceAll("app-old.", "app-new.")));
      await writeFile(renderer, (await readFile(renderer, "utf8")).replace("aboutOnly = false", "aboutOnly = true").replace("'About'", "'New About'"));
      for (const suffix of ["js", "css"]) {
        await unlink(join(outputDirectory, "static/assets", `app-old.${suffix}`));
        await writeFile(join(outputDirectory, "static/assets", `app-new.${suffix}`), `new ${suffix}`);
      }
      const path = join(outputDirectory, "release.json"), release = JSON.parse(await readFile(path, "utf8"));
      release.uiSha = uiSha;
      for (const file of Object.keys(release.files)) release.files[file] = await fileHash(join(outputDirectory, file));
      await writeFile(path, JSON.stringify(release));
    },
    loadWorker: async () => worker,
    serviceGate: async () => {},
    processEvidence: () => ({ pid: 123, holderPid: 124, parentPid: 122, execArgv: ["--max-old-space-size=256"], heapLimitBytes: 304087040, nice: 10,
      cgroup: "/system.slice/ludoradar-seo-stage@fixture.service", holderCgroup: "/system.slice/ludoradar-seo-stage@fixture.service" }),
    nginx: { install: async (candidate) => { installs++; await cp(candidate, config.nginxPath); }, validate: async () => {}, reload: async () => {} },
  };
  const before = config.requests();
  const prepared = await deployment.prepareDeployment(config, { id, uiSha, serviceSha: sha, ...(reusePublishedCatalog && { reusePublishedCatalog }) }, deps);
  assert.equal(prepared.status, "prepared");
  assert.equal(config.requests(), before, "preparation makes no export requests");
  assert.equal(compilations, 1);
  return { config, deps, prepared, source: value => { sourceSha = value; }, compilations: () => compilations, installs: () => installs };
}
async function stageFixture(value, nextId = stageId, deploymentId = id) {
  const result = await deployment.stageDeployment(value.config, { id: deploymentId, stageId: nextId }, value.deps);
  assert.equal(result.status, "generated");
  await writeFile(join(result.attemptDirectory, "cgroup.metrics"), measuredMetrics("/system.slice/ludoradar-seo-stage@fixture.service", {
    wall_seconds: 20, memory_peak: 100000000,
  }));
  return result;
}

test("cold staging permits a complete generation just before its 1440-second total deadline", async t => {
  const value = await preparedFixture(t), { config, deps } = value;
  const previous = await realpath(config.livePath);
  let elapsedMs = 0;
  t.mock.method(performance, "now", () => elapsedMs);
  deps.loadWorker = async () => { elapsedMs = 20000; return worker; };
  const fetchImpl = config.fetchImpl;
  config.fetchImpl = (...args) => { elapsedMs = 1439999; return fetchImpl(...args); };
  const result = await deployment.stageDeployment(config, { id, stageId }, deps);
  assert.equal(result.status, "generated");
  assert.equal(result.rendered, 5);
  assert.equal(result.publicationCompleted, false);
  assert.equal(await realpath(config.livePath), previous);
  await access(join(result.attemptDirectory, "generated.json"));
});

test("cold staging rejects source verification finishing at the 1440-second deadline", async t => {
  const value = await preparedFixture(t), { config, deps } = value;
  const previous = await realpath(config.livePath);
  let elapsedMs = 0, verifications = 0;
  t.mock.method(performance, "now", () => elapsedMs);
  const verify = deps.source.verify;
  deps.source.verify = async (...args) => {
    await verify(...args);
    if (++verifications === 2) elapsedMs = 1440000;
  };
  await assert.rejects(deployment.stageDeployment(config, { id, stageId }, deps), /Stage deadline exceeded/);
  assert.equal(await realpath(config.livePath), previous);
  const attempt = join(value.prepared.pendingDirectory, "stages", stageId);
  await assert.rejects(access(join(attempt, "generated.json")), { code: "ENOENT" });
  assert.equal(JSON.parse(await readFile(join(attempt, "status.json"), "utf8")).publicationCompleted, false);
});

const measuredProcess = cgroup => ({ pid: 123, holderPid: 124, execArgv: ["--max-old-space-size=256"],
  heapLimitBytes: 304087040, nice: 10, cgroup, holderCgroup: cgroup });
const measuredMetrics = (cgroup, overrides = {}) => Object.entries({ version: 1, cgroup, worker_pid: 123, worker_exit: 0,
  remaining_children: 0, wall_seconds: 899, memory_peak: 336052224, memory_high: 335544320, memory_max: 402653184,
  cpu_max: "150000 100000", memory_event_oom: 0, memory_event_oom_kill: 0, memory_event_max: 0,
  cpu_usage_usec: 1000000, ...overrides }).map(([key, value]) => `${key}=${value}`).join("\n");

test("the opt-in release renders only About and rebinds the verified catalog without reading the API", async t => {
  const value = await preparedFixture(t, { reusePublishedCatalog: true });
  const { config, prepared } = value;
  const previous = await realpath(config.livePath);
  const previousManifest = JSON.parse(await readFile(join(previous, "../manifest.json"), "utf8"));
  const previousRoutes = JSON.parse(await readFile(join(previous, "../routes.json"), "utf8"));
  const fetchImpl = config.fetchImpl;
  config.fetchImpl = () => assert.fail("A catalog-reuse stage must not fetch");
  assert.equal(prepared.reusePublishedCatalog, true);
  const stage = await stageFixture(value);
  assert.equal(stage.rendered, 1);
  assert.equal(stage.reused, 4);
  assert.equal(stage.fetchMs, 0);
  assert.equal(await realpath(config.livePath), previous);
  const result = await deployment.finalizeDeployment(config, { id, stageId }, value.deps);
  assert.equal(result.status, "published");
  const manifest = JSON.parse(await readFile(join(result.generationDirectory, "manifest.json"), "utf8"));
  const routes = JSON.parse(await readFile(join(result.generationDirectory, "routes.json"), "utf8"));
  assert.equal(manifest.uiSha, nextSha);
  assert.deepEqual(manifest.source, previousManifest.source);
  assert.deepEqual(routes, { ...previousRoutes, generationId: manifest.generationId });
  assert.deepEqual(Object.keys(manifest.pages), Object.keys(previousManifest.pages));
  for (const path of Object.keys(manifest.pages).filter(path => path !== "/que-es-ludo-radar")) {
    assert.deepEqual(manifest.pages[path], previousManifest.pages[path]);
    const file = path === "/" ? "index.html" : `${path.slice(1)}.html`;
    assert.equal(await readFile(join(config.livePath, file), "utf8"),
      (await readFile(join(previous, file), "utf8")).replaceAll("app-old.", "app-new."));
  }
  assert.match(await readFile(join(config.livePath, "que-es-ludo-radar.html"), "utf8"), /New About/);
  assert.notEqual(manifest.pages["/que-es-ludo-radar"].fingerprint, previousManifest.pages["/que-es-ludo-radar"].fingerprint);
  assert.equal(manifest.pages["/que-es-ludo-radar"].lastmod, manifest.publishedAt);
  assert.equal(await readFile(join(config.livePath, "assets/app-old.js"), "utf8"), "old client asset");
  assert.equal(await readFile(join(config.livePath, "assets/app-new.css"), "utf8"), "new css");
  assert.equal(await readFile(join(config.livePath, "robots.txt"), "utf8"), await readFile(join(previous, "robots.txt"), "utf8"));
  const sitemap = await readFile(join(config.livePath, "sitemap.xml"), "utf8");
  for (const { canonicalPath, lastmod } of Object.values(manifest.pages)) {
    assert.ok(sitemap.includes(`<loc>https://www.ludoradar.mx${canonicalPath}</loc><lastmod>${lastmod}</lastmod>`));
  }
  const daily = await worker.refreshSeo({ ...config, fetchImpl, runtimeDirectory: result.runtimeDirectory });
  assert.equal(daily.status, "complete");
  assert.equal(daily.rendered, 0);
  assert.equal(daily.reused, Object.keys(manifest.pages).length);
  assert.equal(await readFile(join(config.livePath, "sitemap.xml"), "utf8"), sitemap);
});

test("catalog reuse refuses a template change beyond entry asset references", async t => {
  const value = await preparedFixture(t, { reusePublishedCatalog: true,
    changeTemplate: template => template.replace("</head>", "<title>Incompatible</title></head>") });
  const previous = await realpath(value.config.livePath);
  value.config.fetchImpl = () => assert.fail("An incompatible catalog stage must not fetch");
  await assert.rejects(deployment.stageDeployment(value.config, { id, stageId }, value.deps), /incompatible.*template/i);
  assert.equal(await realpath(value.config.livePath), previous);
});

test("catalog reuse is superseded when a daily refresh selects another generation before staging", async t => {
  const { config, deps } = await preparedFixture(t, { reusePublishedCatalog: true });
  await worker.refreshSeo(config);
  deps.loadWorker = async () => assert.fail("A superseded stage must not import a worker");
  assert.deepEqual(await deployment.stageDeployment(config, { id, stageId }, deps),
    { status: "superseded", reason: "selected-generation-changed" });
});

test("catalog reuse rejects a corrupted file in the selected generation", async t => {
  const { config, deps } = await preparedFixture(t, { reusePublishedCatalog: true });
  const previous = await realpath(config.livePath);
  await writeFile(join(previous, "game/1/game.html"), "corrupted previous page");
  config.fetchImpl = () => assert.fail("A corrupted catalog stage must not fetch");
  await assert.rejects(deployment.stageDeployment(config, { id, stageId }, deps), /Validated generation file changed/);
  assert.equal(await realpath(config.livePath), previous);
});

test("stage and daily service units configure a 150% CPU quota", async () => {
  const stage = await readFile(new URL("../../../ops/seo/ludoradar-seo-stage@.service", import.meta.url), "utf8");
  const daily = await readFile(new URL("../../../ops/seo/ludoradar-seo-refresh.service", import.meta.url), "utf8");
  assert.match(stage, /^CPUQuota=150%$/m);
  assert.match(daily, /^CPUQuota=150%$/m);
});

for (const { unit, limit, options } of [
  { unit: "ludoradar-seo-stage@fixture.service", limit: 1500 },
  { unit: "ludoradar-seo-refresh.service", limit: 2700, options: { timeoutSeconds: 2700 } },
]) {
  test(`${unit} resource gate enforces the 150% CPU quota and ${limit}-second boundary`, async t => {
    const root = await mkdtemp(join(tmpdir(), "ludoradar-resource-gate-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const path = join(root, "cgroup.metrics"), cgroup = `/system.slice/${unit}`;
    const generated = { process: measuredProcess(cgroup) };
    for (const seconds of [601, limit - 1]) {
      await writeFile(path, measuredMetrics(cgroup, { wall_seconds: seconds }));
      const metrics = await deployment.readResourceGate(path, generated, options);
      assert.equal(metrics.wall_seconds, String(seconds));
      assert.equal(metrics.cpu_max, "150000 100000");
    }
    for (const seconds of [limit, limit + 1]) {
      await writeFile(path, measuredMetrics(cgroup, { wall_seconds: seconds }));
      await assert.rejects(deployment.readResourceGate(path, generated, options), /resource gate/);
    }
    await writeFile(path, measuredMetrics(cgroup, { cpu_max: "50000 100000" }));
    await assert.rejects(deployment.readResourceGate(path, generated, options), /resource gate/);
  });
}

test("the extended resource deadline retains CPU, memory, exit and identity enforcement", async t => {
  const root = await mkdtemp(join(tmpdir(), "ludoradar-resource-policy-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, "cgroup.metrics"), cgroup = "/system.slice/ludoradar-seo-refresh.service";
  const processInfo = measuredProcess(cgroup);
  const options = { timeoutSeconds: 2700 };
  for (const metrics of [{ memory_peak: 402653185 }, { memory_high: 335544321 }, { memory_max: 402653185 },
    { cpu_max: "100000 100000" }, { memory_event_oom: 1 }, { memory_event_oom_kill: 1 }, { memory_event_max: 1 },
    { worker_exit: 1 }, { remaining_children: 1 }, { worker_pid: 125 }, { cgroup: "/system.slice/unrelated.service" },
    { cpu_usage_usec: "" }]) {
    await writeFile(path, measuredMetrics(cgroup, metrics));
    await assert.rejects(deployment.readResourceGate(path, { process: processInfo }, options), /resource gate|Missing cgroup metric/);
  }
  await writeFile(path, measuredMetrics(cgroup));
  for (const evidence of [{ execArgv: [] }, { heapLimitBytes: 335544321 }, { nice: 0 }, { holderPid: undefined },
    { cgroup: "/system.slice/unrelated.service" }, { holderCgroup: "/system.slice/unrelated.service" }]) {
    await assert.rejects(deployment.readResourceGate(path, { process: { ...processInfo, ...evidence } }, options), /resource gate/);
  }
});

test("prepare, cold stage and finalize publish once without another export and retain the previous release", async t => {
  const value = await preparedFixture(t), { config, deps } = value;
  const previous = await realpath(config.livePath), stage = await stageFixture(value), requests = config.requests();
  assert.equal(await realpath(config.livePath), previous);
  const result = await deployment.finalizeDeployment(config, { id, stageId }, deps);
  assert.equal(result.status, "published");
  assert.equal(config.requests(), requests);
  assert.equal(await readFile(config.nginxPath, "utf8"), "new nginx");
  assert.equal(await realpath(config.livePath), join(config.stateDirectory, "generations", stage.generationId, "public"));
  await access(previous);
  assert.equal(JSON.parse(await readFile(join(result.generationDirectory, "manifest.json"), "utf8")).runtimeDirectory, result.runtimeDirectory);
});

test("busy and superseded finalization preserve pending artifacts; a fresh stage reuses compilation", async t => {
  const value = await preparedFixture(t), { config, deps } = value;
  const staged = await stageFixture(value);
  const busy = await withGenerationLock(config.lockPath, () => deployment.finalizeDeployment(config, { id, stageId }, deps));
  assert.equal(busy.status, "skipped");
  await worker.refreshSeo(config);
  await access(join(value.prepared.pendingDirectory, "runtime/release.json"));
  const current = await realpath(config.livePath);
  const superseded = await deployment.finalizeDeployment(config, { id, stageId }, deps);
  assert.equal(superseded.status, "superseded");
  assert.equal(await realpath(config.livePath), current);
  await access(staged.stageDirectory);
  const freshId = "33333333-3333-4333-8333-333333333333";
  await stageFixture(value, freshId);
  assert.equal((await deployment.finalizeDeployment(config, { id, stageId: freshId }, deps)).status, "published");
  assert.equal(value.compilations(), 1);
});

for (const problem of ["source", "runtime", "nginx", "rename", "publication", "metrics", "service-exit", "unexpected-output"]) {
  test(`finalization fails closed on ${problem} and retains truthful candidate locations`, async t => {
    const value = await preparedFixture(t), { config, deps } = value;
    const stage = await stageFixture(value), previous = await realpath(config.livePath);
    if (problem === "source") value.source("b".repeat(40));
    if (problem === "runtime") await writeFile(join(value.prepared.pendingDirectory, "runtime/entry-server.mjs"), "corrupted");
    if (problem === "nginx") deps.nginx.validate = async () => { throw new Error("fixture nginx failure"); };
    if (problem === "rename") deps.rename = async (from, to) => { if (from === stage.stageDirectory) throw new Error("fixture rename failure"); return rename(from, to); };
    if (problem === "publication") deps.publish = async () => { throw new Error("fixture publish failure"); };
    if (problem === "metrics") await writeFile(join(stage.attemptDirectory, "cgroup.metrics"), "worker_exit=0\n");
    if (problem === "service-exit") deps.serviceGate = async () => { throw new Error("service has not completed successfully"); };
    if (problem === "unexpected-output") await writeFile(join(stage.stageDirectory, "public/unvalidated.html"), "unexpected output");
    const result = await deployment.finalizeDeployment(config, { id, stageId }, deps);
    assert.equal(result.status, "failed");
    assert.equal(result.publicationCompleted, false);
    assert.equal(await realpath(config.livePath), previous);
    assert.equal(await readFile(config.nginxPath, "utf8"), "old nginx");
    await access(result.runtimeDirectory);
    await access(result.generationDirectory);
  });
}

test("post-publication cleanup failure reports failure without rolling back the selected site or Nginx", async t => {
  const value = await preparedFixture(t), { config, deps } = value;
  const stage = await stageFixture(value);
  deps.prune = async () => { throw new Error("fixture cleanup failure"); };
  const result = await deployment.finalizeDeployment(config, { id, stageId }, deps);
  assert.equal(result.status, "failed"); assert.equal(result.publicationCompleted, true);
  assert.match(result.error, /cleanup failure/);
  assert.equal(await realpath(config.livePath), join(result.generationDirectory, "public"));
  assert.equal(await readFile(config.nginxPath, "utf8"), "new nginx");
  await access(result.runtimeDirectory);
  assert.equal(JSON.parse(await readFile(join(stage.attemptDirectory, "finalize-status.json"), "utf8")).publicationCompleted, true);
});

for (const cleanupFailure of [false, true]) {
  test(`finalization retry preserves ${cleanupFailure ? "post-publication failure" : "successful publication"} and rollback provenance`, async t => {
    const value = await preparedFixture(t), { config, deps } = value;
    const previous = await realpath(config.livePath);
    await unlink(config.livePath); await cp(previous, config.livePath, { recursive: true });
    const nextId = "55555555-5555-4555-8555-555555555555";
    await deployment.prepareDeployment(config, { id: nextId, uiSha: sha, serviceSha: sha }, deps);
    const stage = await stageFixture(value, stageId, nextId);
    if (cleanupFailure) deps.prune = async () => { throw new Error("original cleanup failure"); };
    const first = await deployment.finalizeDeployment(config, { id: nextId, stageId }, deps);
    assert.equal(first.status, cleanupFailure ? "failed" : "published");
    assert.equal(first.publicationCompleted, true);
    await access(first.previousLiveDirectory);
    const originalStatus = await readFile(join(stage.attemptDirectory, "finalize-status.json"), "utf8");
    const originalPublication = await readFile(join(stage.attemptDirectory, "publication.json"), "utf8");
    assert.equal(JSON.parse(originalPublication).previousLiveDirectory, first.previousLiveDirectory);
    const requests = config.requests(), installs = value.installs();
    const second = await deployment.finalizeDeployment(config, { id: nextId, stageId }, deps);
    assert.equal(second.publicationCompleted, true, "retry must acknowledge the actual selected publication");
    assert.equal(second.status, first.status);
    assert.equal(second.previousLiveDirectory, first.previousLiveDirectory);
    assert.equal(second.runtimeDirectory, first.runtimeDirectory);
    assert.equal(second.generationDirectory, first.generationDirectory);
    assert.equal(second.currentlySelected, true);
    if (cleanupFailure) assert.equal(second.error, "original cleanup failure");
    assert.equal(await readFile(join(stage.attemptDirectory, "finalize-status.json"), "utf8"), originalStatus);
    assert.equal(await readFile(join(stage.attemptDirectory, "publication.json"), "utf8"), originalPublication);
    assert.equal(config.requests(), requests); assert.equal(value.installs(), installs);
    if (process.platform === "linux") {
      const rollback = await deployment.rollbackLegacy(config, { id: nextId, stageId }, deps);
      assert.equal(rollback.status, "rolled-back");
      assert.equal(await realpath(config.livePath), first.previousLiveDirectory);
    }
  });
}

test("retry of a published stage cannot claim success after a later daily generation supersedes it", async t => {
  const value = await preparedFixture(t), { config, deps } = value;
  const stage = await stageFixture(value);
  const published = await deployment.finalizeDeployment(config, { id, stageId }, deps);
  const originalStatus = await readFile(join(stage.attemptDirectory, "finalize-status.json"), "utf8");
  await worker.refreshSeo({ ...config, runtimeDirectory: published.runtimeDirectory });
  const current = await realpath(config.livePath), requests = config.requests();
  const result = await deployment.finalizeDeployment(config, { id, stageId }, deps);
  assert.equal(result.status, "superseded");
  assert.equal(result.publicationCompleted, true);
  assert.equal(result.currentlySelected, false);
  assert.equal(result.previousLiveDirectory, published.previousLiveDirectory);
  assert.equal(await realpath(config.livePath), current);
  assert.equal(config.requests(), requests);
  assert.equal(await readFile(join(stage.attemptDirectory, "finalize-status.json"), "utf8"), originalStatus);
});

test("a published retry verifies current output integrity without rewriting its successful provenance", async t => {
  const value = await preparedFixture(t), { config, deps } = value;
  const stage = await stageFixture(value);
  const published = await deployment.finalizeDeployment(config, { id, stageId }, deps);
  const originalStatus = await readFile(join(stage.attemptDirectory, "finalize-status.json"), "utf8");
  const file = join(published.generationDirectory, "public/game/1/game.html"), originalHtml = await readFile(file, "utf8");
  await writeFile(file, "corrupted selected HTML");
  const failed = await deployment.finalizeDeployment(config, { id, stageId }, deps);
  assert.equal(failed.status, "failed"); assert.equal(failed.publicationCompleted, true); assert.equal(failed.currentlySelected, true);
  assert.match(failed.error, /verification failed/);
  assert.equal(await readFile(join(stage.attemptDirectory, "finalize-status.json"), "utf8"), originalStatus);
  await writeFile(file, originalHtml);
  assert.equal((await deployment.finalizeDeployment(config, { id, stageId }, deps)).status, "published");
});

test("Linux bootstrap rollback verifies the preserved legacy tree and restores its Nginx config", { skip: process.platform !== "linux" }, async t => {
  const value = await preparedFixture(t), { config, deps } = value;
  const previous = await realpath(config.livePath);
  await unlink(config.livePath); await cp(previous, config.livePath, { recursive: true });
  // Create a new preparation after deliberately switching this isolated fixture to legacy output.
  const nextId = "44444444-4444-4444-8444-444444444444";
  await deployment.prepareDeployment(config, { id: nextId, uiSha: sha, serviceSha: sha }, deps);
  await stageFixture(value, stageId, nextId);
  const published = await deployment.finalizeDeployment(config, { id: nextId, stageId }, deps);
  assert.equal(published.status, "published");
  const rolledBack = await deployment.rollbackLegacy(config, { id: nextId, stageId }, deps);
  assert.equal(rolledBack.status, "rolled-back");
  assert.equal(await realpath(config.livePath), published.previousLiveDirectory);
  assert.equal(await readFile(config.nginxPath, "utf8"), "old nginx");
});
