# Why there is a container

The application needs a media-processing service in addition to generative models. The current implementation runs that service in a Cloudflare Container so its Worker/Workflow can invoke FFmpeg, ffprobe and Python/Pillow in a Linux environment. This is an implementation choice, not an inherent requirement that every cartoon application use containers.

```mermaid
flowchart LR
    Browser --> API[Worker API]
    API --> Workflow
    API --> AI[Workers AI descriptions]
    Workflow --> Fal[fal images and clips]
    Fal --> Store[Private R2 media]
    Workflow --> Renderer[Container: Pillow and FFmpeg]
    Store --> Renderer
    Renderer --> Final[Finished MP4 and poster in R2]
    Final --> Browser
```

The diagram shows logical data flow. Provider results are copied into R2 by the Workflow's checked output-storage step; fal does not receive R2 write credentials. The Worker authorizes final playback/downloads and signs short-lived asset-scoped inference URLs for fal. The renderer receives R2 byte streams through its private Durable Object binding. It has no Internet access or public editing API.

## Work performed by each service

The Worker handles ownership, private upload tickets, cast edits, sharing and download authorization. D1 stores project state and spending reservations. The Workflow persists generation progress, limits concurrent provider submissions, handles known request IDs and controls repairs. fal generates individual cartoon portraits, four starting frames and four five-second video clips. Workers AI produces bounded character descriptions.

The container handles operations that the selected fal generation endpoints do not perform:

- Decode and normalize source photos, remove EXIF and produce reference crops with Pillow.
- Decode generated images and inspect actual clip dimensions/duration with ffprobe.
- Trim four clips to 4.5 seconds each; normalize to 1280 × 720 at 24 fps.
- Build a two-second all-cast end card and poster from the accepted portraits.
- Remove every generated clip's soundtrack, add only the selected original instrumental track and encode the final 20-second H.264/AAC MP4.

See [service.py](../renderer/service.py) for the internal HTTP contract, [media.py](../renderer/media.py) for native processing and [render.ts](../src/server/render.ts) for Worker orchestration. Inspection receives one bounded image/video stream. Assembly stages each clip, portrait and music file separately under an opaque render-session UUID, so no request must buffer the entire project in a Worker. A `finally` handler removes staged files on success or failure. Durable media lives in private R2.

## Why this runs outside an ordinary Worker

The Python renderer uses native Linux binaries, subprocesses, codec libraries, fonts and scratch files. An ordinary Worker cannot execute this program unchanged. Cloudflare documents [Containers](https://developers.cloudflare.com/containers/) for applications requiring a specific runtime, Linux-like environment and larger CPU/memory/disk resources. Workflow durability coordinates the processing but does not supply a native execution environment itself.

There is one renderer implementation. Two bounded instances support a normalizer/inspector and final assembly. Every native operation uses an explicit session: one complete operation for the inspector, and staging through saved video/poster outputs and cleanup for the renderer. The last session to finish immediately destroys the container. Overlapping sessions share the instance safely; a new session waits for an in-progress shutdown before it can start work. No GPU or AI model runs in the container.

Session leases are persisted in the supervising Durable Object's SQLite storage. Their fixed deadlines are three minutes for inspection and ten minutes for rendering, including startup and transfers; fal inference is outside those sessions. The watchdog runs every 15 seconds while leases exist, expires abandoned sessions and stops an instance when no valid sessions remain. It does not depend on the container helper's inflight-request counter, which can remain stuck after an abandoned response. Deadline expiry may terminate unfinished native work. Completion is idempotent and retried; if acknowledgements fail, the persisted watchdog still expires the lease. A failed destroy is retried on the next watchdog pass. The inherited 30-second idle setting is secondary and cannot stop a valid application session.

## Tradeoff and alternatives

This keeps rendering deterministic and testable, gives exact control over duration/audio/codecs and keeps application infrastructure within Cloudflare. It adds an image build/deployment, cold starts and Cloudflare Container charges. Containers require the Workers Paid plan, with a $5/month minimum and usage beyond included allowances; see [current pricing](https://developers.cloudflare.com/containers/platform/pricing/).

The container could be removed by replacing normalization, inspection, poster composition and final rendering with suitable managed APIs or another hosted renderer. That would require implementing and validating those contracts, privacy controls, pricing and recovery behavior. Browser-side FFmpeg/WASM is another architectural option, but moves encoding and memory/battery load to the user's phone and needs a different persistence/recovery design. None of these alternatives has been implemented or priced for this project.
