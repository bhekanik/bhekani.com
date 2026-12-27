# bhekani.com

Personal site and blog built with Astro 7, Tailwind CSS v4 and Svelte, hosted on Vercel. Published posts and Micro notes have shared hearts and approval-first native comments; existing Giscus discussions remain available. Astro DB stores interactions and aggregate views. Search uses deployment-local content with optional OpenAI/Upstash semantic retrieval.

Live at <https://www.bhekani.com>. The [colophon](https://www.bhekani.com/colophon/) covers the type, colour and sound choices.

## Run it

Bun only, with Node.js `26.x`. Start without provider credentials:

```bash
bun install --frozen-lockfile
bun run verify:offline
ASTRO_DATABASE_FILE=.astro/verify.db VERIFY_OFFLINE=1 bun run dev
```

Open `http://localhost:4321`. The verification command creates the ignored local database before the dev server uses it. Repeat `bun run verify:offline` before opening a PR; it resets only that disposable verification database, so do not keep local moderation fixtures there.

`verify:offline` runs the non-watch Vitest suite, Astro checks, content sync, and a local static build. It uses the ignored `.astro/verify.db` database, disables build telemetry and Sentry for the verification build, and does not generate embeddings, publish to the vector index, or require provider credentials.

The pre-push hook runs `verify:offline`, so it does not publish embeddings.

`bun run build` is the deployment build. Its `prebuild` step clears the Astro content cache and attempts embedding publication when provider credentials are present; it also runs `astro build --remote`. It does not generate a public full-body search index. Do not use it for local verification.

Remote builds use the libSQL web client. Vite bundles Astro DB so its shared helpers also use the web client. Otherwise a macOS build can omit the Linux binary that Vercel needs for views and comments. Local SQLite still uses the native client.

After the production build, run the import check from the build checkout. It should exit successfully with native add-ons disabled. Once the public domain points to that release, check both API routes. Expect JSON with a view count on the first and a like count and comments on the second.

```sh
node --no-addons -e 'import(process.argv[1])' ./.vercel/output/functions/_render.func/.vercel/output/server/chunks/_astro_db*.mjs
curl -fsS 'https://www.bhekani.com/api/views?slug=confrontation-as-opportunity'
curl -fsS 'https://www.bhekani.com/api/social?contentType=post&contentId=confrontation-as-opportunity'
```

For optional integrations, consult the [operations index](docs/operations/README.md). `.env.example` contains Sentry placeholders, not a complete provider configuration. Semantic retrieval needs `OPENAI_API_KEY`, `UPSTASH_VECTOR_REST_URL` and `UPSTASH_VECTOR_REST_TOKEN`; remote Astro DB needs its existing URL/token. Local keyword search and offline checks do not require them.

## Where things live

- `src/styles/global.css`: design tokens (OKLCH, `light-dark()`), type scale, shared classes
- `src/scripts/feedback.ts`: click sound and haptics
- `src/content/{posts,micro,books,projects}`: content collections, schemas in `src/content/_schemas`
- `PRODUCT.md`: audience, voice and design principles
- [Edit the bio links and check clicks](docs/operations/privacy-and-views.md#manage-the-bio-links-page)
- [Operations](docs/operations/README.md): comments/moderation, search, exports, share images, privacy and maintenance

## Read or copy writing

Open a published post or Micro note and choose **Copy as Markdown** or **Open Markdown**. The Micro stream offers the same controls. Post exports use `/posts/<slug>.md`; Micro exports use `/micro/<slug>.md`. `/llms.txt` indexes published writing, while `/llms-full.txt` remains blog-only.

The [optional feedback guide](https://www.bhekani.com/machine-feedback.md) asks for specific, user-authorized feedback. Native submissions remain pending until owner approval; the submitting browser displays its private copy. See [writing exports](docs/operations/machine-readable-writing-feedback.md) and [moderation](docs/operations/native-social-interactions.md) for the full contracts.

## Shipping

Branch from fetched `origin/main`, run the offline gate, open a PR and check CI, schema, security and Vercel results. A green Vercel check can mean the build was skipped.

For an authorised production release, use a clean checkout of the merged commit. Check the SHA and the target before you deploy. The local build can publish embeddings and uses the remote database.

```sh
git rev-parse HEAD
git status --short
vercel-deploy-local --prod --scope planetaryescape --project bhekani-com --dry-run
```

With the owner’s local deployment tools installed, build and upload the prebuilt output. Replace `<upload-url>` with the production URL printed by the command. Check that both inspections show the same deployment ID, production target and ready status.

```sh
agent-work run -- vercel-deploy-local --prod --scope planetaryescape --project bhekani-com
vercel inspect '<upload-url>' --scope planetaryescape
vercel inspect www.bhekani.com --scope planetaryescape
```

Keep the checkout SHA and tree ID (`git rev-parse HEAD^{tree}`) with the upload URL. Vercel can omit the Git SHA for a prebuilt upload. When it does, compare the deployed HTML with the local output for a page that changed. Check the API reads above separately. Matching HTML tells you which page readers got, but a database import can still fail.

## Why `prebuild` deletes `node_modules/.astro`

Astro caches rendered Markdown in `node_modules/.astro`. Reusing a build checkout can carry that cache across releases. Expressive Code names its stylesheet by a hash of its CSS, so after a dependency bump the cached HTML pointed at `ec.<old>.css` while the build emitted `ec.<new>.css`, and every code block lost its highlighting in production. Clearing the cache before each build keeps the two in step.
