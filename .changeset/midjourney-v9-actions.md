---
'@egaki/midjourney': minor
---

Support Midjourney **v9** and the website's current image and video actions.

- **v9 by default:** `generate()` sends `--v 9` unless `version` is set (v7 when `characterRef` is set, because `--oref` only works in v7). New options: `hd`, `draft` (24 images), `thinking`, `raw`, `quality`, `no`, `imageWeight`, `styleWeight`, `personalize` and `editRef` (`--edit`).
- **4K upscale:** `upscale({ jobId, index })` picks the upscaler from the job, like the website: `v9_upscale_4x` for v9, `v8_upscale_4x` for v8, `v7_2x_subtle` for v7.
- **New actions:** `vary()`, `rerun()`, `rerunThinking()`, `enhance()` for drafts, and `edit({ jobId, index, prompt: 'make the sky red' })` for text edits.
- **Pan, zoom and reframe on v9:** `pan()`, the new `zoomOut()` and the new `reframe({ jobId, index, aspectRatio: '16:9' })` compose the image on a bigger canvas and send an editor job for v8 and v9 images, the same way the website does.
- **Video:** `animate({ jobId, index })` turns a Midjourney image into a video, `extendVideo()` makes a video longer. Video methods take `motion`, `raw`, `batchSize` and `resolution` (`'480p'` or `'720p'`).

```ts
const job = await mj.generate('a red lighthouse at sunset', { aspectRatio: '3:2' })
await mj.waitForJob(job.job_id)
const up = await mj.upscale({ jobId: job.job_id, index: 0 }) // 4K
const video = await mj.animate({ jobId: job.job_id, index: 0, prompt: 'waves crash slowly', motion: 'low', loop: true })
```

Breaking: actions on a grid image now take one object, `{ jobId, index, ...options }`, instead of positional arguments. Legacy `pan()` used the wrong direction codes (up and down were swapped). `PAN_DIRECTION_MAP` now matches the website. The `stitch` pan option is removed (the website always sends `true`). `waitForJob()` no longer fails when `job-status` briefly does not return a running job.
