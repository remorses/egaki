---
name: midjourney
description: >
  Generate Midjourney images and videos with the @egaki/midjourney TypeScript SDK, which drives
  midjourney.com through the user's signed-in Chrome via Playwriter (no API key, no CLI). Covers
  uploading reference images, image prompts, style references (--sref), aspect ratio, chaos,
  waiting for jobs and downloading the 4-image grid through the browser (the CDN blocks Node).
  ALWAYS load this skill when the user asks for Midjourney, mj, or --sref style generations.
---

# midjourney

Midjourney has no public API. `@egaki/midjourney` calls the website's own API inside a
midjourney.com tab of the user's Chrome. Read the full reference first:

```bash
cat /Users/morse/Documents/GitHub/egaki/midjourney/AGENTS.md
```

## Requirements

- Chrome with the Playwriter extension enabled, user logged into midjourney.com.
- Import from the local repo source, run the script with `bun`:

```ts
import { Midjourney, getImageUrl } from '/Users/morse/Documents/GitHub/egaki/midjourney/src/index.ts'
```

## Example: many variations with references

```ts
import fs from 'node:fs'
import { Midjourney, getImageUrl } from '/Users/morse/Documents/GitHub/egaki/midjourney/src/index.ts'

const mj = new Midjourney()
const upload = async (file: string) => (await mj.uploadFile(fs.readFileSync(file), file.split('/').pop()!)).shortUrl

const content = await upload('painting.jpg') // composition and content
const style = await upload('style.jpg') // colors, contrast, texture

const prompts = ['a giant angel behind Daniel ...', 'a dark angel ...']
const jobs = await Promise.all(
  prompts.map((p) => mj.generate(p, { imagePrompt: content, styleRef: [style], aspectRatio: '3:2', version: '7', chaos: 25 })),
)

// the CDN is behind Cloudflare: download inside the browser page
const page = await mj['ensurePage']()
for (const job of jobs) {
  await mj.waitForJob(job.job_id, { timeout: 900_000 })
  for (let i = 0; i < 4; i++) {
    const b64 = await page.evaluate(async (url) => {
      const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer())
      let s = ''
      for (let k = 0; k < bytes.length; k++) s += String.fromCharCode(bytes[k])
      return btoa(s)
    }, getImageUrl(job.job_id, i))
    fs.writeFileSync(`out/${job.job_id}-${i}.jpg`, Buffer.from(b64, 'base64'))
  }
}
await mj.close()
```

## Rules

- Every job returns a **4-image grid**. 5 prompts give 20 images.
- Upload local images with `uploadFile()`. Wikimedia and other bot-protected URLs fail.
- `imagePrompt` sets content and layout, `styleRef` sets colors and mood. Name the painter
  style in the prompt too.
- Wrap each `generate()` in try/catch. A **softban** (`MidjourneySoftbanError`) rejects one
  prompt: words like "death", "terrified", "tied" trigger it. Rephrase and resubmit only that one.
- Midjourney follows image prompts loosely. For exact composition edits use egaki with a GPT
  Image model instead.
