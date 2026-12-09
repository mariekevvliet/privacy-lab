// De taalmodellen in Node (commandoregel): bestanden in een gewone map, runtime uit node_modules.
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { BlobCache } from "@doccloak/core";
import { laadTaalmodel, type ModelId, type Taalmodel } from "./index.js";

/** Modelbestanden als gewone bestanden in een map, met een hash van de URL als naam. */
export function mapCache(map: string): BlobCache {
  const bestand = (url: string) => path.join(map, createHash("sha256").update(url).digest("hex"));
  return {
    async match(url) {
      try {
        return new Blob([await readFile(bestand(url))]);
      } catch {
        return undefined;
      }
    },
    async put(url, blob) {
      await mkdir(map, { recursive: true });
      await writeFile(bestand(url), Buffer.from(await blob.arrayBuffer()));
      return true;
    },
    async delete(url) {
      await rm(bestand(url), { force: true });
    },
  };
}

export class NietGedownload extends Error {}

/** Map met de ONNX-runtime die DocCloak.Core zelf meebrengt. */
export function runtimeMap(): string {
  const req = createRequire(import.meta.url);
  const core = path.dirname(req.resolve("@doccloak/core"));
  return pathToFileURL(path.dirname(req.resolve("onnxruntime-web/wasm", { paths: [core] }))).href + "/";
}

export async function laadTaalmodelUitMap(
  model: ModelId,
  map: string,
  opties: { downloadToegestaan?: boolean; voortgang?: (procent: number) => void } = {},
): Promise<Taalmodel> {
  if (!opties.downloadToegestaan && !(await staatInMap(model, map))) throw new NietGedownload(`het taalmodel staat nog niet in ${map}`);
  const weiger: typeof fetch = async () => {
    throw new NietGedownload(`het taalmodel staat nog niet in ${map}`);
  };
  // DocCloak meldt "Model verified" via console.info; op de commandoregel hoort dat op stderr, niet tussen de uitvoer.
  const info = console.info;
  console.info = (...a: unknown[]) => process.stderr.write(a.join(" ") + "\n");
  try {
    return await laadTaalmodel(model, {
      modelCache: mapCache(map),
      fetch: opties.downloadToegestaan ? globalThis.fetch.bind(globalThis) : weiger,
      wasmPad: runtimeMap(),
      voortgang: opties.voortgang,
    });
  } finally {
    console.info = info;
  }
}

/** Staan alle bestanden van dit model al (gecontroleerd) in de map? */
export async function staatInMap(model: ModelId, map: string): Promise<boolean> {
  const { isProviderCached } = await import("@doccloak/core");
  const c = mapCache(map);
  return isProviderCached({ has: async (url) => (await c.match(url)) !== undefined, delete: c.delete }, model);
}
