// Stroke icons from @hugocxl/icons and vectors from this repository's figures/, as the inline
// markup @hugocxl/design asks for, so they draw in ink through currentColor. The vectors come
// from the checkout rather than npm so the site always shows the artwork of the commit it deploys.
// Shared by build-site.mjs and check-site.mjs.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const svg = async (specifier) => Object.values(await import(specifier))[0];

export const icon = async (name) =>
  (await svg(`@hugocxl/icons/js/stroke/${name}`))
    .trim()
    .replace(/<svg[^>]*>/, `<svg class="ds-icon" data-icon="${name}" viewBox="0 0 16 16" fill="none" aria-hidden="true">`)
    .replace(/>\s+</g, "><");

export const vector = (name) =>
  readFileSync(`../figures/${name}.svg`, "utf8")
    .trim()
    .replace(/<svg ([^>]*)>/, (_, attributes) =>
      `<svg class="ds-vector" data-vector="${name}" ${attributes.replace(/\s*xmlns="[^"]*"/, "").replace(/\s*color="[^"]*"/, "").trim()}>`,
    )
    .replace(/>\s+</g, "><");

// Every illustration's name, title, description and category, as the npm package ships it.
export const catalog = JSON.parse(readFileSync("../packages/vectors/dist/catalog.json", "utf8"));

// The files the site serves from @hugocxl/design, copied into _site/design/.
export const design = join(dirname(createRequire(import.meta.url).resolve("@hugocxl/design/package.json")), "dist");
export const designFiles = ["design.css", "theme.js", "design.js"];
