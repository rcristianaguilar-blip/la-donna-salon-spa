// Construye una copia portátil del mismo flujo React para abrir sin servidor.
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "tailwindcss";
import autoprefixer from "autoprefixer";
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  writeFile,
} from "node:fs/promises";

const css = await postcss([
  tailwind("./tailwind.config.cjs"),
  autoprefixer,
]).process(await readFile("src/styles/globals.css", "utf8"), {
  from: "src/styles/globals.css",
});
const pages = process.argv.includes("--pages");
const assets = {};
if (pages) await mkdir("docs/media", { recursive: true });
for (const name of await readdir("public/media")) {
  if (pages) {
    await copyFile("public/media/" + name, "docs/media/" + name);
    assets["/media/" + name] = "./media/" + name;
    continue;
  }
  const type = name.endsWith(".svg") ? "svg+xml" : "webp";
  assets["/media/" + name] =
    "data:image/" +
    type +
    ";base64," +
    (await readFile("public/media/" + name)).toString("base64");
}
const result = await build({
  stdin: {
    contents:
      'import { createRoot } from "react-dom/client";import Salon from "./src/components/Salon";createRoot(document.getElementById("root")).render(<Salon/>);',
    loader: "tsx",
    resolveDir: process.cwd(),
  },
  define: { "process.env.NODE_ENV": '"production"' },
  minify: true,
  jsx: "automatic",
  bundle: true,
  write: false,
  target: "es2020",
  legalComments: "inline",
});
if (pages) {
  const js =
    "window.__pictures=" +
    JSON.stringify(assets) +
    ";" +
    result.outputFiles[0].text;
  const config = await readFile("src/lib/public-config.ts", "utf8");
  const project = new URL(config.match(/projectUrl\s*=\s*"([^"]+)"/)[1]).origin;
  const policy =
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https:; connect-src " +
    project +
    "; base-uri 'none'; form-action 'none'; object-src 'none'";
  const head =
    '<!doctype html><html lang="es-PE"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="' +
    policy +
    '"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#060606"><title>La Donna Salón &amp; Spa | Reserva tu cita</title><link rel="icon" href="./media/logo.svg"><link rel="preload" as="image" href="./media/portada.webp">';
  const version = (await import("node:crypto"))
    .createHash("sha256")
    .update(css.css)
    .update(js)
    .digest("hex")
    .slice(0, 12);
  await writeFile(
    "docs/index.html",
    head +
      '<link rel="stylesheet" href="./salon.css?v=' +
      version +
      '"><script defer src="./salon.js?v=' +
      version +
      '"></script></head><body><div id="root"></div></body></html>',
  );
  await writeFile("docs/salon.js", js);
  await writeFile("docs/salon.css", css.css);
  await writeFile("docs/.nojekyll", "\n");
  console.log("GitHub Pages preparado en docs/");
} else {
  const page =
    '<!doctype html><html lang="es-PE"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#060606"><title>La Donna Salón &amp; Spa | Reserva tu cita</title><style>' +
    css.css +
    '</style></head><body><div id="root"></div><script>window.__pictures=' +
    JSON.stringify(assets) +
    ";" +
    result.outputFiles[0].text.replaceAll("</script", "<\\/script") +
    "</script></body></html>";
  await mkdir("out", { recursive: true });
  await writeFile("out/index.html", page);
  console.log("Vista portátil creada en out/index.html");
}
