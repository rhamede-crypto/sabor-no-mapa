import { initializeApp } from "firebase/app";
import {
  getAuth,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { distance, validate, ensure } from "./domain.js";
import { seed } from "./seed.js";
export const config = await fetch("./api/config").then((r) => r.json());
const auth = config.demo ? null : getAuth(initializeApp(config.firebase));
await auth?.authStateReady();
export const session = () =>
  config.demo
    ? "Demonstração"
    : auth.currentUser?.emailVerified
      ? auth.currentUser.email
      : null;
export async function account(action, email, password) {
  if (action === "logout") return signOut(auth);
  if (action === "reset") return sendPasswordResetEmail(auth, email);
  const fn =
    action === "signup"
      ? createUserWithEmailAndPassword
      : signInWithEmailAndPassword;
  const { user } = await fn(auth, email, password);
  if (!user.emailVerified) {
    try {
      await sendEmailVerification(user);
    } finally {
      await signOut(auth);
    }
    return "verify";
  }
}
async function request(path, method = "GET", data) {
  const headers = { "Content-Type": "application/json" };
  if (!config.demo && session())
    headers.Authorization = "Bearer " + (await auth.currentUser.getIdToken());
  const r = await fetch("./api/places" + path, {
    method,
    headers,
    body: JSON.stringify(data),
  });
  const value = await r.json();
  if (!r.ok) throw Error(value.error || "Erro de conexão.");
  return value;
}
const local = () => JSON.parse(localStorage.getItem("sabor-v1") || "[]");
const write = (rows) => localStorage.setItem("sabor-v1", JSON.stringify(rows));
export async function list(center, radius, mine) {
  const point = [center.lng, center.lat];
  const rows = config.demo
    ? mine
      ? local()
      : [...local(), ...seed]
    : await request(
        mine ? "?mine=1" : "?" + new URLSearchParams({ ...center, radius }),
      );
  return rows
    .map((r) => ({ ...r, meters: distance(point, r.location.coordinates) }))
    .filter((r) => mine || r.meters <= radius);
}
export async function save(form, id) {
  const clean = validate(form);
  if (!config.demo)
    return request(id ? "/" + id : "", id ? "PUT" : "POST", form);
  const old = local().find((x) => x._id === id);
  ensure(old || form.image, "Selecione uma foto.");
  const item = {
    ...clean,
    photo: form.image || old.photo,
    _id: id || crypto.randomUUID(),
    mine: true,
  };
  write([item, ...local().filter((x) => x._id !== id)]);
  return item;
}
export async function remove(id) {
  if (!config.demo) return request("/" + id, "DELETE");
  write(local().filter((x) => x._id !== id));
}
