import test from "node:test";
import assert from "node:assert/strict";
import { nearQuery, validate, distance, origin } from "../public/domain.js";
import { seed } from "../public/seed.js";
const item = {
  name: "  Café  ",
  address: "Centro",
  price: "$",
  category: "Café",
  ...origin,
  owner: "injetado",
};
test("GeoJSON ordena longitude antes de latitude e descarta campos privilegiados", () => {
  const r = validate(item);
  assert.equal(r.name, "Café");
  assert.equal(r.owner, undefined);
  assert.deepEqual(r.location, {
    type: "Point",
    coordinates: [origin.lng, origin.lat],
  });
  assert.deepEqual(nearQuery(origin.lng, origin.lat, 500).location.$near, {
    $geometry: r.location,
    $maxDistance: 500,
  });
});
test("rejeita injeção de objetos, coordenadas e raios inválidos", () => {
  for (const extra of [
    { name: { $ne: "" } },
    { lat: 91 },
    { lng: 181 },
    { price: "gratuito" },
    { lat: null },
    { lat: NaN },
    { category: "?" },
  ])
    assert.throws(() => validate({ ...item, ...extra }));
  for (const radius of [0, 100000, NaN, 1.2])
    assert.throws(() => nearQuery(0, 0, radius));
});
test("distância geodésica em metros e amostras do catálogo", () => {
  assert.ok(Math.abs(distance([0, 0], [0, 1]) - 111195) < 1);
  assert.ok(
    seed.every(
      (x) => distance(x.location.coordinates, [origin.lng, origin.lat]) < 2000,
    ),
  );
});
