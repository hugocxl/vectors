// Build the GitHub Pages site from website/ into _site/.
// Pages follow @hugocxl/design, with Stroke icons from @hugocxl/icons and the vectors from
// ../figures. docs.html is docs/USAGE.md, and the home page's code comes from it too, so the
// site never says something the docs do not.
// Run from website/ after npm ci: npm run build:site
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { catalog, design, designFiles, icon, vector } from "./site-artwork.mjs";

const out = "_site";
const read = (path) => readFileSync(path, "utf8");
const escape = (text) =>
  // Braces too, so code such as style={{ … }} never reads as a template value.
  String(text).replace(/[&<>"{}]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "{": "&#123;", "}": "&#125;" })[c]);
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// ─── docs/USAGE.md: the small Markdown subset it uses ───────────────────
const code = (text) =>
  text
    .split(/(`[^`]+`)/)
    .map((part) => (/^`[^`]+`$/.test(part) ? `<code>${escape(part.slice(1, -1))}</code>` : escape(part).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")))
    .join("");
const inline = (text) =>
  text
    .split(/(\[[^\]]+\]\([^)\s]+\))/)
    .map((part) => {
      const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      return link ? `<a href="${escape(link[2])}">${code(link[1])}</a>` : code(part);
    })
    .join("");
const codeBlock = (text) =>
  `<div class="ds-code"><pre tabindex="0"><code>${escape(text)}</code></pre><button type="button">Copy</button></div>`;

function markdown(source) {
  const lines = source.replace(/\n+$/, "").split("\n");
  const sections = [{ heading: null, blocks: [], code: [] }];
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    const section = sections.at(-1);
    if (!line.trim()) i++;
    else if (line.startsWith("# ")) i++; // The page has its own title.
    else if (line.startsWith("## ")) sections.push({ heading: line.slice(3), blocks: [], code: [] }), i++;
    else if (line.startsWith("```")) {
      const body = [];
      for (i++; !lines[i].startsWith("```"); i++) body.push(lines[i]);
      i++;
      section.code.push(body.join("\n"));
      section.blocks.push(codeBlock(body.join("\n")));
    } else if (line.startsWith("|")) {
      const rows = [];
      for (; lines[i]?.startsWith("|"); i++) rows.push(lines[i].slice(1, -1).split("|").map((cell) => cell.trim()));
      const [head, , ...body] = rows;
      section.blocks.push(
        `<div class="ds-table-scroll" tabindex="0"><table class="ds-table"><thead><tr>${head.map((cell) => `<th>${inline(cell)}</th>`).join("")}</tr></thead><tbody>${body.map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`,
      );
    } else if (line.startsWith("- ")) {
      const items = [];
      for (; lines[i]?.startsWith("- ") || lines[i]?.startsWith("  "); i++) {
        if (lines[i].startsWith("- ")) items.push(lines[i].slice(2));
        else items.push(`${items.pop()} ${lines[i].trim()}`);
      }
      section.blocks.push(`<ul>${items.map((item) => `<li>${inline(item)}</li>`).join("")}</ul>`);
    } else {
      const paragraph = [];
      for (; lines[i]?.trim() && !/^(#|```|\||- )/.test(lines[i]); i++) paragraph.push(lines[i].trim());
      section.blocks.push(`<p>${inline(paragraph.join(" "))}</p>`);
    }
  }
  return { sections };
}

const usage = markdown(read("../docs/USAGE.md"));
const docs = usage.sections
  .map(({ heading, blocks }) =>
    heading
      ? `      <section class="ds-section" id="${slug(heading)}">\n        <h2>${escape(heading)}</h2>\n        ${blocks.join("\n        ")}\n      </section>`
      : `      <section class="ds-section">\n        ${blocks.join("\n        ")}\n      </section>`,
  )
  .join("\n");
// {{code <section> <n>}}: the n-th code block under a USAGE.md heading.
const usageCode = (section, n) => {
  const block = usage.sections.find((s) => s.heading && slug(s.heading) === section)?.code[n - 1];
  if (block === undefined) throw new Error(`docs/USAGE.md has no code block ${n} under ${section}`);
  return codeBlock(block);
};

// ─── Artwork the templates name ─────────────────────────────────────────
const pages = readdirSync(".").filter((name) => name.endsWith(".html"));
const templates = [...pages, ...readdirSync("partials").map((name) => `partials/${name}`)];
const named = (kind) =>
  new Set(templates.flatMap((path) => [...read(path).matchAll(new RegExp(`\\{\\{${kind} ([\\w-]+)\\}\\}`, "g"))].map((m) => m[1])));
const icons = new Map(await Promise.all([...named("icon")].map(async (name) => [name, await icon(name)])));
const entries = new Map(catalog.map((entry) => [entry.name, entry]));
// {{item <name>}}: a .ds-points entry with the vector, its title and its description.
const item = (name) => {
  const entry = entries.get(name);
  if (!entry) throw new Error(`No vector named ${name}`);
  return `<li>${vector(name)}<h3>${escape(entry.title)}</h3><p>${escape(entry.description)}</p></li>`;
};

// ─── Templates ──────────────────────────────────────────────────────────
const values = {
  count: catalog.length.toLocaleString("en-US"),
  categories: String(new Set(catalog.map((entry) => entry.categoryId)).size),
  year: String(new Date().getUTCFullYear()),
  docs,
};
const partial = (name) => read(`partials/${name}.html`).replace(/\n$/, "");
function render(template, page) {
  const html = template
    .replace(/\{\{head ([^}]*)\}\}/, (_, args) => {
      const attributes = Object.fromEntries([...args.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
      return partial("head").replace(/\{\{(\w+)\}\}/g, (__, key) => attributes[key] ?? "");
    })
    .replace("{{masthead}}", partial("masthead").replace(`<a href="${page}">`, `<a href="${page}" aria-current="page">`))
    .replace("{{footer}}", partial("footer"))
    .replace(/\{\{icon ([\w-]+)\}\}/g, (_, name) => icons.get(name))
    .replace(/\{\{vector ([\w-]+)\}\}/g, (_, name) => vector(name))
    .replace(/\{\{item ([\w-]+)\}\}/g, (_, name) => item(name))
    .replace(/\{\{code ([\w-]+) (\d+)\}\}/g, (_, section, n) => usageCode(section, Number(n)))
    .replace(/\{\{([\w-]+)\}\}/g, (match, key) => (key in values ? values[key] : match));
  const unknown = html.match(/\{\{[^}]*\}\}/);
  if (unknown) throw new Error(`Unknown template value ${unknown[0]} in ${page}`);
  return html;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/design`, { recursive: true });
for (const file of designFiles) cpSync(join(design, file), `${out}/design/${file}`);
for (const page of pages) writeFileSync(`${out}/${page}`, render(read(page), page));
writeFileSync(`${out}/.nojekyll`, "");
console.log(`Built the Vectors site: ${pages.length} pages, ${values.count} vectors in ${values.categories} categories.`);
