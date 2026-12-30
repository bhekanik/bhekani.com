# Check article reading and navigation

```sh
bun run test --run test/utils/articleReading.test.ts
```

## Behavior contract

- Article dates are formatted with a fixed UTC presentation contract.
- Posts with three or more h2/h3 headings show a native `Contents` disclosure below the header; a wide in-layout rail replaces it only from 1280px.
- The contents builder retains an h3 that appears before an h2.
- Progress tracks the reading body, not comments or the footer; it uses one passive scroll listener plus a request-animation-frame update and cleans its observer/listeners before every navigation swap.
- Shared Giscus preserves its `title` mapping, resolves its theme from the document root, initializes for every page that mounts it, and is removed on navigation. Storage access is not needed for comments.
- Article cover images use the supplied `imageAlt` text. The fallback width is capped at 1,280 pixels or the original width, whichever is smaller. The template requests responsive widths of 640, 960 and 1,280 pixels. An image without authored alt text is deliberately decorative (`alt=""`), rather than exposing a source path.
- The article's code and tables scroll inside their own containers; the page does not widen at 320px.

## Check keyboard scrolling

Open [MLOps vs LLMOps](https://www.bhekani.com/posts/mlops-vs-llmops/) at 320 px. In both Panels and Route, use Tab to reach a wide table. Press ArrowRight and check that the table scrolls while the page stays put. Widen the window to 1,440 px. Tab should skip a table once its columns fit. Narrow the window again without reloading and repeat the check.

[The reading script](../../src/utils/articleReading.ts) watches the table and its header for size changes. It adds a tab stop only when the table overflows and leaves any author-supplied `tabindex` alone.

## Check navigation

Open [the memory article](https://www.bhekani.com/posts/cognitive-memory-for-ai-agents/) at 390 × 844 px. Check that the first paragraph starts on screen before scrolling. Open **Contents** with the keyboard and follow a link. The heading should land below the sticky header.

On a local server with a disposable database, navigate from the archive to the article and back five times. Each article visit should have one progress indicator and one Giscus frame. Check for page overflow at 320, 768 and 1,440 px.
