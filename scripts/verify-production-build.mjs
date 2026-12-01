import { readdir, readFile } from "node:fs/promises";

const dir = new URL("../.output/public/assets/", import.meta.url);
const files = (await readdir(dir)).filter((name) => /^index-[\w-]+\.js$/.test(name));
if (files.length !== 1) throw new Error("Build de produção ausente ou ambíguo.");
const source = await readFile(new URL(files[0], dir), "utf8");
if (!source.includes("https://rgbircqnsnoilpshavva.supabase.co") ||
    !/sb_publishable_[A-Za-z0-9_-]{20,}/.test(source)) {
  throw new Error("Build sem URL e chave publicável do Supabase correto. Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY antes de publicar.");
}
console.log("Build público do Supabase verificado.");
