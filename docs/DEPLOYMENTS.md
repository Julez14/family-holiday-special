# Deployments

## Main — hosted mock app

- URL: https://family-holiday-special.juelzlax.workers.dev
- Worker: `family-holiday-special`
- Configuration: `wrangler.production.jsonc`
- Cloudflare version: `8271bca5-f385-46af-8350-bb61a5cc1034`
- D1: `family-holiday-special` (`a5228d15-2b23-4523-89c4-46dc290cfb19`)
- Private R2: `family-holiday-special-private`
- Workflow: `family-holiday-production`
- Mode: mock; no paid image/video/text calls.
- Verified live: homepage/config/health/sample poster return 200; owner project creation returns 201; same-session recovery returns 200; deletion returns 202.

Deployment was explicitly authorized on November 7, 2026 (Toronto), after the initial local-only build. The original PRD's no-deploy default is superseded by that instruction. The signing secret was generated locally, passed through a permission-restricted temporary deployment file, stored by Cloudflare and removed from the local temporary directory. It is absent from Git.

## Dev — authenticated backend for the local real app

- Branch: `dev`, created from deployed `main`; not merged back into main.
- Local app: https://localhost:8787 (`npm run dev` on the dev branch).
- Backend: https://family-holiday-special-dev.juelzlax.workers.dev; app pages redirect to hosted mock main, and private API routes require local operator signatures.
- Worker/configuration: `family-holiday-special-dev` / `wrangler.dev.jsonc`
- Cloudflare version: `54dea44f-e09a-411c-a591-1dd990e9289e`
- D1: `family-holiday-special-dev` (`a898b3e1-6358-443f-8f62-6faa2a0b9930`); all three migrations applied.
- Private R2: `family-holiday-special-dev-private`; three original instrumental WAVs installed.
- Active Workflow: `family-holiday-special-dev-production` / `LiveProductionWorkflow`. The earlier prototype Workflow is no longer bound to the app.
- Container application: `family-holiday-special-dev-mediacontainer` (`a033c312-4ed8-4d0e-8261-951939fd398e`), standard-2, two instances maximum, explicit session completion plus deadline watchdog, Internet disabled.
- Verified native image: `sha256:2a99bc86f51e2b6a7024a6016fa2e0ed3384dd4d32fd99681334ce13fce7f626` in the account's Cloudflare registry.
- Native Workers AI binding; real fal models and four secret bindings installed. The trusted local server authenticates with a dev-only HMAC; the public real-mode path retains Turnstile. No secret is committed.
- Status: `MODE=real`, `PAID_GENERATION_ENABLED=true`. The owner explicitly authorized paid development and enabled Workers Paid.
- Usage: unlimited project/description requests and app spending in authenticated local dev. Reservation accounting remains enabled; concurrency, content screening and bounded recovery still apply. Hosted main retains its configured limits.

### Live integration evidence — November 7, 2026 (Toronto)

Two real projects reached ready. Both used an original code-drawn avatar rather than a person's photo. The first required controlled recovery while fixing the native deployment; it reused saved receipts and completed seven image requests (including two unused repairs) and four video requests. No unknown provider acceptance was blindly resubmitted. Its conservative reservations totaled $11.39.

The fresh project `2eed6d86-89a3-4735-be68-012083f14935` completed without SQL changes, manual recovery or replacement attempts:

1. Private upload, native normalization and manual framing.
2. A real Gemma description through Workers AI.
3. Five accepted GPT Image results: one canonical portrait and four scene frames.
4. Four accepted five-second H3 clips. All nine fal attempts were revision zero, with nine verified signed `OK` callbacks.
5. Native final assembly and poster; project reached ready in 202.946 seconds from creation. This is one integration observation, not a service-level promise.

The fresh run reserved $8.77 across inference and native operations; actual account charges were not reconciled. Its downloaded output is exactly 20 seconds, 1280×720, 24 fps, H.264/yuv420p, with one 48 kHz stereo AAC stream. Anonymous Chromium at a 390 px mobile viewport passed playback, seeking to 19 seconds, HTTP 206 byte ranges, and HTTP 200 attachment download with no page errors. The first output's decoded audio correlated with the selected original track at 0.999997; generated clip soundtracks are excluded by the render mapping.

