/**
 * Live integration script for the Midjourney SDK. Spends real GPU time.
 *
 * Requires Chrome with the Playwriter extension and a logged-in midjourney.com.
 *
 * Run: bun midjourney/src/test-all-methods.ts
 */

import { Midjourney, getImageUrl, getVideoUrl, type SubmitJobResult } from './index.ts'

const mj = new Midjourney()

async function run(label: string, submit: () => Promise<SubmitJobResult>) {
  const job = await submit()
  console.log(`${label}: submitted ${job.job_id} ${job.job_type} | ${job.prompt}`)
  const status = await mj.waitForJob(job.job_id, { timeout: 900_000 })
  if (status.current_status !== 'completed') throw new Error(`${label} ended as ${status.current_status}`)
  console.log(`${label}: ${status.width}x${status.height} batch=${status.batch_size}`)
  return status
}

try {
  console.log('user', await mj.getUserId())
  console.log('storage files', (await mj.getStorage()).length)
  console.log('search results', (await mj.search('mountain landscape sunset')).length)

  const base = await run('generate v9', () => mj.generate('a red lighthouse on a cliff at sunset, oil painting', { aspectRatio: '3:2' }))
  const id = base.id

  await Promise.all([
    run('upscale 4K', () => mj.upscale({ jobId: id, index: 0 })),
    run('vary subtle', () => mj.vary({ jobId: id, index: 0 })),
    run('pan right', () => mj.pan({ jobId: id, index: 0, direction: 'right' })),
    run('zoom out 1.5x', () => mj.zoomOut({ jobId: id, index: 0, factor: 1.5 })),
    run('edit', () => mj.edit({ jobId: id, index: 0, prompt: 'make the lighthouse blue' })),
  ])

  const draft = await run('draft', () => mj.generate('a paper crane on a desk', { draft: true }))
  await run('enhance', () => mj.enhance({ jobId: draft.id, index: 0 }))

  const video = await run('animate', () => mj.animate({ jobId: id, index: 0, motion: 'low', batchSize: 1 }))
  console.log('video url', getVideoUrl(video.id, 0))
  await run('extend video', () => mj.extendVideo({ jobId: video.id, index: 0, batchSize: 1 }))

  const frame = await mj.downloadImage(getImageUrl(id, 1))
  const upload = await mj.uploadFile(frame, 'frame.jpeg')
  console.log('uploaded', upload.shortUrl)
  await run('video from upload', () =>
    mj.generateVideo('the clouds drift slowly', { startingFrame: upload.shortUrl, loop: true, batchSize: 1 }),
  )

  console.log('ALL METHODS WORK')
} finally {
  await mj.close()
}
