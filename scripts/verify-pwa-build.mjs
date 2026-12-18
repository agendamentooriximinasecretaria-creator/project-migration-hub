import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const publicDirectory = join(process.cwd(), ".output", "public");
const workerPath = join(publicDirectory, "sw.js");
const assetsDirectory = join(publicDirectory, "assets");

if (!existsSync(workerPath)) {
  throw new Error("PWA inválido: .output/public/sw.js não foi gerado.");
}

if (!existsSync(assetsDirectory)) {
  throw new Error("PWA inválido: o diretório público de assets não existe.");
}

function walk(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const assets = walk(assetsDirectory).filter((path) => /\.(?:js|css)$/i.test(path));
if (assets.length === 0) {
  throw new Error("PWA inválido: nenhum bundle JS/CSS foi encontrado em .output/public/assets.");
}

const worker = readFileSync(workerPath, "utf8");
const precachedAsset = assets.find((path) => {
  const publicPath = relative(publicDirectory, path).split(sep).join("/");
  return worker.includes(publicPath) || worker.includes(`/${publicPath}`);
});

if (!precachedAsset) {
  throw new Error(
    "PWA inválido: o Service Worker não referencia nenhum bundle JS/CSS do build. O precache pode estar vazio.",
  );
}

console.log(
  `PWA verificado: sw.js inclui ${relative(publicDirectory, precachedAsset).split(sep).join("/")} no precache.`,
);
