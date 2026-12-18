import { loadEnv } from "vite";
import {
  readFileSync,
  writeFileSync,
  readdirSync,
  mkdirSync,
  existsSync,
} from "node:fs";
import { createHash } from "node:crypto";
import recipes from "./src/data/recipes.json" with { type: "json" };

const origin = "https://recepti-rho.vercel.app";
const html = readFileSync("dist/index.html", "utf8");
function page(route, title, description, photo) {
  const tags = {
    title,
    description,
    url: origin + route,
    image: origin + photo,
    type: "website",
    locale: "sl_SI",
  };
  const meta = Object.entries(tags)
    .map(
      ([k, v]) =>
        '<meta property="og:' +
        k +
        '" content="' +
        v.replaceAll("&", "&amp;").replaceAll('"', "&quot;") +
        '">',
    )
    .join("\n");
  writeFileSync(
    "dist/" + (route.slice(1) || "index") + ".html",
    html.replace(
      "<title>Nana's Recipes</title>",
      "<title>" +
        title.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
        '</title>\n<link rel="canonical" href="' +
        origin +
        route +
        '">\n' +
        meta,
    ),
  );
}
mkdirSync("dist/recepti", { recursive: true });
const urls = ["/"];
for (const r of recipes) {
  const route = "/recepti/" + r.slug;
  if (!/^[a-z0-9-]+$/.test(r.slug) || urls.includes(route)) throw Error(r.slug);
  urls.push(route);
  const photo = "/photos/" + r.slug + ".webp";
  page(
    route,
    r.title + " · Nana's Recipes",
    r.category,
    existsSync("dist" + photo) ? photo : "/icon-512.png",
  );
}
page("/", "Nana's Recipes", "Moji najljubši recepti", "/icon-512.png");
const hash = createHash("sha256");
for (const file of readdirSync("dist", {
  recursive: true,
  withFileTypes: true,
})) {
  if (!file.isFile()) continue;
  const path = file.parentPath.replaceAll("\\", "/") + "/" + file.name;
  hash.update(readFileSync(path));
  if (!path.endsWith(".html"))
    urls.push(path.slice(path.lastIndexOf("dist/") + 4));
}
const base = loadEnv("production", process.cwd()).VITE_SUPABASE_URL;
const worker =
  "const photoBase=" +
  JSON.stringify(base ? base + "/storage/v1/object/public/nana-photos/" : "") +
  ";\n" +
  readFileSync("src/sw.js", "utf8");
const version = hash.update(worker).digest("hex").slice(0, 16);
writeFileSync(
  "dist/sw.js",
  'const cacheName="nanas-recipes-' +
    version +
    '", urls=' +
    JSON.stringify(urls) +
    ";\n" +
    worker,
);
