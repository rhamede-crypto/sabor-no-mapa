import assert from "node:assert/strict";
const base = process.argv[2] || "http://localhost:3000";
const health = await fetch(base + "/healthz").then((x) => x.json());
console.log(health);
assert.equal(health.mode, "cloud");
const url = base + "/api/places?lng=-38.5615&lat=-6.8904&radius=500";
for (let i = 0; i < 2; i++) {
  const r = await fetch(url);
  assert.equal(r.status, 200);
  const rows = await r.json();
  assert.ok(rows.some((x) => x._id === "exemplo-0"));
  assert.ok(rows.every((x) => !("owner" in x)));
  console.log("Locais:", rows.length, "Cache:", r.headers.get("x-cache"));
  if (i && health.redis) assert.equal(r.headers.get("x-cache"), "HIT");
}
const res = await fetch(base + "/api/places", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: "{}",
});
assert.equal(res.status, 401);
assert.equal(health.redis, true, "Redis ainda indisponível");
