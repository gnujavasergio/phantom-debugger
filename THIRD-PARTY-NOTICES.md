# Third-party notices

Direct dependencies, as installed from the committed lockfiles (exact versions). Licenses read from each package's own `package.json`. Transitive dependencies are listed in the `package-lock.json` files and were not individually audited.

| Package | Version | License | Used for |
|---|---|---|---|
| vue | 3.5.46 | MIT | UI (runtime, shipped in the build) |
| vite | 8.4.0 | MIT | build and preview |
| @vitejs/plugin-vue | 6.0.11 | MIT | build |
| vue-tsc | 3.3.14 | MIT | type checking |
| typescript | 5.9.3 (web), 7.0.2 (packages) | Apache-2.0 | type checking, build of packages |
| vitest | 5.1.2 | MIT | unit tests |
| @types/node | 26.6.11 | MIT | types |
| @playwright/test | 1.65.1 | Apache-2.0 | end-to-end tests (Chromium) |

The application ships no fonts, images, music or third-party media. The demo video is a screen recording of the application itself with text captions.
