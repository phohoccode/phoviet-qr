# Third-Party Notices

This document records third-party software packages, vendored files, fonts, and visual assets used by **Phở Việt QR Ordering**, based on the installed `package.json` metadata in this repository.

> **Disclaimer:** This inventory is provided for informational attribution and is not legal advice. Complete license compliance review—including transitive dependencies, fonts, and third-party brand logos—remains the responsibility of the repository owner before public redistribution.

## Direct Runtime Dependencies

Versions and SPDX identifiers are read directly from `node_modules/<package>/package.json`.

| Package | Version | License (SPDX) | Source |
| --- | --- | --- | --- |
| `@next/env` | `16.4.6` | `MIT` | https://github.com/vercel/next.js |
| `@payos/node` | `2.0.5` | `ISC` | https://github.com/payOSHQ/payos-lib-node |
| `@supabase/ssr` | `0.12.7` | `MIT` | https://github.com/supabase/ssr |
| `@supabase/supabase-js` | `2.118.0` | `MIT` | https://github.com/supabase/supabase-js |
| `@types/qrcode` | `1.5.6` | `MIT` | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `@vinext/cloudflare` | `1.5.1` | `MIT` | https://vinext.dev/ |
| `browser-image-compression` | `2.0.2` | `MIT` | https://github.com/Donaldcwl/browser-image-compression |
| `lucide-react` | `1.61.0` | `ISC` | https://lucide.dev |
| `next` | `16.4.6` | `MIT` | https://nextjs.org |
| `qrcode` | `1.5.4` | `MIT` | https://github.com/soldair/node-qrcode |
| `react` | `19.3.1` | `MIT` | https://react.dev/ |
| `react-dom` | `19.3.1` | `MIT` | https://react.dev/ |
| `react-server-dom-webpack` | `19.3.1` | `MIT` | https://react.dev/ |
| `server-only` | `0.0.1` | `MIT` | https://reactjs.org/ |
| `sharp` | `0.35.5` | `Apache-2.0` | https://sharp.pixelplumbing.com |
| `vinext` | `1.4.9` | `MIT` | https://vinext.dev/ |
| `web-push` | `3.6.7` | `MPL-2.0` | https://github.com/web-push-libs/web-push |
| `zod` | `4.6.7` | `MIT` | https://zod.dev |

> Note: `web-push` is licensed under **MPL-2.0** (weak copyleft). Unmodified npm usage generally satisfies MPL-2.0 when notices are preserved; review obligations if modifying or redistributing its source.

## Direct Development Dependencies

| Package | Version | License (SPDX) | Source |
| --- | --- | --- | --- |
| `@cloudflare/vite-plugin` | `2.2.3` | `MIT` | https://github.com/cloudflare/workers-sdk |
| `@tailwindcss/postcss` | `4.3.3` | `MIT` | https://tailwindcss.com |
| `@types/node` | `22.20.5` | `MIT` | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `@types/react` | `19.3.0` | `MIT` | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `@types/react-dom` | `19.3.0` | `MIT` | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `@types/web-push` | `3.6.4` | `MIT` | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `@vitejs/plugin-react` | `6.4.0` | `MIT` | https://github.com/vitejs/vite-plugin-react |
| `@vitejs/plugin-rsc` | `0.5.41` | `MIT` | https://github.com/vitejs/vite-plugin-react |
| `cf` | `1.4.0` | `MIT OR Apache-2.0` | https://github.com/cloudflare/cf |
| `eslint` | `9.39.5` | `MIT` | https://eslint.org |
| `eslint-config-next` | `16.4.6` | `MIT` | https://nextjs.org/docs/app/api-reference/config/eslint |
| `playwright` | `1.64.1` | `Apache-2.0` | https://playwright.dev |
| `supabase` | `2.121.0` | `MIT` | https://github.com/supabase/cli |
| `tailwindcss` | `4.3.3` | `MIT` | https://tailwindcss.com |
| `typescript` | `5.9.3` | `Apache-2.0` | https://www.typescriptlang.org/ |
| `vite` | `8.4.6` | `MIT` | https://vite.dev |
| `vitest` | `5.0.5` | `MIT` | https://vitest.dev |

## Vendored Files, Fonts & Assets

| Path | Component | Attribution / Review Note |
| --- | --- | --- |
| `public/vendor/browser-image-compression.js` | Browser Image Compression `v2.0.2` by Donald (`donaldcwl`) | MIT License — https://github.com/Donaldcwl/browser-image-compression |
| `src/app/layout.tsx` (`next/font/google`) | `Be Vietnam Pro` webfont | Loaded via Google Fonts; verify SIL Open Font License (OFL-1.1) terms if self-hosting or redistributing font files |
| `public/banks/*.png` | Vietnamese bank logos used for VietQR payment display | Third-party bank trademarks; usage rights and attribution should be verified by the repository owner before redistribution |
| `public/sounds/*` | Kitchen notification audio files (`*.mp3`, `*.wav`) | Origin/license metadata is not tracked in this repository; verify ownership or licensing before public redistribution |
| `public/brand/*`, `public/icons/*`, `public/social/*`, `public/images/*` | Phở Việt branding and UI assets | Project visual assets; governed by repository owner rights |
