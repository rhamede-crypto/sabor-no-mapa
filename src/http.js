import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { Problem, ensure } from "../public/domain.js";
const types = {
  html: "text/html; charset=utf-8",
  css: "text/css",
  js: "text/javascript",
  svg: "image/svg+xml",
  woff2: "font/woff2",
  png: "image/png",
};
async function body(req) {
  ensure(
    req.headers["content-type"]?.startsWith("application/json"),
    "Envie JSON.",
    415,
  );
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    ensure(size <= 2100000, "Arquivo muito grande.", 413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw new Problem(400, "JSON inválido.");
  }
}
export function app({ config, catalog, verify, health }) {
  return createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://images.unsplash.com https://tile.openstreetmap.org https://*.supabase.co; connect-src 'self' https://*.googleapis.com https://*.firebaseapp.com; frame-src https://*.firebaseapp.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    );
    res.setHeader("Cache-Control", "no-store");
    const json = (code, data) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    try {
      const { pathname, searchParams: p } = new URL(
        req.url,
        "http://localhost",
      );
      const method = req.method;
      if (pathname === "/healthz") return json(200, await health());
      if (pathname === "/api/config") return json(200, config);
      if (pathname.startsWith("/api/")) {
        ensure(catalog, "Serviço indisponível.", 503);
        const match = /^\/api\/places(?:\/([a-z0-9-]+))?$/.exec(pathname);
        ensure(match, "Rota não encontrada.", 404);
        const id = match[1],
          mine = p.get("mine") === "1";
        const user = req.headers.authorization
          ? await verify(req.headers.authorization)
          : null;
        const view = ({ owner, revision, ...row }) => ({
          ...row,
          mine: !!user && owner === user,
        });
        if (method === "GET" && !id) {
          if (mine) ensure(user, "Entre para ver seus locais.", 401);
          else
            ensure(
              ["lat", "lng", "radius"].every((k) => p.get(k)?.trim()),
              "Informe o centro e o raio.",
            );
          const result = await catalog.list({
            owner: mine ? user : null,
            lat: Number(p.get("lat")),
            lng: Number(p.get("lng")),
            radius: Number(p.get("radius")),
          });
          res.setHeader("X-Cache", result.cache);
          return json(200, result.rows.map(view));
        }
        ensure(user, "Entre para continuar.", 401);
        if (method === "DELETE" && id) {
          await catalog.remove(id, user);
          return json(200, { ok: true });
        }
        if ((method === "POST" && !id) || (method === "PUT" && id))
          return json(
            id ? 200 : 201,
            view(await catalog.save(await body(req), user, id)),
          );
        throw new Problem(405, "Método inválido.");
      }
      const file = pathname === "/" ? "index.html" : pathname.slice(1);
      const ext = file.split(".").pop();
      ensure(
        method === "GET" &&
          /^[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(file) &&
          Object.hasOwn(types, ext),
        "Não encontrado.",
        404,
      );
      const content = await readFile(
        new URL("../dist/" + file, import.meta.url),
      );
      res.writeHead(200, { "Content-Type": types[ext] });
      res.end(content);
    } catch (e) {
      if (e instanceof Problem) return json(e.status, { error: e.message });
      if (e.code === "ENOENT") return json(404, { error: "Não encontrado." });
      console.error("Falha na operação", e.name, e.code);
      json(503, {
        error: "Serviço indisponível. Tente novamente em instantes.",
      });
    }
  });
}
