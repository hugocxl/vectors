# Working on @hugocxl/vectors

2,000 isometric line illustrations, published as one npm package (`packages/vectors`: JS,
React, React Native) and as the `Vectors` Swift library (`Sources/Vectors`, declared in the
root `Package.swift`). Previously part of hugocxl/stack.

## Where things come from

```
scripts/scenes/ (+ redraws/) + catalog/use-cases.json  →  scripts/build.py  →  figures/*.svg, catalog/manifest.json
figures/ + catalog/manifest.json  →  scripts/generate.py  →  packages/vectors/dist, Sources/Vectors
```

- Draw a figure in a scene module, never by editing its SVG. A module in
  `scripts/scenes/redraws/` replaces a figure's composition; state badges come from
  `redraws/_kit.py`.
- The acceptance criteria (one subject, one state vocabulary, no people or words, 4:3,
  contrast in light and dark) are in [DESIGN.md](DESIGN.md). Use-case briefs are in
  [catalog/README.md](catalog/README.md).
- Everything under `packages/vectors/dist`, `Sources/Vectors/Resources` and
  `Sources/Vectors/Vector.swift` is generated and committed. Run `pnpm run generate`; never
  edit it by hand.

## Check before you commit

```sh
pnpm install
python3 -m pip install -r requirements.txt
python3 scripts/build.py --check --expect 2000
pnpm run validate        # SVG checks, generation drift, tests, types, packing
swift test               # macOS only
```

Judge a drawing in a browser at 160 and 360 px on light and dark backgrounds; the mechanical
checks cannot. Enable the commit hook once per clone: `git config core.hooksPath .githooks`.
Commit messages are `<Added|Changed|Removed|Improved|Fixed>: <One user-facing sentence.>`.

## The agent skill

`packages/vectors/skills/vectors/` is what agents in other projects read: `SKILL.md` and
`scripts/search.mjs`. It ships in the npm package. When you change an import path, a prop
or a name the skill mentions, update the skill in the same commit; `tests/skill.test.mjs`
checks every name and import in it.

## The website

`website/` is the site at https://hugocxl.github.io/vectors/: a home page of `.ds-tile` cards
with real vectors, and `docs.html`, built from [docs/USAGE.md](docs/USAGE.md). It follows
`@hugocxl/design` with no CSS of its own; vectors come from `figures/` and
`packages/vectors/dist/catalog.json`, and the home page's code blocks are pulled from USAGE.md
(`{{code <section> <n>}}`), so change the docs there. It is not part of the npm package.

```sh
cd website && npm ci && npm run build:site && npm run check:site   # writes website/_site
```

`.github/workflows/pages.yml` deploys it through `reusable-pages.yml` in hugocxl/workflows
when `website/`, `figures/`, USAGE.md or the catalog change on `main`.

## Releases

Every push to `main` that passes `.github/workflows/release.yml` publishes a new npm version
(`0.1.<33 + run>`, via npm trusted publishing from `release.yml`), a GitHub release tagged
`vectors-v<version>`, and a plain `1.0.<run>` tag for Swift Package Manager.
Older release notes are in [docs/HISTORY.md](docs/HISTORY.md).
