## @egaki/midjourney

Reverse-engineered Midjourney SDK using Playwriter browser automation.
Controls midjourney.com through the user's authenticated Chrome session.
No API keys needed; all requests run inside `page.evaluate()` with session cookies.

### Requirements

- Chrome with the **Playwriter extension** installed and enabled
- Playwriter relay server running (`playwriter serve` or auto-started)
- User **logged into midjourney.com** in Chrome

### API endpoints (reverse-engineered)

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/submit-jobs` | POST | Submit any generation (image, video, upscale, pan) |
| `/api/job-status` | POST | Get status of jobs by ID array |
| `/api/storage-upload-file` | POST | Upload images (multipart form) |
| `/api/storage` | GET | List user's uploaded files |
| `/api/explore-vector-search` | GET | Search the explore feed |
| `/api/user-account` | GET | Get logged-in user info (used to resolve user ID) |
| `/api/websocket-token` | GET | JWT for `wss://ws.midjourney.com/ws` live updates |

All endpoints require `credentials: 'include'` and `x-csrf-protection: '1'` header.

### CDN URL patterns

```
Images (full-res):  https://cdn.midjourney.com/{jobId}/0_{gridIndex}.jpeg
Images (preview):   https://cdn.midjourney.com/{jobId}/0_{gridIndex}_{width}_N.webp
                    Widths: 384 (~17KB), 640, 1024 (~76KB), 2048 (~500KB)

Videos:             https://cdn.midjourney.com/video/{jobId}/{gridIndex}.mp4
Video thumbnails:   https://cdn.midjourney.com/video/{jobId}/{gridIndex}_{width}_N.webp?frame=last

Uploaded files:     https://cdn.midjourney.com/u/{userId}/{hash}.{ext}
Short URLs:         https://s.mj.run/{shortId}  (redirect to CDN)
```

The CDN (`cdn.midjourney.com`) is behind **Cloudflare bot protection**. Direct
`fetch()` or `curl` from Node.js gets a 403. Use URLs in `<img>`/`<Video>` tags
(the browser solves the challenge), or download via `page.evaluate()` inside the
browser context.

### Image URLs in prompts

Image prompt, style ref, and character ref URLs do **not** need to be on
Midjourney's CDN. **Any publicly accessible URL works.** Midjourney's server
fetches the URL server-side. Tested working sources:

- Google CDN (`lh3.googleusercontent.com`)
- Picsum (`picsum.photos`)
- S3, Cloudflare R2, any public bucket
- `uploadFile()` short URLs (`https://s.mj.run/...`)

URLs that **do not work**: anything behind bot protection or auth that returns
403/401 to a server-side fetch (e.g. Wikipedia `upload.wikimedia.org`).
The API returns a clear error: `{"type":"invalid_link","message":"Could not fetch image. Received status code 403"}`.

### Model versions

**v9 is the latest model and the website default** (`Ct = Ci ? "9" : "8.2"` in
the bundle). `generate()` sends `--v 9` unless `version` is set. The server
echoes it as `--v 9.0` and the job type is `v9_diffusion` (`v9_hd_diffusion`
with `--hd`, `v9_draft_bs24_diffusion` with `--draft`).

| Version | Notes |
|---|---|
| `9` | Default. `--hd`, `--draft` (24 images at 512px), `--thinking`, `--raw`, `--q`, `--sref`, `--p`, `--edit`. No `--oref`, no `--stop`. |
| `8.2`, `8.1`, `niji 8` | Edits, pans and zooms of v9 images run on these. |
| `7`, `niji 7` | Needed for `--oref`. `generate()` picks v7 when `characterRef` is set. |

The site sends `fast` instead of `turbo` for v8 and v9.

### Prompt flags reference

These flags are appended to the prompt string by the SDK methods:

| Flag | What it does | Example |
|---|---|---|
| `--ar W:H` | Aspect ratio | `--ar 16:9` |
| `--v N` | Model version (`--niji N` for niji) | `--v 9` |
| `--s N` | Stylization (0-1000, default 100) | `--s 250` |
| `--w N` | Weirdness (0-3000, default 0) | `--w 500` |
| `--seed N` | Reproducible seed | `--seed 42` |
| `--chaos N` | Grid variation (0-100) | `--chaos 50` |
| `--q N` | Quality (0.25-5) | `--q 2` |
| `--raw` | Less Midjourney beautification | |
| `--hd` | v8/v9 HD, 2048 base resolution | |
| `--draft` | Fast low-res draft, v9 returns 24 images | |
| `--thinking` | v9/v8.2: the model reasons about the prompt first | |
| `--no TEXT` | Negative prompt | `--no text, watermark` |
| `--iw N` | Image prompt weight | `--iw 1.5` |
| `--sref URL` | Style reference image | `--sref https://...` |
| `--sw N` | Style reference weight | `--sw 300` |
| `--oref URL` | Character reference image (v7 only) | `--oref https://...` |
| `--p [CODES]` | Personalization profile or moodboard | `--p` |
| `--edit URL` | Edit reference (max 4), prompt becomes an edit instruction | `--edit https://...` |
| `--video 1` | Enable video generation | (auto-added by video methods) |
| `--motion low\|high` | Video motion amount | `--motion low` |
| `--bs N` | Videos per job (1, 2, 4) | `--bs 1` |
| `--end loop\|URL` | Seamless loop or end frame | (added when `loop: true`) |

