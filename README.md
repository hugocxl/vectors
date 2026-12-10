# @hugocxl/vectors

**2,000 isometric line illustrations** for heroes, feature sections, empty states, docs and
everything in between, for the web, React, React Native and Swift. Every vector takes the
color of the text around it, in light and dark. Previously part of hugocxl/stack.

[Website](https://hugocxl.github.io/vectors/) · [Read the docs](docs/USAGE.md) · [See the figures](figures/) · [npm](https://www.npmjs.com/package/@hugocxl/vectors)

## Install

```sh
npm install @hugocxl/vectors
```

```js
import { ModularDesignVector } from '@hugocxl/vectors/react';   // or /js, /react-native
```

Swift Package Manager (Swift 6+, macOS 12+, iOS 15+, tvOS 15+, watchOS 8+):

```swift
.package(url: "https://github.com/hugocxl/vectors.git", from: "1.0.0")
// target dependency: .product(name: "Vectors", package: "vectors")
```

The npm package also ships an agent skill in `skills/vectors/` with a search by use case.

## Develop

```sh
pnpm install
python3 -m pip install -r requirements.txt
pnpm test          # JS tests
pnpm run validate  # SVG checks, generation drift, tests, types, packing
swift test         # Swift library (macOS)
```

## License

[MIT](LICENSE).
