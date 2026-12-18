import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { catalog } from "../src/catalog.js";
import { app } from "../src/http.js";
import { convert } from "../src/photos.js";
import { origin, Problem } from "../public/domain.js";
import sharp from "sharp";
function fixtures() {
  const records = new Map(),
    keys = new Map(),
    deleted = [];
  const match = (filter) =>
    [...records.values()].filter((row) =>
      Object.entries(filter).every(
        ([k, v]) => k === "location" || row[k] === v,
      ),
    );
  const db = {
    find(query) {
      return {
        sort() {
          return this;
        },
        limit() {
          return this;
        },
        async toArray() {
          return match(query);
        },
      };
    },
    async insertOne(row) {
      records.set(row._id, row);
    },
    async findOne(q) {
      return match(q)[0];
    },
    async replaceOne(q, row) {
      if (!match(q).length) return { matchedCount: 0 };
      records.set(row._id, row);
      return { matchedCount: 1 };
    },
    async findOneAndDelete(q) {
      const v = match(q)[0];
      if (v) records.delete(v._id);
      return v;
    },
  };
  const cache = {
    isReady: true,
    get: (key) => keys.get(key),
    set(key, value, opt) {
      if (opt) assert.equal(opt.EX, 60);
      keys.set(key, value);
      return "OK";
    },
  };
  const photos = {
    upload: async (d) => "foto/" + d,
    remove: async (d) => deleted.push(d),
  };
  const verify = async (token) => {
    if (!["Bearer a", "Bearer b"].includes(token))
      throw new Problem(401, "Sessão inválida.");
    return token.slice(-1);
  };
  return {
    server: app({
      config: { demo: false },
      catalog: catalog(db, cache, photos),
      verify,
      health: () => ({}),
    }),
    cache,
    deleted,
  };
}
const item = {
  ...origin,
  category: "Pizza",
  price: "$$",
  address: "Rua 123",
  name: "Lua",
  image: "pizza",
  owner: "b",
};
test("API HTTP com dependências simuladas • autorização, ciclo de vida das fotos e cache", async (t) => {
  const { server, cache, deleted } = fixtures();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port;
  const query = "?lng=-38.56&lat=-6.89&radius=2000";
  const call = (method = "GET", suffix = query, user, body) =>
    fetch(url + "/api/places" + suffix, {
      method,
      headers: {
        "content-type": "application/json",
        ...(user ? { Authorization: "Bearer " + user } : {}),
      },
      body: JSON.stringify(body),
    });
  assert.equal((await call("GET", "")).status, 400);
  assert.equal((await call("GET", "?mine=1")).status, 401);
  assert.equal((await call("POST", "", null, item)).status, 401);
  assert.equal((await call("POST", "", "fake", item)).status, 401);
  assert.equal((await call("POST", "", "a", { ...item, lat: 91 })).status, 400);
  assert.equal((await call("GET")).headers.get("x-cache"), "MISS");
  assert.equal((await call("GET")).headers.get("x-cache"), "HIT");
  const created = await call("POST", "", "a", item);
  assert.equal(created.status, 201);
  const record = await created.json(),
    path = "/" + record._id;
  assert.ok(record.mine);
  assert.equal(record.owner, undefined);
  const response = await call();
  assert.equal(response.headers.get("x-cache"), "MISS");
  assert.equal((await response.json())[0].mine, false);
  assert.equal((await (await call("GET", query, "a")).json())[0].mine, true);
  assert.equal((await call("PUT", path, "b", item)).status, 404);
  assert.equal((await call("DELETE", path, "b")).status, 404);
  assert.deepEqual(await (await call("GET", "?mine=1", "b")).json(), []);
  assert.equal(
    (await call("PUT", path, "a", { ...item, image: "outra" })).status,
    200,
  );
  assert.deepEqual(deleted, ["foto/pizza"]);
  cache.isReady = false;
  assert.equal((await call()).headers.get("x-cache"), "BYPASS");
  assert.equal((await call("DELETE", path, "a")).status, 200);
  assert.deepEqual(deleted, ["foto/pizza", "foto/outra"]);
  assert.deepEqual(await (await call()).json(), []);
  assert.equal((await fetch(url + "/.env")).status, 404);
});
test("fotos • rejeita arquivo falso e converte JPEG para WebP", async () => {
  await assert.rejects(() => convert("data:image/png;base64,ZmFrZQ=="));
  const b = await sharp({
    create: { width: 1300, height: 600, channels: 3, background: "#aaffee" },
  })
    .jpeg()
    .toBuffer();
  const img = await convert("data:image/jpeg;base64," + b.toString("base64"));
  const meta = await sharp(img).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.width, 1200);
});
