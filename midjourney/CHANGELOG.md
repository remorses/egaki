# Changelog

## 0.2.0

1. **Midjourney v9 by default** — `generate()` sends `--v 9` unless `version` is set (v7 when `characterRef` is set, because `--oref` only works in v7). New options: `hd`, `draft` (24 images), `thinking`, `raw`, `quality`, `no`, `imageWeight`, `styleWeight`, `personalize` and `editRef` (`--edit`). Inline `--v`, `--niji`, `--oref` and `--edit` in the prompt are honored.

2. **4K upscale** — `upscale({ jobId, index })` picks the upscaler from the job, like the website: `v9_upscale_4x` for v9, `v8_upscale_4x` for v8, `v7_2x_subtle` for v7.

   ```ts
   const job = await mj.generate('a red lighthouse at sunset', { aspectRatio: '3:2' })
   await mj.waitForJob(job.job_id)
   const up = await mj.upscale({ jobId: job.job_id, index: 0 }) // 4K on v9
   ```

3. **New image actions** — `vary()`, `rerun()`, `rerunThinking()`, `enhance()` for drafts, and `edit()` for text edits:

   ```ts
   await mj.edit({ jobId: job.job_id, index: 0, prompt: 'make the sky red' })
   ```

4. **Pan, zoom and reframe on v8 and v9** — `pan()`, the new `zoomOut()` and the new `reframe()` compose the image on a bigger canvas and send an editor job, the same way the website does. v7 images still use the legacy pan and outpaint jobs.

   ```ts
   await mj.reframe({ jobId: job.job_id, index: 0, aspectRatio: '16:9' })
   ```

5. **Image to video** — `animate()` turns a Midjourney image into a video, `extendVideo()` makes a video longer. Video methods take `motion`, `raw`, `batchSize` and `resolution` (`'480p'` or `'720p'`):

   ```ts
   await mj.animate({ jobId: job.job_id, index: 0, prompt: 'waves crash slowly', motion: 'low', loop: true })
   ```

6. **Breaking: actions take one object** — actions on a grid image now take `{ jobId, index, ...options }` instead of positional arguments. The `stitch` pan option is removed (the website always sends `true`).

7. **Fixed legacy `pan()` direction** — up and down were swapped. `PAN_DIRECTION_MAP` now matches the website.

8. **`waitForJob()` is more reliable** — it no longer fails when `job-status` briefly does not return a running job.

## 0.1.0

1. **First release of `@egaki/midjourney`** — a Midjourney SDK that drives midjourney.com through your signed-in Chrome with the Playwriter extension. No API key. It generates images and videos, uploads reference images, upscales, pans and searches the explore feed:

   ```ts
   import { Midjourney, getImageUrl } from '@egaki/midjourney'

   const mj = new Midjourney()
   const job = await mj.generate('a lighthouse in a storm', { aspectRatio: '16:9' })
   await mj.waitForJob(job.job_id)
   const image = await mj.downloadImage(getImageUrl(job.job_id, 0))
   ```

2. **`upscaleImage()` upscales any image 2x**, not only Midjourney generations. It registers the image as an editor upload, runs the subtle or creative upscaler and downloads the result. `egaki upscale -m midjourney` uses it:

   ```ts
   const result = await mj.upscaleImage(fs.readFileSync('photo.jpg'), { type: 'v7_2x_subtle' })
   fs.writeFileSync('photo-2x.jpg', result.image)
   ```
