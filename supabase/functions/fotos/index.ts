// Somente o servidor Node assina operações. A chave administrativa fica no Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";
import { jwtVerify, importSPKI } from "npm:jose@6";
import { publicKey } from "./public-key.ts";
const key = await importSPKI(publicKey, "EdDSA");
const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);
const bucket = "sabor-fotos";
Deno.serve(async (req) => {
  try {
    const { payload: p } = await jwtVerify(
      req.headers.get("x-signature") || "",
      key,
      { audience: "sabor-fotos", algorithms: ["EdDSA"], maxTokenAge: "60s" },
    );
    const path = String(p.path);
    if (
      req.method !== p.method ||
      !/^restaurantes\/[a-f0-9-]{36}\.webp$/.test(path)
    )
      return new Response(null, { status: 403 });
    if (req.method === "PUT") {
      const size = Number(req.headers.get("content-length"));
      if (!size || size > 1048576) return new Response(null, { status: 413 });
      const bytes = await req.arrayBuffer();
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("");
      if (hash !== p.hash) return new Response(null, { status: 403 });
      const { error } = await db.storage
        .from(bucket)
        .upload(path, bytes, { contentType: "image/webp", upsert: false });
      if (error) return new Response(null, { status: 502 });
    } else if (req.method === "DELETE") {
      const { error } = await db.storage.from(bucket).remove([path]);
      if (error) return new Response(null, { status: 502 });
    } else if (req.method === "POST" && p.setup === true) {
      const { data } = await db.storage.getBucket(bucket);
      if (!data) {
        const { error } = await db.storage.createBucket(bucket, {
          public: true,
          fileSizeLimit: 1048576,
          allowedMimeTypes: ["image/webp"],
        });
        if (error) return new Response(null, { status: 502 });
      }
    } else return new Response(null, { status: 405 });
    return Response.json({ ok: true });
  } catch {
    return new Response(null, { status: 401 });
  }
});
