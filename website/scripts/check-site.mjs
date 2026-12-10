// Check the built site in _site/: links, anchors, assets and the design system's page contract.
// A small HTML tree parser is enough for the pages build-site.mjs writes. Icons, vectors and the
// design files are compared with their sources. Run from website/ after npm run build:site.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { catalog, design, designFiles, icon, vector } from "./site-artwork.mjs";

const site = "_site";
const pages = ["index.html", "docs.html"];
const year = String(new Date().getUTCFullYear());

// ─── A minimal HTML tree ────────────────────────────────────────────────
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
function parse(html) {
  const root = { tag: "#root", attrs: {}, children: [], parent: null };
  let node = root;
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>|<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/gi;
  const attributes = (text = "") =>
    Object.fromEntries([...text.matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((m) => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? ""]));
  for (const m of html.matchAll(re)) {
    if (m[1]) node.children.push({ tag: m[1].toLowerCase(), attrs: attributes(m[2]), children: [{ text: m[3] }], parent: node });
    else if (m[5] && m[4]) {
      const tag = m[5].toLowerCase();
      let open = node;
      while (open && open.tag !== tag) open = open.parent;
      assert.ok(open, `unexpected </${tag}>`);
      node = open.parent;
    } else if (m[5]) {
      const element = { tag: m[5].toLowerCase(), attrs: attributes(m[6]), children: [], parent: node };
      node.children.push(element);
      if (!m[7] && !VOID.has(element.tag)) node = element;
    } else if (m[8]) node.children.push({ text: m[8] });
  }
  assert.equal(node, root, "unclosed elements");
  return root;
}
const elements = (node) => (node.children ?? []).filter((child) => child.tag);
const all = (node) => elements(node).flatMap((child) => [child, ...all(child)]);
const has = (element, name) => (element.attrs?.class ?? "").split(/\s+/).includes(name);
const text = (node) => (node.text !== undefined ? node.text : (node.children ?? []).map(text).join(""));
const find = (node, test) => all(node).filter(test);

// _site/design holds @hugocxl/design's stylesheet and scripts verbatim, and nothing else.
assert.deepEqual(readdirSync(`${site}/design`).sort(), [...designFiles].sort(), "design: files");
for (const file of designFiles) {
  assert.ok(readFileSync(join(design, file)).equals(readFileSync(`${site}/design/${file}`)), `design/${file} differs from @hugocxl/design`);
}
assert.deepEqual(
  readdirSync(site, { recursive: true }).map(String).filter((path) => /\.(woff2?|ttf|otf|mp3|wav|ogg|css)$/.test(path) && path !== "design/design.css"),
  [],
  "no fonts, sounds or stylesheets of our own",
);

// Every inlined icon and vector is exactly the source artwork, and every vector exists in the catalog.
const names = new Set(catalog.map((entry) => entry.name));
const sources = new Map(pages.map((name) => [name, readFileSync(`${site}/${name}`, "utf8")]));
for (const [name, html] of sources) {
  const artworks = [...html.matchAll(/<svg class="ds-(icon|vector)" data-(?:icon|vector)="([\w-]+)"[\s\S]*?<\/svg>/g)];
  assert.equal(artworks.length, html.match(/<svg\b/g)?.length ?? 0, `${name}: svg that is not an inlined icon or vector`);
  for (const [markup, kind, artwork] of artworks) {
    if (kind === "vector") assert.ok(names.has(artwork), `${name}: vector ${artwork} is not in the catalog`);
    assert.equal(markup, kind === "icon" ? await icon(artwork) : vector(artwork), `${name}: ${kind} ${artwork} differs from its source`);
  }
}

const docs = new Map(pages.map((name) => [name, parse(sources.get(name))]));
const ids = (doc) => new Set(all(doc).map((el) => el.attrs.id).filter(Boolean));
const local = (href) => !/^(https?:|mailto:|data:)/.test(href);
let links = 0;

