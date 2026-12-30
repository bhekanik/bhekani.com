# Operate native hearts and comments

This runbook covers the small first-party interaction system on published Micro notes and blog posts. It does not change or import the existing GitHub/Giscus discussions.

## Database setup

`SocialLikes` and `SocialComments` are additive Astro DB tables. They do not alter `Views` or content rows. The committed migration script uses only `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS`, so it is safe to repeat and has no reset path.

Tested disposable-local command:

```sh
bun scripts/migrate-social-schema.ts --local .astro/micro-social.db
```

Choose `--remote` only in the intended, authorized Astro DB environment. It requires both `ASTRO_DB_REMOTE_URL` and `ASTRO_DB_APP_TOKEN`, and prints neither value. `--local <file>` creates a missing parent directory and always uses that file even if remote environment variables exist; commands without exactly one target fail closed. Use a separate disposable local file for rehearsal, not the views database or `.astro/verify.db`, which offline verification resets. Do not use `--force-reset` or create a new DB/account. Use the migration script above for these two tables. The installed Astro CLI does not list the old `astro db push` command.

## API contract

`GET /api/social?contentType=micro|post&contentId=<published-id>` returns only a nonnegative `likeCount` and approved comment records (`id`, `displayName`, `body`, `createdAt`). Unknown or draft IDs return `404` before database access.

`POST /api/social` accepts bounded `application/json` only. Browser requests with an `Origin` must match the site origin; requests without `Origin` remain supported for future machine clients, but are not trusted or auto-approved. Reads, hearts, and comments are independently rate-limited per server-observed address (180, 60, and 20 requests per minute respectively); there is deliberately no production bypass.

```json
{"action":"like","contentType":"micro","contentId":"back-to-vscode","browserId":"<first-party-random-id>"}
```

Use `unlike` for an idempotent removal. The browser uses `likeStatus` with the same marker to restore its pressed state after navigation. The count is read from committed `SocialLikes` rows after the insert/delete. The primary key contains the content identity and first-party browser marker, so repeated likes cannot add duplicate votes and repeated unlikes cannot make the count negative.

```json
{"action":"comment","contentType":"post","contentId":"test","browserId":"<first-party-random-id>","receipt":"<uuid>","displayName":"Reader","body":"Plain text only"}
```

The 16 KiB cap covers the entire encoded JSON request, including field names and whitespace. The API checks bytes before trimming the fields. An oversized request returns HTTP 400 with `invalid_request`. A name or comment that exceeds its code point limit within that budget returns HTTP 400 with `invalid_comment`. Comments accept a display name of up to 60 Unicode code points and body of up to 1,000 Unicode code points. A newly stored comment returns `201` with `{ "comment": { "id": "<receipt>", "displayName": "...", "body": "...", "createdAt": "<ISO date>", "status": "pending" } }`. Replaying the same receipt is idempotent and returns the stored comment's current status: pending replies use `201`, while an already approved or rejected record uses `200`. It does not create another comment or reset moderation.

To look up your own receipt, send `POST /api/social` with `action: "receipt"`, the same content identity, receipt and browser marker. The response has the same `comment` shape. A wrong marker or mismatched content identity returns `404`; no public route enumerates pending bodies. `likeStatus` uses the content identity and browser marker and returns `{ "liked": true|false }` without changing the vote.

Other failure responses include `400` for invalid input or action, `403` for a mismatched browser Origin, `404` for unpublished/unknown content, `409` for a receipt already used by another content identity, `429` for rate limiting and `503` for unavailable interaction storage. Treat an unconfirmed write as uncertain; retry with the same receipt rather than generating another submission identity.

The server flags likely profanity in names and bodies, including simple punctuation and leetspeak obfuscation, but it never auto-publishes or rejects. It is a narrow maintenance aid, not a guarantee that text is safe or profanity-free. All comments, including clean machine submissions, start pending. Plain text is rendered with `textContent`, never as HTML.

## Check a retry without publishing a comment

```sh
bun run test --run test/social/socialApi.test.ts test/social/socialClient.test.ts
```

In an isolated browser, intercept `/api/social` requests before opening a post or Micro note. Use a local fixture for the response. Keep real writes off production.

1. Enter 60 copies of `𐐀` for the name and 1,000 for the comment. Both fields should pass. One extra letter in either field should focus that field and stop submission. The form and API count Unicode code points after trimming. HTML `maxlength` counts this letter twice.
2. Delay the reply and edit the comment. Return the original text with the same receipt. The editor must keep the newer draft. If the first response was lost, retry with the original receipt until the server confirms the result. The next submission after confirmation gets a new receipt.
3. Return an already approved comment on retry. Expect one public copy in date order and an editable form even if a further feed request would fail. A pending reply stays private.
4. Check both replies at 360 px. The long word should wrap within the column. The browser creates comment nodes after Astro renders the list. Keep the dynamic selectors under `.social-comment-list` in [SocialInteractions.astro](../../src/components/SocialInteractions.astro).

## Private author state and limits

The browser stores at most ten successful pending receipts per page in first-party `localStorage`, separate from analytics. The submitting browser labels them **private · pending review**. Approved records reconcile to the public list by ID; rejected receipts are removed and shown as not published. If storage is denied or a saved payload is malformed, reading and posting still work. The active browser keeps its anonymous marker and pending state in memory across Astro navigation, but cannot restore a pending comment after a full reload. A network-uncertain submission preserves its receipt in the live form so retrying is idempotent.

This is anonymous-abuse mitigation, not proof of a unique human: users can clear storage, change browsers, automate requests, or share receipts. The per-process limiter is bounded but not distributed across server instances. Do not claim stronger anti-spam protection without a separately approved system.

## Owner moderation

List pending comments (including server-only flags) from the intended database:

```sh
bun scripts/moderate-comments.ts list --local .astro/micro-social.db
```

Approve or reject by receipt:

These commands mutate moderation state and have no dry-run flag or interactive confirmation. Run `list` first and inspect the intended receipt and database before executing either operation.

```sh
bun scripts/moderate-comments.ts approve <receipt> --local .astro/micro-social.db
bun scripts/moderate-comments.ts reject <receipt> --local .astro/micro-social.db
```

In the maintainer's authorized remote environment, replace the target with `--remote`; it uses the existing `ASTRO_DB_REMOTE_URL` and `ASTRO_DB_APP_TOKEN`. Approval can change a pending or rejected row to approved. Rejection can change a pending or already-approved row to rejected, immediately hiding it from public reads while preserving the author receipt's rejected status. There is no public moderation endpoint, account, or new secret. Treat terminal output as private moderation material; do not copy comment bodies, browser markers, receipts, or flags into issue evidence or logs.
