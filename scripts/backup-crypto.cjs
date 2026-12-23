const fs = require("fs");
const crypto = require("crypto");

const [mode, inPath, outPath] = process.argv.slice(2);
const pass = process.env.BACKUP_PASS || "";
if (!pass) {
  console.error("Senha ausente");
  process.exit(1);
}

if (mode === "encrypt") {
  const plain = fs.readFileSync(inPath);
  const salt = crypto.randomBytes(16);
  const nonce = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(pass, salt, 600000, 32, "sha256");
  const cipher = crypto.createCipheriv("aes-256-gcm", key, nonce);
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  fs.writeFileSync(outPath, Buffer.concat([salt, nonce, tag, enc]));
} else if (mode === "decrypt") {
  const raw = fs.readFileSync(inPath);
  if (raw.length < 44) {
    console.error("Arquivo inválido");
    process.exit(1);
  }
  const salt = raw.subarray(0, 16);
  const nonce = raw.subarray(16, 28);
  const tag = raw.subarray(28, 44);
  const enc = raw.subarray(44);
  const key = crypto.pbkdf2Sync(pass, salt, 600000, 32, "sha256");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(enc), decipher.final()]);
  fs.writeFileSync(outPath, plain);
} else {
  console.error("Modo inválido");
  process.exit(1);
}
