import { MongoClient } from "mongodb";
import { createClient } from "redis";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { app } from "./http.js";
import { storage } from "./photos.js";
import { catalog } from "./catalog.js";
import { Problem } from "../public/domain.js";
import { seed } from "../public/seed.js";
const env = process.env;
const port = Number(env.PORT || 3000);
const demo = process.argv.includes("--demo");
const config = { demo };
let mongo, cache, places, photos;
const keys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);
async function verify(header) {
  try {
    const { payload } = await jwtVerify(header.replace(/^Bearer /, ""), keys, {
      issuer: "https://securetoken.google.com/" + env.FIREBASE_PROJECT_ID,
      audience: env.FIREBASE_PROJECT_ID,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "iat", "auth_time", "sub"],
      maxTokenAge: "1h",
    });
    if (!payload.sub || !payload.email_verified) throw Error();
    return payload.sub;
  } catch {
    throw new Problem(401, "Entre de novo com um e-mail confirmado.");
  }
}
if (!demo) {
  const required = [
    "MONGODB_URI",
    "SUPABASE_URL",
    "STORAGE_SIGNING_KEY",
    "FIREBASE_PROJECT_ID",
    "FIREBASE_API_KEY",
  ];
  const missing = required.filter((k) => !env[k]);
  if (missing.length) throw Error("Defina as variáveis " + missing.join(", "));
  config.firebase = {
    projectId: env.FIREBASE_PROJECT_ID,
    apiKey: env.FIREBASE_API_KEY,
    authDomain: env.FIREBASE_PROJECT_ID + ".firebaseapp.com",
  };
  mongo = new MongoClient(env.MONGODB_URI);
  if (env.REDIS_URL) {
    cache = createClient({ url: env.REDIS_URL, disableOfflineQueue: true });
    cache.on("error", () => console.warn("Reconectando ao Redis"));
    cache.connect().catch(() => console.warn("Cache indisponível"));
  } else console.warn("Redis não configurado. Buscas diretas no Atlas.");
  photos = await storage(env.SUPABASE_URL, env.STORAGE_SIGNING_KEY);
  await photos.setup();
  await mongo.connect();
  const db = mongo.db(env.MONGODB_DB || "sabor_no_mapa");
  const collection = db.collection("restaurants");
  await collection.createIndex({ location: "2dsphere" });
  await collection.createIndex({ owner: 1, updatedAt: -1 });
  await collection.bulkWrite(
    seed.map((doc) => ({
      updateOne: {
        filter: { _id: doc._id },
        update: { $setOnInsert: doc },
        upsert: true,
      },
    })),
  );
  places = catalog(collection, cache, photos);
}
async function health() {
  if (demo) return { mode: "demo" };
  await mongo.db(env.MONGODB_DB || "sabor_no_mapa").command({ ping: 1 });
  return {
    mode: "cloud",
    mongo: true,
    redis: cache?.isReady ?? false,
    storage: true,
  };
}
const server = app({ config, catalog: places, verify, health });
server.listen(port, () =>
  console.log("Sabor no Mapa • http://localhost:" + port),
);
process.on("SIGTERM", () =>
  server.close(async () => {
    if (cache?.isOpen) cache.destroy();
    await mongo?.close();
  }),
);