**`--sref` (style reference):** Copies the visual style (colors, texture,
lighting, mood) from the provided image. Multiple URLs blend together.

**`--oref` (character reference):** Maintains consistent character appearance
across different generations. Provide an image of the character. The "o"
historically stood for "object reference" but it's used for character
consistency. In the web UI, users pick character refs from their image library
sidebar.

### Aspect ratio values

Midjourney accepts any integer ratio. Common values:

| Ratio | Use case |
|---|---|
| `1:1` | Square, Instagram posts |
| `16:9` | Widescreen, YouTube thumbnails |
| `9:16` | Vertical, phone wallpapers, TikTok |
| `4:3` | Classic photo, presentations |
| `3:2` | Standard photo print |
| `2:3` | Portrait photo |
| `4:5` | Instagram portrait |
| `5:4` | Landscape photo |
| `21:9` | Ultrawide, cinematic |

### Submit-jobs request shapes

The `/api/submit-jobs` endpoint uses a `t` field to dispatch to different
generation types. All requests share the same base shape:

```ts
{
  f: { mode: 'fast' | 'relax' | 'turbo', private: boolean },
  channelId: 'singleplayer_{userId}',
  metadata: { ... },
  t: 'imagine' | 'edit_diffusion' | 'video' | 'upscale' | 'vary' | 'reroll' | 'thinking'
     | 'enhance' | 'pan' | 'outpaint' | 'uploaded',
  // ... type-specific fields
}
```

**`t: "imagine"`** (image generation):
- `prompt` contains the full prompt string with all flags.
- Image prompt URLs are prepended to the prompt text.
- `metadata.imagePrompts`, `metadata.imageReferences`, `metadata.characterReferences`
  are counts (informational, not sure if enforced).

Every shape below was captured from the website by clicking its buttons with
`page.route('**/api/submit-jobs')` aborting the request (no GPU cost), then
checked with a real job. The builder is the big `switch(s.type)` next to the
`fetch("https://www.midjourney.com/api/submit-jobs"` call in
`clientSideEntry-*.js`.

**`t: "video"`** (video generation):
- `videoType`: `vid_1.1_i2v_{480|720}` for a plain start frame,
  `vid_1.1_i2v_start_end_{480|720}` with `--end loop` or an end frame,
  `vid_1.1_i2v_extend_{240|480|720}` to extend (tier from the parent size,
  `videoResolutionForSize()`).
- `newPrompt`: prompt plus `--motion`, `--bs`, `--video 1`, `--end`. With a
  URL start frame (`generateVideo`) the URL is prepended.
- `animateMode`: `"manual"` (user prompt) or `"auto"` (MJ picks the motion
  from the parent prompt).
- `parentJob`: `{ job_id, image_num }` to animate a Midjourney image or extend
  a video, null for an uploaded start frame. `stitch: null`.

**`t: "upscale"`**:
- `type`: `v9_upscale_4x` for v9 jobs (4K, 5376x3584 from 1344x896),
  `v8_upscale_4x` for v8.1/v8.2, `v7_2x_subtle`/`v7_2x_creative` for v7.
  `defaultUpscaleType()` picks it from the job type. Drafts cannot be
  upscaled: `enhance()` them first.
- `id`: parent job ID, `index`: grid index.

**`t: "vary"`**: `{ strong: boolean, hd: boolean, id, index }`. `hd` only
matters for v8/v9 jobs.

**`t: "reroll"`**: `{ newPrompt: string | null, id }`. **`t: "thinking"`**:
`{ id, index }` (Rerun with thinking). **`t: "enhance"`**: `{ hd, id, index }`,
renders a draft image at full quality; `hd` is true only for v8.1/v8.2.

**`t: "edit_diffusion"`** (v9 edit, pan and zoom):
- `prompt`: `<instruction> --ar W:H --edit <image url> [--hd] --v 8.2`. v9
  edits run on v8.2 (v8.1 and niji 8 parents keep their version).