[Watch the generated test cartoon](https://family-holiday-special-dev.juelzlax.workers.dev/s/474d1f5a651984adcb42e9e1e81a32866a890fa53e8a7ce91efd239893b3de77). It is unlisted synthetic test content and remains subject to normal retention. Owner cookies, local test state, raw provider output and diagnostics stay in ignored `.wrangler/` files.

These results verify service integration, not real-photo likeness, multi-person quality or matched-model superiority. One debug output duplicated the single character within a shot. Advisory vision remains disabled pending calibration. The paid smoke script and local frontend use scoped dev operator signatures. The real-photo pilot and public real-mode Turnstile acceptance remain separate launch checks; the local dev app does not require that public challenge.

### Deployment issue resolved

The initial account lacked Workers Paid. After upgrade, a native service that fetched public signed URLs encountered HTTP 403. Private R2 byte streaming removed that public HTTP dependency. A gradual container rollout also left an older image serving requests; a full rollout activated the verified `r2-stream-v2` image. Future dev deployments use 100% rollout, versioned inspector/renderer names and protocol preflight before any new paid image/video call. Native infrastructure failures propagate without buying replacement model output. See [operations](PAID_DEVELOPMENT.md) and [architecture](ARCHITECTURE.md).

### Local routing correction

The hosted main app remains unchanged in mock mode. Local dev now serves React directly with Vite and forwards signed API requests to this backend. `LOCAL_DEV_ONLY=true` locks private API access; `PUBLIC_APP_ORIGIN` directs backend app-page requests to main. Provider-facing signed references, verified callbacks and unlisted share playback stay public by design. `dev:mock` preserves an explicit local fixture mode. This Worker-only update retained the already verified native image with `--containers-rollout=none`.

### Description variety update

The dev description prompt now leads with a distinctive personality and one expressive mannerism, varies sentence openings and attitudes, avoids generic subjects such as “The performer,” and discourages miniature plots or copying existing descriptions. Photos/names remain excluded. Two bounded real Gemma calls using the exact updated prompt passed: a three-character batch and a single-character request supplied with the batch as existing context. All returned valid ID-mapped JSON within the existing token limits, with distinct openings and behaviors. These checks used synthetic IDs and text only; they did not alter a user project or invoke fal media generation. The existing 39 tests, TypeScript and frontend build passed. Existing saved descriptions change only when explicitly replaced through Choose for me.

Before the unlimited-local update, dev automatic descriptions were raised to 100 requests per project. The higher limit applies to existing drafts using their retained counters. The Worker configuration was deployed and its live binding verified; no model calls were needed for this configuration change.

### Moderation error reporting

The dev backend preserves allowlisted `content_policy_violation` and `model_moderated` codes from submission errors, polled results and verified callbacks. Error callbacks store normalized codes rather than raw messages/prompts/URLs. Sparse callbacks can retrieve details from their existing request receipt; this never submits new work. Unknown validation errors stay generic, and moderation remains terminal without automatic replacement generations. Failed project responses include a stable error code and a clear content-screening message; desktop and mobile show a dedicated moderation heading. The provider's exact trigger is not inferred.

A previously verified moderation failure was reclassified in place so its owner can see the explanation on refresh. Only failure metadata changed; saved artwork, retention, budget records and terminal job state were preserved.

### Crop-only references and unlimited authenticated local usage — November 8, 2026

New generation uses only the confirmed crop as a photographic reference. Scene frames pair that crop with the canonical cartoon; videos continue using generated frames/cartoons. Real inference URL signing and retrieval reject full source assets, including previously signed source URLs. Full sources remain private for owner preview/recropping. The prompt version is `holiday-gags-v2-crop-only`; no jobs were running when this policy deployed. Existing failed jobs were not restarted, and no new paid media test was submitted. Real-photo likeness under the reduced-reference policy remains unmeasured.

The local backend enables `DEV_UNLIMITED_USAGE=true`: project, description and app spending caps are bypassed only with the authenticated real-dev configuration. Counts and reservation estimates are retained. Main retains its original mock deployment and configured quotas. Provider limits, content screening, concurrency controls, bounded recovery and file/cast constraints remain. The PRD, README and paid-development guide record this operator override. Verification includes 45 unit/security/D1 tests and eight browser/API checks, with explicit tests that main-like environments retain project, description and spending enforcement.

### Explicit native sessions and watchdog — November 15, 2026

The owner requested immediate shutdown of active containers and implementation of explicit session completion plus a watchdog. The application was temporarily capped at zero instances; both inspector and renderer were verified inactive before implementation. After the Worker-only deployment above, the two-instance cap was restored. The native image and hosted mock main were not redeployed.

Every normalization, crop, health preflight and inspection call now owns an inspector session. A renderer session covers staging through saved video/poster outputs and cleanup. The client releases its session in `finally`, retrying completion idempotently. The Durable Object persists fixed deadlines, serializes shutdown against new session admission, preserves overlapping sessions, and destroys the instance immediately when the last session ends. A 15-second scheduled watchdog expires abandoned sessions independently of the helper's inflight-request counter; see [architecture](ARCHITECTURE.md).

Validation: 55 unit/security/D1 tests, TypeScript, frontend build, Worker dry run, and eight native Python/FFmpeg tests passed. Live native-only probes verified immediate shutdown after inspector and renderer completion, and overlapping renderer sessions retained staged portrait files until the last session finished. These checks used synthetic fixtures and made no fal or Workers AI calls.

A final probe abandoned a large normalization response without reading its body or reporting session completion. The inspector remained running during its lease and became inactive at `2026-11-15T19:02:32Z` through watchdog expiry. Both named instances were then confirmed inactive. The temporary authenticated probe Worker and its private credential were removed after verification. The configured two-instance maximum permits subsequent requested work; it does not keep instances running.
