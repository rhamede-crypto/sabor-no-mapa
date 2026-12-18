import { randomUUID } from "node:crypto";
import { ensure, validate, nearQuery } from "../public/domain.js";

// A versão separa resultados de antes e depois de uma escrita. Entradas antigas expiram.
export function catalog(collection, cache, photos) {
  const versionKey = "sabor:v1:catalog";
  async function safe(fn) {
    if (cache?.isReady)
      try {
        return await fn();
      } catch {
        console.warn("Cache indisponível");
      }
  }
  async function invalidate() {
    await safe(() => cache.set(versionKey, randomUUID()));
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
    const v = await safe(() => cache.get(versionKey));
    const key = ["sabor:v1:near", v || "initial", lng, lat, radius].join(":");
    const hit = await safe(() => cache.get(key));
    if (hit) return { rows: JSON.parse(hit), cache: "HIT" };
    const rows = await collection.find(query).limit(100).toArray();
    const stored = await safe(() =>
      cache.set(key, JSON.stringify(rows), { EX: 60 }),
    );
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
