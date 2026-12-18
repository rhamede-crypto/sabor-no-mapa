export const origin = { lat: -6.8904, lng: -38.5615 };
export const categories = [
  "Regional",
  "Hambúrguer",
  "Pizza",
  "Café",
  "Japonesa",
  "Saudável",
  "Doces",
  "Massas",
  "Outros",
];
export const prices = ["$", "$$", "$$$"];
export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function ensure(condition, message, status = 400) {
  if (!condition) throw new Problem(status, message);
}
export function coordinates(lng, lat) {
  ensure(
    Number.isFinite(lng) &&
      Math.abs(lng) <= 180 &&
      Number.isFinite(lat) &&
      Math.abs(lat) <= 90,
    "Marque uma localização válida.",
  );
  return [lng, lat];
}
export function validate(input) {
  const clean = (k, max, min = 2) => {
    const s = typeof input?.[k] === "string" ? input[k].trim() : "";
    ensure(
      s.length >= min && s.length <= max,
      "Confira o nome, o endereço e a descrição.",
    );
    return s;
  };
  const { category, price, lng, lat } = input || {};
  ensure(
    categories.includes(category) && prices.includes(price),
    "Selecione a cozinha e a faixa de preço.",
  );
  return {
    name: clean("name", 70),
    address: clean("address", 130),
    description: clean("description", 450, 0),
    category,
    price,
    location: { type: "Point", coordinates: coordinates(lng, lat) },
  };
}
export function distance(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a[1] - b[1]) * rad) / 2) ** 2 +
    Math.cos(a[1] * rad) *
      Math.cos(b[1] * rad) *
      Math.sin(((a[0] - b[0]) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function nearQuery(lng, lat, radius) {
  ensure(
    Number.isInteger(radius) && radius >= 100 && radius <= 50000,
    "Raio inválido.",
  );
  return {
    location: {
      $near: {
        $geometry: { type: "Point", coordinates: coordinates(lng, lat) },
        $maxDistance: radius,
      },
    },
  };
}
