# Dependency maintenance

Verify the committed dependency graph before release:

```sh
bun install --frozen-lockfile --ignore-scripts
bun run verify:offline
bun audit --json
```

Direct dependencies are exact pins. Do not hand-edit `bun.lock`, force an incompatible major, or add an audit ignore. The current manifest has no overrides.

## Dependabot requires the Bun ecosystem

Inspect updater failures with:

```sh
gh run list --workflow 'Dependabot Updates' --limit 10
gh run view <run-id> --log
```

The root update entry in `.github/dependabot.yml` uses `package-ecosystem: "bun"` to update `package.json` and `bun.lock`. The npm ecosystem rejects this repository's Bun-only lockfile, as recorded in [the failed Astro update](https://github.com/bhekanik/bhekani.com/actions/runs/41247563443). Both Bun and GitHub Actions updates have a seven-day cooldown for version updates.

## Deliberate fresh resolution

`bun install` does not refresh versions already recorded in an existing lockfile. Use a fresh resolution only to investigate a verified compatible security patch, and do it in an isolated worktree so no unrelated work is removed:

```sh
git worktree add ../bhekani-resolution <commit>
cd ../bhekani-resolution
backup="$TMPDIR/bhekani-bun.lock"
mv bun.lock "$backup"
bun install --ignore-scripts --minimum-release-age=0
git diff -- package.json bun.lock
bun install --frozen-lockfile --ignore-scripts
bun run verify:offline
```

`--minimum-release-age=0` is a narrow exception used after confirming the affected registry patch and every parent range; keep Bun's normal minimum-release-age policy for ordinary maintenance. Review the lockfile diff before retaining it, then remove the isolated worktree. Keep the backup outside the repository and never commit it.

A fresh Bun resolution may select different fixed patches for different accepted major ranges. For example, it can resolve nanoid 5 and 3, or picomatch 4 and 2, at the same time. Prefer that behavior to a global override. Use an override only when every installed parent accepts it, and remove it when an ordinary fresh resolution selects the fixed version.

## Runtime contract

The build, CI workflows and Vercel functions use Node 26.x. Run `bun run verify:node-runtime` before the build. Check the generated function runtime in `.vercel/output/functions/_render.func/.vc-config.json`. The previous adapter could silently select Node 24 when built with Node 26.

The build workflow pins Bun 1.3.14. Check that this version can read a regenerated lockfile with `bun install --frozen-lockfile`. A newer Bun can write a lockfile that passes locally but fails on the build host.

If Vercel rejects Node 26 before the build starts, check `vercel --version` in the release shell. On Hume, CLI 56.4.0 rejected the engine setting. CLI 69.6.0 built and deployed the same source on Node 26.15.1. Expect `nodejs26.x` in the function configuration.

Use the [Node release index](https://nodejs.org/dist/index.json) to check LTS patches and [Vercel’s supported runtimes](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) before changing the major version.

## Historical pin changes through `b97cdc6`

This table covers the changes from `4b17255` to `b97cdc6`. For current versions, read [the manifest](../../package.json) and [the lockfile](../../bun.lock). Entries that only lost a caret were already at the pinned version.

| Package | Before | After |
| --- | --- | --- |
| `@astrojs/check` | `0.9.10` | `0.9.12` |
| `@astrojs/sitemap` | `3.7.3` | `3.7.4` |
| `@astrojs/vercel` | `11.0.7` | `11.0.16` |
| `@fontsource-variable/jetbrains-mono` | `^5.2.8` | `5.3.0` |
| `@fontsource-variable/source-serif-4` | `5.3.0` | `5.3.1` |
| `@sentry/astro` | `^10.43.0` | `10.76.2` |
| `@tailwindcss/vite` | `^4.1.18` | `4.3.3` |
| `@upstash/vector` | `^1.2.2` | `1.2.3` |
| `astro` | `7.3.1` | `7.3.3` |
| `astro-embed` | `^0.13.0` | `0.14.0` |
| `astro-expressive-code` | `^0.44.1` | `0.44.3` |
| `astro-og-canvas` | `^0.13.0` | `0.13.2` |
| `astro-robots-txt` | `^1.0.0` | `1.0.0` |
| `canvaskit-wasm` | `^0.42.0` | `0.42.0` |
| `case` | `^1.6.3` | `1.6.3` |
| `clsx` | `^2.1.1` | `2.1.1` |
| `date-fns` | `^4.1.0` | `4.4.0` |
| `gray-matter` | `^4.0.3` | `4.0.3` |
| `openai` | `^7.5.0` | `7.43.0` |
| `sharp` | `^0.35.1` | `0.35.5` |
| `string-width` | `^8.1.0` | `8.3.0` |
| `svelte` | `^5.46.1` | `5.57.2` |
| `tailwind-merge` | `^3.4.0` | `3.7.0` |
| `tailwindcss` | `^4.1.18` | `4.3.3` |
| `typescript` | `^6.0.3` | `6.0.3` |
| `wrap-ansi` | `^10.0.0` | `10.0.2` |
| `@sveltejs/vite-plugin-svelte` | `7.3.0` | `7.3.1` |
| `@tailwindcss/typography` | `^0.5.19` | `0.5.20` |
| `@testing-library/dom` | `^10.4.1` | `10.4.2` |
| `@testing-library/jest-dom` | `^7.0.1` | `7.0.1` |
| `@vitest/ui` | `^4.0.18` | `5.0.5` |
| `happy-dom` | `^20.0.11` | `21.0.4` |
| `husky` | `^9.1.7` | `9.1.7` |
| `lint-staged` | `^17.0.5` | `17.6.0` |
| `vitest` | `^4.0.18` | `5.0.5` |

## Held framework upgrades

- TypeScript 7.0.2 is held because the current Astro Svelte integration peers only `^5.3.3 || ^6.0.0`.
- The site uses [Astro DB in web mode](../../astro.config.ts) for remote builds and native SQLite for offline checks. Keep both paths working when upgrading Astro. Test the [packaged function and live reads](../../README.md#run-it).

## The December 2026 audit found no critical entries

On 27 December, `bun audit --prod` reported 32 entries across four packages. The full audit adds two development entries for the selector parser used by Tailwind Typography. The [October snapshot](audits/2026-10-26-bun-audit.json) records the older graph. Audit results change as new advisories appear.

Sentry 11.28.0 removes the older glob and minimatch versions. See [privacy settings](privacy-and-views.md) for the collection limits. Astro 7.4.7 and the Svelte integration 9.1.2 replace the older pins. The Vercel adapter 12.0.2 supports Node 26. Astro DB imports esbuild when it loads the schema, so the project pins esbuild directly. The lockfile resolves Vite 8.4.4, cross-spawn 7.1.2 and ws 8.23.4. The static `public/robots.txt` preserves the previous generator output without its Zod 3 dependency.

| Remaining path | What to check on the next update |
| --- | --- |
| Astro → SVGO → css-what and domutils | Check for upstream support for the fixed selector and DOM packages. SVG processing uses repository assets. |
| Vercel NFT → node-pre-gyp → tar | The parent requires tar 7. Check for a release that accepts tar 8. |
| Vercel routing utilities → path-to-regexp | Check whether the parent still pins 6.1.0 alongside 6.3.0. |
| Tailwind Typography → postcss-selector-parser | Check whether the parent still pins 6.0.10. |

After a fresh resolution, check that `node -e 'import("@astrojs/check")'` succeeds. A mismatched pair of `@emnapi/core` and `@emnapi/runtime` can cause Astro to prompt for an already installed checker.
