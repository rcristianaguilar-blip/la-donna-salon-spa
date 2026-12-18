// Construye una copia portátil del mismo flujo React para abrir sin servidor.
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "tailwindcss";
import autoprefixer from "autoprefixer";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";

const css = await postcss([tailwind("./tailwind.config.cjs"), autoprefixer]).process(
  await readFile("src/styles/globals.css","utf8"), {from:"src/styles/globals.css"}
);
const assets = {};
for (const name of await readdir("public/media")) {
  const type = name.endsWith(".svg") ? "svg+xml" : "webp";
  assets["/media/"+name] = "data:image/"+type+";base64," + (await readFile("public/media/"+name)).toString("base64");
}
const result = await build({
  stdin: {
    contents: 'import { createRoot } from "react-dom/client";import Salon from "./src/components/Salon";createRoot(document.getElementById("root")).render(<Salon/>);',
    loader:"tsx",resolveDir:process.cwd()
  },
  define:{"process.env.NODE_ENV": '"production"'}, minify:true, jsx:"automatic", bundle:true, write:false, target:"es2020",legalComments:"inline"
});
const page = '<!doctype html><html lang="es-PE"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#060606"><title>La Donna Salón &amp; Spa | Reserva tu cita</title><style>'+css.css+'</style></head><body><div id="root"></div><script>window.__pictures='+JSON.stringify(assets)+';'+result.outputFiles[0].text.replaceAll("</script","<\\/script")+'</script></body></html>';
await mkdir("out",{recursive:true});
await writeFile("out/index.html",page);
console.log("Vista portátil creada en out/index.html");
