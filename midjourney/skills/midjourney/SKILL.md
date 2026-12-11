---
name: midjourney
repo: remorses/egaki
description: >
  Generate and edit Midjourney images and videos with the @egaki/midjourney TypeScript SDK, which
  drives midjourney.com through the user's signed-in Chrome via Playwriter (no API key, no CLI).
  Uses v9 (latest) by default. Covers image prompts, style references (--sref), HD, drafts,
  4K upscale, vary, rerun, text edits, pan, zoom out, reframe, animate, video extend, uploads and
  downloading results through the browser (the CDN blocks Node).
  ALWAYS load this skill when the user asks for Midjourney, mj, or --sref style generations.
---

# midjourney

Midjourney has no public API. `@egaki/midjourney` calls the website's own API inside a
midjourney.com tab of the user's Chrome. Full reference (request shapes, flags, versions):

```bash
curl -s https://raw.githubusercontent.com/remorses/egaki/main/midjourney/AGENTS.md # NEVER pipe to head/tail
```

Source: https://github.com/remorses/egaki/tree/main/midjourney

## Requirements

- Chrome with the Playwriter extension enabled, user logged into midjourney.com.
- Install the SDK (0.2.0 or newer for v9) and run the script with `bun`:

```bash
bun add @egaki/midjourney
```

```ts
import { Midjourney, getImageUrl, getVideoUrl } from '@egaki/midjourney'
```

## Example: generate, upscale to 4K, download

```ts
import fs from 'node:fs'
import { Midjourney, getImageUrl } from '@egaki/midjourney'

const mj = new Midjourney()
const job = await mj.generate('a red lighthouse on a cliff at sunset, oil painting', { aspectRatio: '3:2' }) // v9
await mj.waitForJob(job.job_id)

const up = await mj.upscale({ jobId: job.job_id, index: 2 }) // v9_upscale_4x: 4K, 1 image
await mj.waitForJob(up.job_id)
// the CDN is behind Cloudflare: downloadImage fetches inside the browser page
fs.writeFileSync('lighthouse-4k.jpeg', await mj.downloadImage(getImageUrl(up.job_id, 0)))
await mj.close()
```

## Example: many variations with references

```ts
const upload = async (file: string) => (await mj.uploadFile(fs.readFileSync(file), file.split('/').pop()!)).shortUrl
const content = await upload('painting.jpg') // composition and content
const style = await upload('style.jpg') // colors, contrast, texture

const jobs = await Promise.all(
  prompts.map((p) => mj.generate(p, { imagePrompt: content, styleRef: [style], aspectRatio: '3:2', chaos: 25 })),
)
for (const job of jobs) {
  await mj.waitForJob(job.job_id, { timeout: 900_000 })
  for (let i = 0; i < 4; i++) fs.writeFileSync(`out/${job.job_id}-${i}.jpg`, await mj.downloadImage(getImageUrl(job.job_id, i)))
}
```

## Methods

Actions on one grid image take `{ jobId, index, ...options }`.

| Method | What it does |
|---|---|
| `generate(prompt, opts)` | 4-image grid. v9 default. `imagePrompt`, `imageWeight`, `hd`, `draft`, `thinking`, `raw`, `quality`, `no`, `stylize`, `styleRef`, `personalize`, `editRef` (v8.2) |
| `upscale({ jobId, index })` | 4K for v9/v8 jobs, 2x for v7. One image at index 0 |
| `vary({ jobId, index, strong, hd })` | Subtle or strong variation |
| `rerun({ jobId, prompt })`, `rerunThinking({ jobId, index })` | Rerun the prompt |
| `edit({ jobId, index, prompt: 'make the sky red' })` | Text edit of one image (runs on v8.2) |
| `pan({ jobId, index, direction: 'left' })`, `zoomOut({ jobId, index, factor: 2 })` | Extend the canvas |
| `reframe({ jobId, index, aspectRatio: '16:9', align })` | New aspect ratio, Midjourney fills the new area |
| `enhance({ jobId, index })` | Full-quality render of one draft image |
| `animate({ jobId, index, prompt, motion, loop, resolution })` | Video from a Midjourney image |
| `generateVideo(prompt, { startingFrame })` | Video from any image URL |
| `extendVideo({ jobId, index })` | Add about 4 seconds to a video |
| `upscaleImage(buffer)` | 2x upscale of any image (v7 upscaler) |

Videos: `getVideoUrl(jobId, i)` gives the MP4; `downloadImage()` downloads it too. Pass
`{ timeout: 900_000 }` to `waitForJob()` for videos.

## Rules

- Every image job returns a **4-image grid**. 5 prompts give 20 images. A v9 `draft` returns 24.
- Upload local images with `uploadFile()`. Wikimedia and other bot-protected URLs fail.
- **Prefer `imagePrompt` to make an image based on another one.** It runs on v9, the latest
  model. `edit()` and `generate({ editRef })` run on the v8.2 edit model, even for v9 images.
  Raise `imageWeight` (`--iw`) to stay closer to the source:

  ```ts
  await mj.generate('the same lighthouse at night, stormy sea', { imagePrompt: url, imageWeight: 2 })
  ```

- `imagePrompt` sets content and layout, `styleRef` sets colors and mood. Name the painter
  style in the prompt too.
- `characterRef` (`--oref`) only works in v7, so `generate()` switches to v7 for it.
- Wrap each `generate()` in try/catch. A **softban** (`MidjourneySoftbanError`) rejects one
  prompt: words like "death", "terrified", "tied" trigger it. Rephrase and resubmit only that one.
- Use `edit()` only when the image must stay the same except one targeted change ("make the
  lighthouse blue"). Midjourney follows image prompts loosely, so `imagePrompt` changes more.
