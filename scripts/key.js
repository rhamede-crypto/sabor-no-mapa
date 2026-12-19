import { generateKeyPairSync } from "node:crypto";
import { writeFile } from "node:fs/promises";
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const pem = publicKey.export({ format: "pem", type: "spki" });
const value = Buffer.from(
  privateKey.export({ format: "pem", type: "pkcs8" }),
).toString("base64");
await writeFile(".env.storage", "STORAGE_SIGNING_KEY=" + value + "\n", {
  mode: 0o600,
  flag: "wx",
});
await writeFile(
  "supabase/functions/fotos/public-key.ts",
  "export const publicKey = " + JSON.stringify(pem) + ";\n",
);
console.log(
  "Par gerado. A chave privada está em .env.storage. Nunca a publique.",
);
