import { EncryptJWT, jwtDecrypt } from "jose";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { ensure, validate, nearQuery } from "../public/domain.js";

// A versão separa resultados de antes e depois de uma escrita. Entradas antigas expiram.
export function catalog(collection, cache, photos) {
  const versionKey = "sabor:v2:catalog";
  // Uma reinicialização descarta as chaves locais e provoca novas leituras no Atlas.
  const lookupKey = randomBytes(32);
  const contentKey = randomBytes(32);
  let localVersion = randomUUID();
  async function safe(fn) {
    if (cache?.isReady)
      try {
        return await fn();
      } catch {
        console.warn("Cache indisponível");
      }
  }
  async function invalidate() {
    localVersion = randomUUID();
    await safe(() => cache.set(versionKey, localVersion));
  }
  async function discard(photo) {
    try {
      await photos.remove(photo);
    } catch {
      console.warn("Limpeza de foto pendente");
    }
  }
  async function list({ lng, lat, radius, owner }) {
    if (owner)
      return {
        rows: await collection
          .find({ owner })
          .sort({ updatedAt: -1 })
          .toArray(),
        cache: "PRIVATE",
      };
    const query = nearQuery(lng, lat, radius);
    const version = await safe(() => cache.get(versionKey));
    // A chave do Redis não contém a posição pesquisada. O conteúdo inclui o
    // proprietário e fica protegido mesmo em um banco de cache compartilhado.
    const digest = createHmac("sha256", lookupKey)
      .update(JSON.stringify([localVersion, version, lng, lat, radius]))
      .digest("hex");
    const key = "sabor:v2:near:" + digest;
    const hit = await safe(async () => {
      const data = await cache.get(key);
      if (!data) return;
      const { payload } = await jwtDecrypt(data, contentKey, {
        audience: key,
        keyManagementAlgorithms: ["dir"],
        contentEncryptionAlgorithms: ["A256GCM"],
      });
      return payload.rows;
    });
    if (hit) return { rows: hit, cache: "HIT" };
    const rows = await collection.find(query).limit(100).toArray();
    const stored = await safe(async () => {
      const data = await new EncryptJWT({ rows })
        .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
        .setExpirationTime("60s")
        .setAudience(key)
        .encrypt(contentKey);
      return cache.set(key, data, { EX: 60 });
    });
    return { rows, cache: stored ? "MISS" : "BYPASS" };
  }
  async function save(input, owner, id) {
    ensure(owner, "Entre para cadastrar.", 401);
    const fields = validate(input);
    const old = id ? await collection.findOne({ _id: id, owner }) : null;
    if (id) ensure(old, "Local não encontrado na sua conta.", 404);
    ensure(old || input.image, "Inclua uma foto.");
    const photo = input.image ? await photos.upload(input.image) : old.photo;
    const row = {
      ...fields,
      _id: id || randomUUID(),
      owner,
      photo,
      updatedAt: new Date(),
      revision: randomUUID(),
    };
    try {
      if (old) {
        const result = await collection.replaceOne(
          { _id: id, owner, revision: old.revision },
          row,
        );
        ensure(result.matchedCount, "O local mudou. Recarregue a lista.", 409);
      } else await collection.insertOne(row);
    } catch (e) {
      if (e.status === 409 && input.image) await discard(photo);
      throw e;
    }
    await invalidate();
    if (old && old.photo !== photo) await discard(old.photo);
    return row;
  }
  async function remove(id, owner) {
    ensure(owner, "Entre para excluir.", 401);
    const old = await collection.findOneAndDelete({ _id: id, owner });
    ensure(old, "Local não encontrado na sua conta.", 404);
    await invalidate();
    await discard(old.photo);
  }
  return { list, save, remove };
}
