import { defineConfig, type Plugin } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const hier = path.dirname(fileURLToPath(import.meta.url));

// Content-Security-Policy voor de gebouwde app.
// - Geen verbinding naar buiten, met één uitzondering: Hugging Face, waar het taalmodel staat. De app maakt die
//   verbinding alleen als iemand namenherkenning met het taalmodel aanzet, en dan alleen om het model te downloaden.
// - 'wasm-unsafe-eval' is nodig om het taalmodel (WebAssembly) te laten draaien; gewone eval blijft verboden.
const MODELBRON = "https://huggingface.co https://*.huggingface.co https://*.hf.co";
const CSP = [
  "default-src 'self'",
  `connect-src 'self' blob: ${MODELBRON}`, // blob: = het al gedownloade model uit de eigen cache inlezen
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join("; ");

// De privacyfilter gebruikt van DocCloak.Core alleen de herkenningspijplijn (regels, overlap, doortrekken).
// Het hoofdpakket haalt ook de taalmodellen en ONNX Runtime binnen; die horen pas te laden als iemand het
// taalmodel aanzet. Daarom gaat de import vanuit privacyfilter-core rechtstreeks naar pipeline.js.
function alleenPijplijn(): Plugin {
  const pijplijn = path.join(realpathSync(path.resolve(hier, "../privacyfilter/core/node_modules/@doccloak/core")), "dist", "pipeline.js");
  return {
    name: "privacy-lab-alleen-pijplijn",
    enforce: "pre",
    resolveId(id, importer) {
      if (id === "@doccloak/core" && importer && /privacyfilter\/core\/src\/motor\.ts$/.test(importer)) return pijplijn;
      return null;
    },
    // Apache-2.0 vraagt de vermelding en de licentie mee te leveren met wie de code verspreidt.
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "NOTICE.txt", source: readFileSync(path.resolve(hier, "../../NOTICE")) });
      this.emitFile({
        type: "asset",
        fileName: "LICENSE-DocCloak.Core.txt",
        source: readFileSync(path.resolve(hier, "../../LICENSES/Apache-2.0-DocCloak.Core.txt")),
      });
    },
  };
}

// De rekenmotor van het taalmodel (ONNX runtime). Wordt meegeleverd in ort/, maar alleen geladen als iemand
// het taalmodel aanzet; hij zit daarom niet in de offline-voorraad die iedereen bij het eerste bezoek binnenhaalt.
// De gewone WASM-build van ONNX Runtime; die gebruiken de modellen van DocCloak.Core (BardS.ai en GLiNER).
const ORT_BESTANDEN = ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"];
function ortMap(): string {
  // pnpm: DocCloak.Core staat (via een link) naast zijn eigen afhankelijkheden, waaronder onnxruntime-web.
  const core = realpathSync(path.resolve(hier, "../ner/node_modules/@doccloak/core"));
  return path.join(path.dirname(path.dirname(core)), "onnxruntime-web", "dist");
}

function bestandenIn(map: string, basis = map): string[] {
  return readdirSync(map).flatMap((n) => {
    const p = path.join(map, n);
    return statSync(p).isDirectory() ? bestandenIn(p, basis) : [path.relative(basis, p).split(path.sep).join("/")];
  });
}

/** Levert ort/ in dev en zet de bestanden in de build. */
function ortRuntime(): Plugin {
  return {
    name: "privacy-lab-ort",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /\/ort\/([^?]+)/.exec(req.url ?? "");
        if (!m || !ORT_BESTANDEN.includes(m[1]!)) return next();
        res.setHeader("Content-Type", m[1]!.endsWith(".wasm") ? "application/wasm" : "text/javascript");
        res.end(readFileSync(path.join(ortMap(), m[1]!)));
      });
    },
    generateBundle(_opties, bundel) {
      for (const f of ORT_BESTANDEN) this.emitFile({ type: "asset", fileName: `ort/${f}`, source: readFileSync(path.join(ortMap(), f)) });
      // ONNX Runtime verwijst zelf ook naar zijn .wasm-bestanden, waardoor Vite er kopieën van maakt. Die worden
      // nooit gebruikt (de app wijst naar ort/), dus weg ermee: scheelt 66 MB op de server.
      for (const naam of Object.keys(bundel)) if (/^assets\/ort-wasm.*\.wasm$/.test(naam)) delete bundel[naam];
    },
  };
}

/** Maakt sw.js met de lijst van alle gebouwde bestanden, zodat de app na één keer laden offline werkt. */
function offline(): Plugin {
  return {
    name: "privacy-lab-offline",
    apply: "build",
    transformIndexHtml: (html) => html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}">`),
    generateBundle(_opties, bundle) {
      const publiek = bestandenIn(path.join(hier, "public"));
      const lijst = ["./", ...Object.keys(bundle), ...publiek].filter((f) => !f.endsWith(".map") && f !== "sw.js" && !f.startsWith("ort/") && !f.endsWith(".wasm"));
      const versie = createHash("sha256").update(lijst.sort().join("\n")).digest("hex").slice(0, 12);
      const bron = `// Gegenereerd bij het bouwen. Cache-first voor de eigen bestanden; het taalmodel zelf bewaart de browser apart.
const CACHE = "privacy-lab-${versie}";
const LOSSE_CACHE = "privacy-lab-ort";
const BESTANDEN = ${JSON.stringify(lijst.map((f) => (f.startsWith("./") ? f : "./" + f)))};
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BESTANDEN)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("privacy-lab-") && k !== CACHE && k !== LOSSE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(
    // ignoreVary: servers sturen vaak "Vary: Origin"; module-scripts hebben een Origin-header, addAll niet.
    caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((r) => {
      if (r) return r;
      if (e.request.mode === "navigate") return caches.match("./index.html", { ignoreVary: true }).then((i) => i || fetch(e.request));
      // De rekenmotor (ort/) pas bewaren als hij gebruikt is, zodat het taalmodel daarna ook offline werkt.
      if (url.pathname.includes("/ort/") || url.pathname.endsWith(".wasm")) {
        return fetch(e.request).then((antw) => {
          // Alleen echte bestanden bewaren, geen foutpagina's (een server kan HTML teruggeven voor een onbekend pad).
          if (antw.ok && !(antw.headers.get("content-type") || "").includes("text/html")) { const kopie = antw.clone(); caches.open(LOSSE_CACHE).then((c) => c.put(e.request, kopie)); }
          return antw;
        });
      }
      return fetch(e.request);
    }),
  );
});
`;
      this.emitFile({ type: "asset", fileName: "sw.js", source: bron });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [svelte(), alleenPijplijn(), ortRuntime(), offline()],
  build: { target: "es2022", sourcemap: false, chunkSizeWarningLimit: 3000 }, // exceljs, faker en het taalmodel zijn groot; lokaal geen probleem
});
