import { readdir, readFile } from "node:fs/promises";

const dir = new URL("../.output/public/assets/", import.meta.url);
const allFiles = await readdir(dir);
const files = allFiles.filter((name) => /^index-[\w-]+\.js$/.test(name));
if (files.length !== 1) throw new Error("Build de produção ausente ou ambíguo.");
const source = await readFile(new URL(files[0], dir), "utf8");
if (!source.includes("https://rgbircqnsnoilpshavva.supabase.co") ||
    !/sb_publishable_[A-Za-z0-9_-]{20,}/.test(source)) {
  throw new Error("Build sem URL e chave publicável do Supabase correto. Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY antes de publicar.");
}
const jsFiles = allFiles.filter((name) => name.endsWith(".js"));
let standaloneVerified = false;
for (const name of jsFiles) {
  const chunk = await readFile(new URL(name, dir), "utf8");
  if (/VITE_STANDALONE\s*:\s*["'`]true["'`]/.test(chunk)) {
    standaloneVerified = true;
    break;
  }
}
if (!standaloneVerified) {
  throw new Error("Build sem modo standalone. Configure VITE_STANDALONE=true antes de gerar o build de produção.");
}
console.log("Build público do Supabase e modo standalone verificados.");
