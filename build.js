import { build } from "esbuild";
import { mkdir, copyFile, readFile, writeFile, rm } from "node:fs/promises";
const icons =
  "map-pin utensils-crossed compass heart store plus user search sliders-horizontal navigation locate-fixed map list x pencil trash-2 camera arrow-up-right log-out chevron-down check coffee pizza fish salad ice-cream-bowl sandwich cooking-pot soup utensils arrow-left circle-help crosshair".split(
    " ",
  );
await rm("dist", { recursive: true, force: true });
await mkdir("dist");
const sprite = await Promise.all(
  icons.map(async (id) => {
    const svg = await readFile(
      "node_modules/lucide-static/icons/" + id + ".svg",
      "utf8",
    );
    return (
      '<symbol viewBox="0 0 24 24" id="i-' +
      id +
      '">' +
      svg.split(/<svg[^>]*>/)[1].split("</svg>")[0] +
      "</symbol>"
    );
  }),
);
await writeFile(
  "dist/index.html",
  (await readFile("public/index.html", "utf8")).replace(
    "<!--icons-->",
    sprite.join(""),
  ),
);
await copyFile(
  "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
  "dist/manrope.woff2",
);
await copyFile(
  "node_modules/@fontsource/fraunces/files/fraunces-latin-700-normal.woff2",
  "dist/fraunces.woff2",
);
await build({
  entryPoints: ["public/app.js"],
  bundle: true,
  outdir: "dist",
  format: "esm",
  target: "es2022",
  loader: { ".png": "dataurl" },
  minify: true,
  external: ["./manrope.woff2", "./fraunces.woff2"],
});