for (const [name, doc] of docs) {
  // Links and anchors resolve, and assets exist.
  for (const a of find(doc, (el) => el.tag === "a")) {
    const href = a.attrs.href;
    assert.ok(href, `${name}: link without href`);
    if (!local(href)) continue;
    links++;
    const [path, hash] = href.split("#");
    const target = !path ? name : path === "./" ? "index.html" : path;
    assert.ok(existsSync(`${site}/${target}`), `${name}: missing ${href}`);
    if (hash) assert.ok(docs.has(target) && ids(docs.get(target)).has(hash), `${name}: missing anchor ${href}`);
  }
  for (const el of find(doc, (el) => el.attrs.src || (el.tag === "link" && el.attrs.href && el.attrs.rel !== "canonical"))) {
    const path = (el.attrs.src || el.attrs.href).split(/[?#]/)[0];
    if (local(path)) assert.ok(existsSync(`${site}/${path}`), `${name}: missing asset ${path}`);
  }
  const allIds = all(doc).map((el) => el.attrs.id).filter(Boolean);
  assert.equal(new Set(allIds).size, allIds.length, `${name}: duplicate id`);
  assert.doesNotMatch(sources.get(name), /\{\{|\}\}/, `${name}: template value left over`);

  // A plain design-system page with the shared masthead and footer.
  const head = find(doc, (el) => el.tag === "head")[0];
  const body = find(doc, (el) => el.tag === "body")[0];
  assert.ok(find(head, (el) => el.tag === "link" && el.attrs.rel === "stylesheet" && el.attrs.href === "design/design.css").length, `${name}: design.css`);
  assert.ok(find(head, (el) => el.tag === "script" && el.attrs.src === "design/theme.js" && !el.attrs.type).length, `${name}: theme.js`);
  assert.ok(find(head, (el) => el.tag === "script" && el.attrs.src === "design/design.js" && el.attrs.type === "module").length, `${name}: design.js`);
  assert.equal(find(head, (el) => el.tag === "title").length, 1, `${name}: title`);
  assert.ok(!find(doc, (el) => el.tag === "style" || "style" in el.attrs).length, `${name}: no CSS of our own`);
  assert.ok(has(body, "ds") && body.attrs["data-layout"] === "plain", `${name}: body.ds, plain layout`);
  const [first, ...rest] = elements(body);
  assert.deepEqual([first.tag, ...rest.map((el) => el.tag)], ["header", "main", "footer"], `${name}: body is masthead, main, footer`);
  assert.ok(has(first, "ds-masthead") && has(rest.at(-1), "ds-footer"), `${name}: masthead and footer classes`);

  // Masthead: wordmark, a nav of three icon items, the theme button.
  const linkList = (root) => find(root, (el) => el.tag === "a").map((a) => `${text(a).trim()} ${a.attrs.href}`);
  assert.deepEqual(elements(first).map((el) => el.tag), ["a", "nav", "button"], `${name}: masthead order`);
  assert.ok(has(elements(first)[0], "ds-wordmark"), `${name}: wordmark`);
  assert.deepEqual(linkList(first), [
    "Vectors ./",
    "Docs docs.html",
    "GitHub https://github.com/hugocxl/vectors",
    "npm https://www.npmjs.com/package/@hugocxl/vectors",
  ]);
  const nav = elements(first)[1];
  for (const item of elements(nav)) {
    assert.ok(item.tag === "a" && item.children[0]?.tag === "svg" && has(item.children[0], "ds-icon"), `${name}: nav item ${text(item)} starts with an icon`);
  }
  const current = find(first, (el) => el.attrs["aria-current"] === "page").map((el) => el.attrs.href);
  assert.deepEqual(current, name === "index.html" ? [] : [name], `${name}: current nav item`);
  const theme = elements(first).at(-1);
  assert.ok(has(theme, "ds-theme") && "data-ds-theme" in theme.attrs && theme.attrs["aria-label"], `${name}: theme button`);
  assert.equal(elements(theme)[0]?.attrs["data-icon"], "contrast", `${name}: theme icon`);

  // The generic @hugocxl footer.
  const footerLists = elements(rest.at(-1));
  assert.deepEqual(footerLists.map((ul) => ul.tag), ["ul", "ul"], `${name}: footer lists`);
  assert.equal(text(footerLists[0]).trim(), `© ${year} Hugo Corta`, `${name}: footer copyright`);
  assert.deepEqual(linkList(rest.at(-1)), ["GitHub https://github.com/hugocxl", "npm https://www.npmjs.com/~hugocxl"], `${name}: footer links`);

  // Accent budget; artwork, buttons, tables and code follow the design system.
  assert.ok(find(doc, (el) => has(el, "ds-accent")).length <= 1, `${name}: at most one accent phrase`);
  for (const svg of find(body, (el) => el.tag === "svg")) {
    if (has(svg, "ds-icon")) {
      assert.equal(svg.attrs["aria-hidden"], "true", `${name}: icon aria-hidden`);
    } else {
      assert.ok(has(svg, "ds-vector") && svg.attrs["data-vector"], `${name}: svg is neither an icon nor a vector`);
      assert.ok(!("xmlns" in svg.attrs) && !("color" in svg.attrs), `${name}: vector root attributes`);
      assert.equal(svg.attrs.role, "img", `${name}: vector role`);
      assert.ok(elements(svg).some((el) => el.tag === "title" && text(el).trim()), `${name}: vector title`);
    }
  }
  const words = text(body).replace(`© ${year} Hugo Corta`, "");
  assert.doesNotMatch(words, /[←-⇿⌀-⏿■-◿☀-➿⬀-⯿!]|\p{Extended_Pictographic}/u, `${name}: symbol, emoji or exclamation mark`);
  for (const button of find(body, (el) => el.tag === "button")) {
    assert.ok(text(button).trim() || button.attrs["aria-label"], `${name}: button without a name`);
  }
  for (const table of find(body, (el) => el.tag === "table")) {
    assert.ok(has(table, "ds-table") && has(table.parent, "ds-table-scroll") && table.parent.attrs.tabindex === "0", `${name}: table wrapper`);
  }
  for (const pre of find(body, (el) => el.tag === "pre")) {
    assert.ok(has(pre.parent, "ds-code") && pre.attrs.tabindex === "0", `${name}: code block`);
  }
}

// Home: cards in a .ds-bento, opening with a hero tile.
const home = docs.get("index.html");
const bento = elements(find(home, (el) => el.tag === "main")[0]);
assert.ok(bento.length === 1 && has(bento[0], "ds-bento"), "home: main holds one .ds-bento");
const [hero] = elements(bento[0]);
assert.ok(has(hero, "ds-tile") && hero.attrs["data-kind"] === "hero", "home: hero tile first");
assert.match(text(find(hero, (el) => el.tag === "h1")[0]), new RegExp(catalog.length.toLocaleString("en-US")), "home: the count comes from the catalog");
for (const tile of elements(bento[0])) assert.ok(has(tile, "ds-tile") || has(tile, "ds-section") || has(tile, "ds-cta"), "home: only tiles, sections and the closing row");
assert.ok(find(home, (el) => has(el, "ds-vector")).length >= 8, "home: shows the illustrations");

// Docs: a prose column with one section per heading of docs/USAGE.md.
const article = find(docs.get("docs.html"), (el) => el.tag === "article");
assert.ok(article.length === 1 && has(article[0], "ds-column") && has(article[0], "ds-opening"), "docs: one ds-column ds-opening");
const headings = [...readFileSync("../docs/USAGE.md", "utf8").matchAll(/^## (.+)$/gm)].map((m) => m[1]);
assert.deepEqual(find(article[0], (el) => el.tag === "h2").map((h) => text(h)), headings, "docs: the headings of docs/USAGE.md");

console.log(`Site verified: ${pages.length} pages, ${links} local links, ${headings.length} docs sections.`);