- To edit a grid image, the `--edit` URL is its `0_N.png` CDN URL.
- Pan and zoom draw the image on a bigger transparent PNG canvas
  (`outpaintGeometry()`, port of the bundle's `Sje` + `Ehe`), upload it with
  `/api/storage-upload-file?source=editor`, and use that URL. The parent
  prompt keeps its text and style flags; `--ar`, `--v`, `--seed`, `--draft`,
  `--hd`, `--thinking` and similar are dropped first.
- `editorPageRequest: true`, `parentJob: { job_id, image_num }`,
  `imageWasEdited: true` for pans and zooms, null for text edits.
- `generate()` with `editRef` sends the same type with `editorPageRequest`,
  `parentJob` and `imageWasEdited` set to null.

**Reframe** (new aspect ratio) on v8/v9 is the same `edit_diffusion` job. The
canvas is the v7 frame for the ratio (`midjourneyFrameSize()`, the site's
`qD`), doubled in HD by `editFrameSize()`; the image is fitted inside it. Live
capture for a 1344x896 image to 16:9 in HD: 2912x1632 canvas, `--ar 91:51`.

**`t: "outpaint"`** (legacy zoom and reframe, v7 and older): `{ newPrompt, zoomFactor, id, index }`
where `zoomFactor` is 75 for 1.5x and 50 for 2x (`legacyZoomFactor()`). A
reframe (the site's `ar_change`) sends `zoomFactor: 100` and the new `--ar` in
`newPrompt`.

Upscale only accepts Midjourney jobs. To upscale any image, `upscaleImage()`
first registers it as an editor upload job (below), then upscales grid index 0.

**`t: "uploaded"`** (editor upload, used by `upscaleImage()`):
- `imageUrl`: short URL of the image already drawn at `frame` size (the site
  renders the editor canvas, then uploads it).
- `frame`: `{ width, height }` from `midjourneyFrameSize()`. Any other size
  fails with "Invalid frame dimensions given for aspect ratio. Should be WxH".
- `image`: `{ x: 0, y: 0, width, height }` of the frame.
- `prompt`: must not be empty, and must carry `--ar` matching the frame
  (`frameAspectRatio()`) plus `--v 7`.
- With nothing erased, the job (`job_type: v7_1024_outpaint`) completes in
  seconds and all 4 grid images are the input unchanged.

**`t: "pan"`** (legacy outpaint, v7 and older):
- `direction`: 2=up, 1=right, 0=down, 3=left (the bundle's `eYr`).
- `fraction`: how far to extend (0-1, default 0.5).
- `stitch`: always true on the website.
- `newPrompt`: the parent prompt unless overridden.
- `id`: parent job ID, `index`: grid index (0-3).

### Job status lifecycle

Jobs go through these statuses (from `current_status` field):

`queued` -> `starting` -> `running` -> `completed`

Failed jobs show `failed`. User-cancelled jobs show `cancelled`.

The `waitForJob()` method polls `getJobStatus()` every 3 seconds and resolves
when the status reaches `completed`, `failed`, or `cancelled`. `job-status`
sometimes returns `[]` for a running video job, so `waitForJob()` keeps polling
until the timeout instead of failing.

### Grid system

Every generation produces a **4-image grid** (`batch_size: 4`). Each image
in the grid is accessed by `gridIndex` (0-3). The grid index is the second
number in CDN URLs: `0_0.jpeg`, `0_1.jpeg`, `0_2.jpeg`, `0_3.jpeg`.

A v9 draft produces **24 images** at 512px (`batch_size: 24`, index 0-23).

Upscale produces a single image (`batch_size: 1`), always at grid index 0.

Video generation produces 4 variants (or `--bs`), each a separate MP4.

### User ID resolution

The SDK needs the user's UUID for the `channelId` field (`singleplayer_{userId}`).
It resolves this by:

1. Checking the `__user` cookie on midjourney.com
2. Scanning localStorage for user data
3. Calling `GET /api/user-account` and reading `user.mjId`

The resolved ID is cached for the session lifetime.

### Real-time updates (not yet implemented)

Midjourney uses WebSocket at `wss://ws.midjourney.com/ws` for live job progress.
The token is obtained from `GET /api/websocket-token` (returns a JWT). The
current SDK uses HTTP polling via `getJobStatus()` instead. WebSocket support
could be added for real-time progress callbacks without polling overhead.

### Key files

| File | Purpose |
|---|---|
| `src/midjourney.ts` | `Midjourney` class with all SDK methods |
| `src/types.ts` | Type definitions, CDN URL helpers, option interfaces |
| `src/index.ts` | Public exports |
| `src/cache.ts` | Filesystem cache for search results |
| `src/explore-image.server.tsx` | RSC server component for egaki video use |
| `src/explore-image-client.tsx` | Client component for rendering search results |
| `src/types.test.ts` | Unit tests for editor geometry and prompt parsing |
| `src/test-all-methods.ts` | Live integration script for all methods (spends GPU time) |
