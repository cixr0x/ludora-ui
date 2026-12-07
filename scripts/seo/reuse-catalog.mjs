import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { sameBase } from "./base.mjs";
import { checkedDirectory, uuid } from "./paths.mjs";
import { fileHash, readVerifiedRuntime, verifyGeneration } from "./publish.mjs";

export async function capturePublishedCatalog(stateDirectory, base) {
  if (base.kind !== "managed") throw new Error("Catalog reuse requires a selected managed generation");
  const generationDirectory = await checkedDirectory(stateDirectory, ["generations", uuid(base.generationId)]);
  if (await checkedDirectory(generationDirectory, ["public"]) !== base.publicDirectory) {
    throw new Error("Selected generation is outside the managed catalog");
  }
  const runtime = basename(base.runtimeDirectory);
  const prefix = base.uiSha.slice(0, 12) + "-";
  if (!/^[a-f0-9]{40}$/.test(base.uiSha) || !runtime.startsWith(prefix) ||
      await checkedDirectory(stateDirectory, ["runtimes", prefix + uuid(runtime.slice(prefix.length))]) !== base.runtimeDirectory) {
    throw new Error("Selected runtime is outside the managed catalog");
  }
  return { identity: base, validationHash: await fileHash(join(generationDirectory, "validation.json")),
    runtimeReleaseHash: await fileHash(join(base.runtimeDirectory, "release.json")) };
}

const entryTags = [
  /<script type="module" crossorigin src="\/assets\/[\w.-]+\.js"><\/script>/g,
  /<link rel="stylesheet" crossorigin href="\/assets\/[\w.-]+\.css">/g,
];

function entryAssetRebinder(previousTemplate, template) {
  function tags(document) {
    const end = document.indexOf("</head>");
    return entryTags.map(pattern => {
      const matches = end < 0 ? [] : document.slice(0, end).match(pattern) ?? [];
      if (matches.length !== 1) throw new Error("Incompatible entry assets in the publish template");
      return matches[0];
    });
  }
  const nextTags = tags(template), oldTags = tags(previousTemplate);
  function rebind(document) {
    const boundary = document.indexOf("</head>");
    let head = document.slice(0, boundary);
    for (const [index, oldTag] of oldTags.entries()) {
      if (boundary < 0 || head.split(oldTag).length !== 2) throw new Error("Published document is missing its expected entry tag");
      head = head.replace(oldTag, nextTags[index]);
    }
    return head + document.slice(boundary);
  }
  if (rebind(previousTemplate) !== template) throw new Error("Incompatible publish template change outside entry assets");
  return rebind;
}

export async function readPublishedCatalog({ stateDirectory, base, expected, release, template, check }) {
  if (!sameBase(await capturePublishedCatalog(stateDirectory, base), expected)) throw new Error("Selected catalog changed since preparation");
  const generationDirectory = join(stateDirectory, "generations", base.generationId);
  await verifyGeneration(generationDirectory, check);
  const previousRelease = await readVerifiedRuntime(base.runtimeDirectory);
  if (previousRelease.uiSha !== base.uiSha || previousRelease.siteUrl !== release.siteUrl ||
      previousRelease.indexingEnabled !== release.indexingEnabled) throw new Error("Incompatible selected catalog runtime, site URL or indexing policy");
  const previousTemplate = await readFile(join(base.runtimeDirectory, "template.html"), "utf8");
  const rebind = entryAssetRebinder(previousTemplate, template);
  const routes = JSON.parse(await readFile(join(generationDirectory, "routes.json"), "utf8"));
  if (routes.version !== 1 || routes.generationId !== base.generationId) throw new Error("Selected catalog routes do not match its generation");
  const { files } = JSON.parse(await readFile(join(generationDirectory, "validation.json"), "utf8"));
  const assetHashes = Object.fromEntries(Object.entries(files).filter(([file]) => file.startsWith("assets/")));
  return { routes, rebind, assetHashes };
}
