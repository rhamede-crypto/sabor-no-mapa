import { createHash, randomUUID } from "node:crypto";
import { SignJWT, importPKCS8 } from "jose";
import sharp from "sharp";
import { ensure, Problem } from "../public/domain.js";

export async function convert(data) {
  ensure(
    typeof data === "string" &&
      /^data:image\/(jpeg|png|webp);base64,/.test(data),
    "Escolha uma foto JPEG, PNG ou WebP.",
  );
  const raw = Buffer.from(data.split(",")[1], "base64");
  ensure(raw.length <= 1500000, "Foto muito grande.", 413);
  try {
    const img = sharp(raw, { limitInputPixels: 16000000 });
    const info = await img.metadata();
    ensure(["jpeg", "png", "webp"].includes(info.format), "Formato inválido.");
    const bytes = await img
      .rotate()
      .resize({
        width: 1200,
        height: 1000,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer();
    ensure(bytes.length <= 1048576, "Use uma imagem menor.");
    return bytes;
  } catch {
    throw new Problem(400, "Imagem inválida ou muito grande.");
  }
}

export async function storage(url, encodedKey) {
  const key = await importPKCS8(
    Buffer.from(encodedKey, "base64").toString(),
    "EdDSA",
  );
  async function request(method, path, body) {
    const hash = body
      ? createHash("sha256").update(body).digest("hex")
      : undefined;
    const signature = await new SignJWT({
      method,
      path,
      hash,
      setup: method === "POST",
    })
      .setProtectedHeader({ alg: "EdDSA" })
      .setAudience("sabor-fotos")
      .setIssuedAt()
      .setExpirationTime("60s")
      .sign(key);
    const r = await fetch(url + "/functions/v1/fotos", {
      method,
      headers: { "x-signature": signature, "content-type": "image/webp" },
      body,
      signal: AbortSignal.timeout(15000),
    });
    ensure(r.ok, "O armazenamento não respondeu. Tente novamente.", 502);
  }
  const file = () => "restaurantes/" + randomUUID() + ".webp";
  const prefix = url + "/storage/v1/object/public/sabor-fotos/";
  return {
    setup: () => request("POST", file()),
    async upload(data) {
      const path = file();
      await request("PUT", path, await convert(data));
      return prefix + path;
    },
    async remove(url) {
      if (url?.startsWith(prefix))
        await request("DELETE", url.slice(prefix.length));
    },
  };
}
