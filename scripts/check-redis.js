// Teste isolado. Use apenas um Redis de desenvolvimento, pois o teste invalida o cache.
import { createClient } from "redis";
import assert from "node:assert/strict";
import { catalog } from "../src/catalog.js";
import { origin } from "../public/domain.js";
const cache = createClient({
  url: "redis://127.0.0.1:16379",
  socket: { reconnectStrategy: false },
});
await cache.connect();
try {
  let reads = 0,
    doc;
  const collection = {
    find() {
      return {
        limit() {
          return this;
        },
        async toArray() {
          reads++;
          return doc ? [doc] : [];
        },
      };
    },
    async insertOne(row) {
      doc = row;
    },
    async findOneAndDelete() {
      const old = doc;
      doc = null;
      return old;
    },
  };
  const service = catalog(collection, cache, {
    upload: async () => "foto",
    remove: async () => {},
  });
  const q = { ...origin, radius: 500 };
  assert.equal((await service.list(q)).cache, "MISS");
  assert.equal((await service.list(q)).cache, "HIT");
  assert.equal(reads, 1);
  const item = await service.save(
    {
      ...origin,
      category: "Pizza",
      name: "Pizzaria",
      address: "Praça",
      price: "$$",
      image: "foto",
    },
    "teste",
  );
  assert.equal((await service.list(q)).cache, "MISS");
  const answer = await service.list(q);
  assert.equal(answer.cache, "HIT");
  assert.equal(answer.rows[0]._id, item._id);
  assert.equal((await service.list({ ...q, radius: 600 })).cache, "MISS");
  await service.remove(item._id, "teste");
  const empty = await service.list(q);
  assert.equal(empty.cache, "MISS");
  assert.deepEqual(empty.rows, []);
  console.log("Redis OK • reutilização, raio, inclusão, leitura e exclusão.");
} finally {
  cache.destroy();
}
