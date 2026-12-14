// Finds a Playwright install in a sibling checkout and serves public/ for the browser gate and `npm start`.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript", json: "application/json", css: "text/css" };
export async function serve({ host = "127.0.0.1", port = 0 } = {}) {
  const root = new URL("../public", import.meta.url).pathname;
  const srv = createServer(async (req, res) => {
    const p = new URL(req.url, "http://x").pathname, name = p === "/" ? "/index.html" : p;
    if (name.includes("..")) { res.writeHead(400); return res.end("No."); }
    try { const body = await readFile(root + name); res.writeHead(200, { "Content-Type": TYPES[name.split(".").pop()] || "application/octet-stream", "Cache-Control": "no-store" }); res.end(body); }
    catch { res.writeHead(404); res.end("Nothing here."); }
  });
  await new Promise(r => srv.listen(port, host, r));
  return { url: `http://${host === "127.0.0.1" ? "localhost" : host}:${srv.address().port}/`, close: () => srv.close() };
}
export async function launch() {
  const bases = [new URL("../", import.meta.url).pathname, "/home/matt/Code/readerful/", "/home/matt/Code/killsaws/"];
  let found = null;
  for (const b of bases) for (const m of ["playwright-core", "playwright"]) { if (found) break; try { found = createRequire(b + "noop.js")(m); } catch { } }
  if (!found) throw new Error("No playwright or playwright-core found in " + bases.join(", "));
  return found.chromium.launch({ executablePath: process.env.CHROMIUM || "/usr/bin/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--mute-audio"] });
}
