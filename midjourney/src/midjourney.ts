/**
 * Midjourney SDK — controls midjourney.com through the user's browser via Playwriter.
 *
 * Requires:
 * 1. Chrome with the Playwriter extension installed and enabled
 * 2. The Playwriter relay server running (starts automatically or via `playwriter serve`)
 * 3. The user logged into midjourney.com in Chrome
 *
 * All API calls happen inside page.evaluate() so the browser's session cookies
 * are used automatically. No tokens or API keys needed.
 */

import { chromium, type Browser, type Page } from '@xmorse/playwright-core'
import type {
  AnimateOptions,
  EditOptions,
  ExtendVideoOptions,
  MidjourneyJob,
  MidjourneySearchOptions,
  SubmitJobResult,
  SubmitJobsResponse,
  JobStatus,
  UploadFileResponse,
  StorageFile,
  GenerateOptions,
  GenerateVideoOptions,
  OutpaintOperation,
  JobImage,
  OutpaintOptions,
  PromptFlag,
  RerunOptions,
  SubmitOptions,
  UpscaleOptions,
  UpscaleImageOptions,
  UpscaleImageResult,
  UpscaleType,
  PanOptions,
  ReframeOptions,
  VaryOptions,
  VideoOptions,
  ZoomOutOptions,
} from './types.ts'
import {
  defaultUpscaleType,
  filterByAspectRatio,
  frameAspectRatio,
  getImageUrl,
  jobModelVersion,
  joinPrompt,
  legacyZoomFactor,
  midjourneyFrameSize,
  outpaintGeometry,
  PAN_DIRECTION_MAP,
  splitPrompt,
  videoResolutionForSize,
} from './types.ts'

export class MidjourneySoftbanError extends Error {
  constructor(public jobId: string) {
    super(`Midjourney softbanned the prompt (job ${jobId}). The prompt may violate content policy.`)
    this.name = 'MidjourneySoftbanError'
  }
}

export class MidjourneyNotLoggedInError extends Error {
  constructor(
    public status?: number,
    public responseBody?: string,
  ) {
    const detail = responseBody ? `: ${responseBody}` : ''
    super(
      `Not logged in to Midjourney (${status ?? 'unknown'}${detail}). Open https://www.midjourney.com in Chrome and log in, then enable the Playwriter extension on that tab.`,
    )
    this.name = 'MidjourneyNotLoggedInError'
  }
}

export class MidjourneyConnectionError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'MidjourneyConnectionError'
  }
}

const MIDJOURNEY_ORIGIN = 'https://www.midjourney.com'

/** Extract the first successful job from a submit response, checking for failures and softbans. */
function firstSubmittedJob(response: SubmitJobsResponse, label: string): SubmitJobResult {
  if (response.failure.length) {
    throw new Error(`Midjourney ${label} failed: ${JSON.stringify(response.failure)}`)
  }
  const job = response.success[0]
  if (!job) {
    throw new Error(`Midjourney ${label} returned no jobs`)
  }
  if (job.softban) {
    throw new MidjourneySoftbanError(job.job_id)
  }
  return job
}

type ParentJob = { job_id: string; image_num: number }

/** Request bodies of `/api/submit-jobs`, keyed by `t`. Captured from the website. */
type SubmitJobBody =
  | { t: 'imagine'; prompt: string }
  | { t: 'edit_diffusion'; prompt: string; editorPageRequest: true | null; parentJob: ParentJob | null; imageWasEdited: true | null }
  | { t: 'video'; videoType: string; stitch: null; newPrompt: string; parentJob: ParentJob | null; animateMode: 'auto' | 'manual' }
  | { t: 'upscale'; type: UpscaleType; id: string; index: number }
  | { t: 'vary'; strong: boolean; hd: boolean; id: string; index: number }
  | { t: 'reroll'; newPrompt: string | null; id: string }
  | { t: 'thinking'; id: string; index: number }
  | { t: 'enhance'; hd: boolean; id: string; index: number }
  | { t: 'pan'; newPrompt: string; direction: number; fraction: number; stitch: true; id: string; index: number }
  | { t: 'outpaint'; newPrompt: string; zoomFactor: number; id: string; index: number }
  | {
      t: 'uploaded'
      prompt: string
      frame: { width: number; height: number }
      image: { x: number; y: number; width: number; height: number }
      imageUrl: string
    }

/** Lossless grid image URL. The website's editor uses it as the `--edit` reference. */
function pngUrl({ jobId, index }: JobImage): string {
  return `https://cdn.midjourney.com/${jobId}/0_${index}.png`
}

/** `--v 9`, or `--niji 7` for niji versions. */
function versionFlag(version: string): PromptFlag {
  return version.startsWith('niji ') ? { name: 'niji', args: version.slice(5) } : { name: 'v', args: version }
}

/** Version the website edits a job with (h8 in the bundle): v9 and older jobs edit on v8.2. */
function editVersion(jobVersion: string | null): string {
  return jobVersion === '8.1' || jobVersion === 'niji 8' ? jobVersion : '8.2'
}

/** v8 and v9 jobs pan and zoom through the editor instead of legacy `t: "pan"` jobs. */
function isEditorJob(job: JobStatus): boolean {
  const version = jobModelVersion(job.job_type)
  return version === '9' || version === '8.2' || version === '8.1' || version === 'niji 8'
}

// flags the website clears from the parent prompt before a v8/v9 pan or zoom (Pje + c7t + HQ)
const OUTPAINT_DROPPED_FLAGS = new Set([
  'ar', 'aspect', 'v', 'version', 'niji', 'seed', 'sameseed', 'bs', 'stop', 'q', 'quality', 'tile', 'draft',
  'av', 'hd', 'sd', 'preview', 'thinking', 'dref', 'dw', 'edit', 'ev', 'exp',
])

function videoFlags(options: VideoOptions): PromptFlag[] {
  const flags: PromptFlag[] = []
  if (options.motion) flags.push({ name: 'motion', args: options.motion })
  if (options.raw) flags.push({ name: 'raw', args: '' })
  if (options.batchSize != null && options.batchSize !== 4) flags.push({ name: 'bs', args: String(options.batchSize) })
  flags.push({ name: 'video', args: '1' })
  return flags
}

/** `vid_1.1_i2v_480`, or `vid_1.1_i2v_start_end_720` when the video has an end frame or loops. */
function videoTypeFor(input: { resolution?: '480p' | '720p'; startEnd: boolean }): string {
  const resolution = input.resolution === '720p' ? '720' : '480'
  return input.startEnd ? `vid_1.1_i2v_start_end_${resolution}` : `vid_1.1_i2v_${resolution}`
}

type ApiResult =
  | { ok: false; error: 'not_logged_in'; status: number; body?: string }
  | { ok: false; error: 'request_failed'; status: number; statusText: string; body?: string }
  | { ok: true; data: unknown }

export interface MidjourneyOptions {
  /**
   * Playwriter relay server port. Default: 19988
   */
  port?: number
  /**
   * Playwriter relay server host. Default: '127.0.0.1'
   */
  host?: string
}

export class Midjourney {
  private browser: Browser | null = null
  private page: Page | null = null
  private userId: string | null = null
  private port: number
  private host: string

  constructor(options: MidjourneyOptions = {}) {
    this.port = options.port ?? 19988
    this.host = options.host ?? '127.0.0.1'
  }

  /**
   * Connects to Chrome via Playwriter's CDP relay, finds or creates a
   * midjourney.com tab, and returns the Page handle.
   *
   * Idempotent: subsequent calls reuse the existing connection if still alive.
   */
  private async ensurePage(): Promise<Page> {
    if (this.page && !this.page.isClosed()) {
      return this.page
    }

    // Connect to the Playwriter relay. If not running, this will throw with a
    // clear connection-refused error. The user should start it with `playwriter serve`
    // or the CLI will auto-start it.
    try {
      const id = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}`
      const cdpUrl = `ws://${this.host}:${this.port}/cdp/${id}`
      this.browser = await chromium.connectOverCDP(cdpUrl)
    } catch (err) {
      throw new MidjourneyConnectionError(
        `Could not connect to Playwriter relay at ${this.host}:${this.port}. ` +
          'Make sure Chrome is open with the Playwriter extension enabled. ' +
          'Run `playwriter serve` or `playwriter session new` to start the relay.',
        { cause: err },
      )
    }

    const context = this.browser.contexts()[0]
    if (!context) {
      throw new MidjourneyConnectionError(
        'No browser context found. Make sure the Playwriter extension is enabled on at least one tab.',
      )
    }

    // Look for an existing midjourney.com tab
    const pages = context.pages()
    let mjPage = pages.find((p) => p.url().startsWith(MIDJOURNEY_ORIGIN))

    if (!mjPage) {
      // Create a new tab and navigate to Midjourney
      mjPage = await context.newPage()
      await mjPage.goto(MIDJOURNEY_ORIGIN, { waitUntil: 'domcontentloaded' })
    }

    this.page = mjPage
    return mjPage
  }

  // -----------------------------------------------------------------------
  // Private helpers
  // -----------------------------------------------------------------------

  /**
   * Execute a GET or POST fetch inside the browser and handle auth errors.
   * All Midjourney API calls go through this so error handling is consistent.
   */
  private async apiFetch(
    path: string,
    options: { method?: string; body?: unknown } = {},
  ): Promise<unknown> {
    const page = await this.ensurePage()
    const method = options.method ?? 'GET'
    const bodyStr = options.body != null ? JSON.stringify(options.body) : undefined

    const result: ApiResult = await page.evaluate(
      async ({ path, method, bodyStr }) => {
        const fetchOpts: RequestInit = {
          method,
          credentials: 'include',
          headers: {
            'x-csrf-protection': '1',
            ...(bodyStr ? { 'content-type': 'application/json' } : {}),
          },
        }
        if (bodyStr) fetchOpts.body = bodyStr

        const res = await fetch(path, fetchOpts)

        const body = !res.ok ? await res.text().catch(() => '') : undefined

        if (res.status === 401 || res.status === 403) {
          return { ok: false as const, error: 'not_logged_in' as const, status: res.status, body }
        }

        if (!res.ok) {
          return {
            ok: false as const,
            error: 'request_failed' as const,
            status: res.status,
            statusText: res.statusText,
            body,
          }
        }

        const data = await res.json()
        return { ok: true as const, data }
      },
      { path, method, bodyStr },
    )

    if (!result.ok) {
      if (result.error === 'not_logged_in') {
        throw new MidjourneyNotLoggedInError(result.status, result.body)
      }
      const detail = result.body ? `: ${result.body}` : ''
      throw new Error(`Midjourney API error ${result.status} ${result.statusText}${detail}`)
    }

    return result.data
  }

  /**
   * Resolves the logged-in user's ID from the page cookies / local storage.
   * The user ID is needed for the singleplayer channel prefix.
   */
  async getUserId(): Promise<string> {
    if (this.userId) return this.userId

    const page = await this.ensurePage()
    const uid: string | null = await page.evaluate(() => {
      // Midjourney stores user_id in a cookie or in the app's JS state.
      // The channelId format is "singleplayer_{userId}".
      // We can extract it from the __user cookie or from the page's fetch interceptor.
      const match = document.cookie.match(/__user=([^;]+)/)
      if (match) return match[1]
      // Fallback: check local storage
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)!
        if (key.includes('user')) {
          try {
            const val = JSON.parse(localStorage.getItem(key)!)
            if (val?.user_id) return val.user_id
          } catch {}
        }
      }
      return null
    })

    if (!uid) {
      // Last resort: call the user-account endpoint
      const account = (await this.apiFetch('/api/user-account')) as {
        user?: { mjId?: string; user_id?: string; id?: string }
        user_id?: string
        id?: string
      }
      const resolvedId = account.user?.mjId || account.user?.user_id || account.user?.id || account.user_id || account.id
      if (!resolvedId) {
        throw new MidjourneyNotLoggedInError()
      }
      this.userId = resolvedId
      return resolvedId
    }

    this.userId = uid
    return uid
  }

  // -----------------------------------------------------------------------
  // Public methods
  // -----------------------------------------------------------------------

  /**
   * Search the Midjourney explore feed with a text prompt.
   * Uses the same vector search endpoint as the website's explore page.
   *
   * Returns an array of jobs (typically 49 per page).
   */
  async search(prompt: string, options: MidjourneySearchOptions = {}): Promise<MidjourneyJob[]> {
    const pageNum = options.page ?? 1
    const data = await this.apiFetch(
      `/api/explore-vector-search?prompt=${encodeURIComponent(prompt)}&page=${pageNum}&_ql=explore`,
    )
    let jobs = data as MidjourneyJob[]

    if (options.aspectRatio) {
      jobs = filterByAspectRatio({ jobs, aspectRatio: options.aspectRatio, tolerance: options.aspectRatioTolerance })
    }

    return jobs
  }

  /**
   * Send one job to `/api/submit-jobs`. Every job type shares the speed
   * mode, channel and metadata fields; `body` holds the `t` field and the
   * type-specific fields.
   */
  private async submit(input: {
    body: SubmitJobBody
    label: string
    options?: SubmitOptions
    metadata?: Record<string, number | null>
  }): Promise<SubmitJobResult> {
    const userId = await this.getUserId()
    const response = (await this.apiFetch('/api/submit-jobs', {
      method: 'POST',
      body: {
        f: { mode: input.options?.mode ?? 'fast', private: input.options?.private ?? false },
        channelId: `singleplayer_${userId}`,
        metadata: {
          isMobile: null,
          imagePrompts: null,
          imageReferences: null,
          characterReferences: null,
          depthReferences: null,
          lightboxOpen: null,
          ...input.metadata,
        },
        ...input.body,
      },
    })) as SubmitJobsResponse
    return firstSubmittedJob(response, input.label)
  }

  /**
   * Generate images from a text prompt.
   *
   * Submits a job that produces a 4-image grid (24 for a v9 draft). Uses
   * v9 unless `version` is set. Use `waitForJob(result.job_id)` to poll until
   * completion, then `getImageUrl(result.job_id, gridIndex)` for each image.
   *
   * Image prompt URLs, style refs, character refs and edit refs accept any
   * publicly accessible URL. Midjourney's server fetches them, so the URL must
   * not block non-browser user agents. For reliability, upload first with
   * `uploadFile()` and use the returned `shortUrl`.
   *
   * With `editRef` the prompt is an edit instruction for those images and the
   * job is an `edit_diffusion` job, like the website's Edit page.
   *
   * @example
   * ```ts
   * const result = await mj.generate('a sunset over mountains', { aspectRatio: '16:9', hd: true })
   * await mj.waitForJob(result.job_id)
   * const url = getImageUrl(result.job_id, 0)
   * ```
   */
  async generate(prompt: string, options: GenerateOptions = {}): Promise<SubmitJobResult> {
    // flags typed inside the prompt count too: an inline --v wins over the default, --oref needs v7
    const inline = splitPrompt(prompt)
    const inlineVersion = inline.flags.find((f) => f.name === 'v' || f.name === 'version' || f.name === 'niji')
    const hasInline = (name: string) => inline.flags.some((f) => f.name === name)
    const editing = Boolean(options.editRef?.length) || hasInline('edit')
    let version =
      options.version ??
      (inlineVersion?.name === 'niji' ? `niji ${inlineVersion.args}` : inlineVersion?.args.replace(/\.0$/, '')) ??
      (options.characterRef?.length || hasInline('oref') ? '7' : '9')
    // the website runs v9 edits on v8.2 (lTr in the bundle)
    if (editing && version === '9') version = '8.2'

    const flags = inline.flags.filter((f) => f.name !== 'v' && f.name !== 'version' && f.name !== 'niji')
    if (options.aspectRatio) flags.push({ name: 'ar', args: options.aspectRatio })
    if (options.stylize != null) flags.push({ name: 's', args: String(options.stylize) })
    if (options.weird != null) flags.push({ name: 'w', args: String(options.weird) })
    if (options.seed != null) flags.push({ name: 'seed', args: String(options.seed) })
    if (options.chaos != null) flags.push({ name: 'chaos', args: String(options.chaos) })
    if (options.quality != null) flags.push({ name: 'q', args: String(options.quality) })
    if (options.raw) flags.push({ name: 'raw', args: '' })
    if (options.hd) flags.push({ name: 'hd', args: '' })
    if (options.draft) flags.push({ name: 'draft', args: '' })
    if (options.thinking) flags.push({ name: 'thinking', args: '' })
    if (options.no) flags.push({ name: 'no', args: options.no })
    if (options.imageWeight != null) flags.push({ name: 'iw', args: String(options.imageWeight) })
    if (options.styleRef?.length) flags.push({ name: 'sref', args: options.styleRef.join(' ') })
    if (options.styleWeight != null) flags.push({ name: 'sw', args: String(options.styleWeight) })
    if (options.characterRef?.length) flags.push({ name: 'oref', args: options.characterRef.join(' ') })
    if (options.personalize) {
      const codes = options.personalize === true ? [] : [options.personalize].flat()
      flags.push({ name: 'p', args: codes.join(' ') })
    }
    if (options.editRef?.length) flags.push({ name: 'edit', args: options.editRef.join(' ') })
    flags.push(versionFlag(version))

    const text = options.imagePrompt ? `${options.imagePrompt} ${inline.text}` : inline.text
    const fullPrompt = joinPrompt(text, flags)
    const metadata = {
      imagePrompts: options.imagePrompt ? 1 : 0,
      imageReferences: options.styleRef?.length ?? 0,
      characterReferences: options.characterRef?.length ?? 0,
      depthReferences: 0,
    }

    if (editing) {
      return this.submit({
        body: { t: 'edit_diffusion', prompt: fullPrompt, editorPageRequest: null, parentJob: null, imageWasEdited: null },
        label: 'edit',
        options,
        metadata,
      })
    }
    return this.submit({ body: { t: 'imagine', prompt: fullPrompt }, label: 'generation', options, metadata })
  }

  /**
   * Generate a video from a starting frame image.
   *
   * Produces a 4-video grid (or `batchSize`). Provide `startingFrame` with
   * a public image URL (or upload first with `uploadFile()`). To animate a
   * Midjourney image you made, use `animate()` instead. Use `waitForJob()`,
   * then `getVideoUrl(job_id, gridIndex)` for the MP4 URL.
   *
   * Video generation takes 2-5 minutes. Pass a higher `timeout` to `waitForJob()`.
   *
   * @example
   * ```ts
   * const upload = await mj.uploadFile(imageBuffer, 'frame.png')
   * const result = await mj.generateVideo('gentle camera pan', { startingFrame: upload.shortUrl, loop: true })
   * await mj.waitForJob(result.job_id, { timeout: 600_000 })
   * const videoUrl = getVideoUrl(result.job_id, 0)
   * ```
   */
  async generateVideo(prompt: string, options: GenerateVideoOptions = {}): Promise<SubmitJobResult> {
    const flags: PromptFlag[] = []
    if (options.aspectRatio) flags.push({ name: 'ar', args: options.aspectRatio })
    flags.push(...videoFlags(options))
    const end = options.loop ? 'loop' : options.endingFrame
    if (end) flags.push({ name: 'end', args: end })

    const text = options.startingFrame ? `${options.startingFrame} ${prompt}` : prompt
    const hasFrames = Boolean(options.startingFrame || options.endingFrame)
    return this.submit({
      body: {
        t: 'video',
        videoType: videoTypeFor({ resolution: options.resolution, startEnd: Boolean(end) }),
        stitch: null,
        newPrompt: joinPrompt(text, flags),
        parentJob: null,
        animateMode: options.animateMode ?? (hasFrames ? 'manual' : 'auto'),
      },
      label: 'video generation',
      options,
    })
  }

  /**
   * Animate one image of a completed Midjourney image job (the website's
   * Animate button). Without `prompt`, Midjourney picks the motion from the
   * parent prompt.
   *
   * @example
   * ```ts
   * const video = await mj.animate({ jobId: job.job_id, index: 0, prompt: 'waves crash slowly', motion: 'low', loop: true })
   * await mj.waitForJob(video.job_id, { timeout: 600_000 })
   * ```
   */
  async animate(options: JobImage & AnimateOptions): Promise<SubmitJobResult> {
    const { jobId, index } = options
    const end = options.loop ? 'loop' : options.endingFrame
    const auto = !options.prompt && !end
    const flags: PromptFlag[] = []
    let text = options.prompt ?? ''
    if (auto) {
      const job = await this.getJob(jobId)
      text = splitPrompt(job.full_command).text
      flags.push({ name: 'ar', args: frameAspectRatio(job) })
    }
    flags.push(...videoFlags(options))
    if (end) flags.push({ name: 'end', args: end })

    return this.submit({
      body: {
        t: 'video',
        videoType: videoTypeFor({ resolution: options.resolution, startEnd: Boolean(end) }),
        stitch: null,
        newPrompt: joinPrompt(text, flags),
        parentJob: { job_id: jobId, image_num: index },
        animateMode: auto ? 'auto' : 'manual',
      },
      label: 'animate',
      options,
    })
  }

  /**
   * Extend a completed video by about 4 seconds. `index` picks which
   * video of the parent grid to extend. Keeps the parent's resolution.
   */
  async extendVideo(options: JobImage & ExtendVideoOptions): Promise<SubmitJobResult> {
    const { jobId, index } = options
    const job = await this.getJob(jobId)
    if (!job.job_type.startsWith('vid_')) throw new Error(`Job ${jobId} is not a video (${job.job_type})`)
    const text = options.prompt ?? splitPrompt(job.full_command).text
    return this.submit({
      body: {
        t: 'video',
        videoType: `vid_1.1_i2v_extend_${videoResolutionForSize(job.width, job.height)}`,
        stitch: null,
        newPrompt: joinPrompt(text, videoFlags(options)),
        parentJob: { job_id: jobId, image_num: index },
        animateMode: options.prompt ? 'manual' : 'auto',
      },
      label: 'video extend',
      options,
    })
  }

  /**
   * Upscale one image of a completed job. The upscaler defaults to the one
   * the website offers for the job: 4K for v9 and v8, 2x subtle for v7.
   * The result is one image at grid index 0.
   */
  async upscale(options: JobImage & UpscaleOptions): Promise<SubmitJobResult> {
    const { jobId, index } = options
    const type = options.type ?? defaultUpscaleType((await this.getJob(jobId)).job_type)
    return this.submit({ body: { t: 'upscale', type, id: jobId, index }, label: 'upscale', options })
  }

  /**
   * Upscale any image 2x, not only Midjourney generations.
   *
   * Midjourney can only upscale its own jobs, so this first registers the
   * image as an editor "uploaded" job (no erased area, so all 4 grid images
   * are the input unchanged), then upscales grid image 0 and downloads it.
   * The image is cover-fit to the v7 frame size for its aspect ratio, which
   * can crop a few pixels from one side. Only the v7 upscalers work here.
   *
   * @example
   * ```ts
   * const result = await mj.upscaleImage(fs.readFileSync('photo.jpg'))
   * fs.writeFileSync('photo-2x.jpg', result.image)
   * ```
   */
  async upscaleImage(image: Buffer, options: UpscaleImageOptions = {}): Promise<UpscaleImageResult> {
    const page = await this.ensurePage()
    const base64 = image.toString('base64')
    const timeout = options.timeout ?? 600_000

    const size: { width: number; height: number } = await page.evaluate(async (base64) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
      const bitmap = await createImageBitmap(new Blob([bytes]))
      return { width: bitmap.width, height: bitmap.height }
    }, base64)
    const frame = midjourneyFrameSize(size.width, size.height)
    const upload = await this.uploadInPage({
      source: { kind: 'bytes', base64, contentType: 'image/png' },
      filename: 'upscale-input.png',
      canvas: { frame },
    })

    const prompt = options.prompt?.trim() || 'highly detailed, sharp focus, high resolution'
    const uploadJob = await this.submit({
      body: {
        t: 'uploaded',
        prompt: `${prompt} --ar ${frameAspectRatio(frame)} --v 7`,
        frame,
        image: { x: 0, y: 0, ...frame },
        imageUrl: upload.shortUrl,
      },
      label: 'image upload',
      options,
      metadata: { imagePrompts: 0, imageReferences: 0, characterReferences: 0, depthReferences: 0 },
    })
    const uploadStatus = await this.waitForJob(uploadJob.job_id, { timeout })
    if (uploadStatus.current_status !== 'completed') {
      throw new Error(`Midjourney image upload job ${uploadJob.job_id} ended as ${uploadStatus.current_status}`)
    }

    const upscaleJob = await this.upscale({
      jobId: uploadJob.job_id,
      index: 0,
      type: options.type ?? 'v7_2x_subtle',
      mode: options.mode,
      private: options.private,
    })
    const upscaleStatus = await this.waitForJob(upscaleJob.job_id, { timeout })
    if (upscaleStatus.current_status !== 'completed') {
      throw new Error(`Midjourney upscale job ${upscaleJob.job_id} ended as ${upscaleStatus.current_status}`)
    }

    return {
      image: await this.downloadImage(getImageUrl(upscaleJob.job_id, 0)),
      width: upscaleStatus.width,
      height: upscaleStatus.height,
      uploadJobId: uploadJob.job_id,
      upscaleJobId: upscaleJob.job_id,
    }
  }

  /** Make a subtle (default) or strong variation of one grid image. Returns a new 4-image grid. */
  async vary(options: JobImage & VaryOptions): Promise<SubmitJobResult> {
    return this.submit({
      body: { t: 'vary', strong: options.strong ?? false, hd: options.hd ?? false, id: options.jobId, index: options.index },
      label: 'vary',
      options,
    })
  }

  /** Run a job's prompt again (the website's Rerun), optionally with a new prompt. */
  async rerun(options: { jobId: string } & RerunOptions): Promise<SubmitJobResult> {
    return this.submit({ body: { t: 'reroll', newPrompt: options.prompt ?? null, id: options.jobId }, label: 'rerun', options })
  }

  /** Rerun one grid image in thinking mode (the website's "Rerun (Thinking)", v9). */
  async rerunThinking(options: JobImage & SubmitOptions): Promise<SubmitJobResult> {
    return this.submit({ body: { t: 'thinking', id: options.jobId, index: options.index }, label: 'thinking rerun', options })
  }

  /** Render one image of a draft job at full quality (the website's Enhance). */
  async enhance(options: JobImage & SubmitOptions): Promise<SubmitJobResult> {
    const { jobId, index } = options
    const version = jobModelVersion((await this.getJob(jobId)).job_type)
    // the website sends hd only for v8.1 and v8.2 enhances (Cje in the bundle)
    const hd = version === '8.1' || version === '8.2'
    return this.submit({ body: { t: 'enhance', hd, id: jobId, index }, label: 'enhance', options })
  }

  /**
   * Edit one grid image with a text instruction, like the website's
   * "Describe changes to make" box. Runs as an `edit_diffusion` job on v8.2
   * (v8.1 or niji 8 for those parents) and returns a new 4-image grid.
   *
   * @example
   * ```ts
   * const edited = await mj.edit({ jobId: job.job_id, index: 0, prompt: 'make the lighthouse blue' })
   * ```
   */
  async edit(options: JobImage & EditOptions): Promise<SubmitJobResult> {
    const { jobId, index } = options
    const job = await this.getJob(jobId)
    const flags: PromptFlag[] = [
      { name: 'ar', args: frameAspectRatio(job) },
      { name: 'edit', args: pngUrl({ jobId, index }) },
    ]
    if (options.hd) flags.push({ name: 'hd', args: '' })
    flags.push(versionFlag(editVersion(jobModelVersion(job.job_type))))
    return this.submit({
      body: {
        t: 'edit_diffusion',
        prompt: joinPrompt(options.prompt, flags),
        editorPageRequest: true,
        parentJob: { job_id: jobId, image_num: index },
        imageWasEdited: null,
      },
      label: 'edit',
      options,
      metadata: { imagePrompts: 0, imageReferences: 0, characterReferences: 0, depthReferences: 0 },
    })
  }

  /**
   * Pan (outpaint) one grid image in a direction.
   *
   * v8 and v9 jobs pan like the website's editor: the image is drawn on a
   * bigger transparent canvas, uploaded, and sent as an `edit_diffusion` job.
   * Older jobs use the legacy `t: "pan"` job.
   */
  async pan(options: JobImage & PanOptions): Promise<SubmitJobResult> {
    const { jobId, index, direction } = options
    const fraction = options.fraction ?? 0.5
    const job = await this.getJob(jobId)
    if (isEditorJob(job)) {
      return this.outpaintWithEditor({ job, index, operation: { kind: 'pan', direction, fraction }, options })
    }
    return this.submit({
      body: {
        t: 'pan',
        newPrompt: options.newPrompt ?? job.full_command,
        direction: PAN_DIRECTION_MAP[direction],
        fraction,
        stitch: true,
        id: jobId,
        index,
      },
      label: 'pan',
      options,
    })
  }

  /** Zoom out of one grid image. v8 and v9 jobs use the editor, like `pan()`. */
  async zoomOut(options: JobImage & ZoomOutOptions): Promise<SubmitJobResult> {
    const { jobId, index } = options
    const factor = options.factor ?? 1.5
    if (!(factor > 1 && factor <= 2)) throw new Error(`Zoom factor must be in (1, 2], got ${factor}`)
    const job = await this.getJob(jobId)
    if (isEditorJob(job)) {
      return this.outpaintWithEditor({ job, index, operation: { kind: 'zoom', factor }, options })
    }
    return this.submit({
      body: {
        t: 'outpaint',
        newPrompt: options.newPrompt ?? job.full_command,
        zoomFactor: legacyZoomFactor(factor),
        id: jobId,
        index,
      },
      label: 'zoom out',
      options,
    })
  }

  /**
   * Change one grid image's aspect ratio (the website's Reframe). The image
   * keeps its shape and Midjourney fills the new area. v8 and v9 jobs use the
   * editor like `pan()`; older jobs use the legacy aspect ratio change.
   *
   * @example
   * ```ts
   * const wide = await mj.reframe({ jobId: job.job_id, index: 0, aspectRatio: '16:9' })
   * ```
   */
  async reframe(options: JobImage & ReframeOptions): Promise<SubmitJobResult> {
    const { jobId, index, aspectRatio } = options
    const job = await this.getJob(jobId)
    if (isEditorJob(job)) {
      const operation = { kind: 'reframe' as const, aspectRatio, align: options.align ?? 'center' }
      return this.outpaintWithEditor({ job, index, operation, options })
    }
    const parsed = splitPrompt(options.newPrompt ?? job.full_command)
    const flags = parsed.flags.filter((f) => f.name !== 'ar' && f.name !== 'aspect')
    flags.push({ name: 'ar', args: aspectRatio })
    return this.submit({
      body: { t: 'outpaint', newPrompt: joinPrompt(parsed.text, flags), zoomFactor: 100, id: jobId, index },
      label: 'reframe',
      options,
    })
  }

  /** v8/v9 pan, zoom and reframe: compose the image on a bigger transparent canvas, upload it, edit it. */
  private async outpaintWithEditor(input: {
    job: JobStatus
    index: number
    operation: OutpaintOperation
    options: OutpaintOptions
  }): Promise<SubmitJobResult> {
    const { job, index, operation, options } = input
    const geometry = outpaintGeometry({ imageWidth: job.width, imageHeight: job.height, operation, hd: options.hd })
    const upload = await this.uploadInPage({
      source: { kind: 'url', url: pngUrl({ jobId: job.id, index }) },
      filename: 'outpaint.png',
      canvas: geometry,
      editor: true,
    })

    const parsed = splitPrompt(options.newPrompt ?? job.full_command)
    const flags = parsed.flags.filter((f) => !OUTPAINT_DROPPED_FLAGS.has(f.name))
    flags.push({ name: 'ar', args: frameAspectRatio(geometry.frame) }, { name: 'edit', args: upload.shortUrl })
    if (options.hd) flags.push({ name: 'hd', args: '' })
    flags.push(versionFlag(editVersion(jobModelVersion(job.job_type))))
    const text = parsed.text || (operation.kind === 'zoom' ? 'zoom out' : 'extend the image')

    return this.submit({
      body: {
        t: 'edit_diffusion',
        prompt: joinPrompt(text, flags),
        editorPageRequest: true,
        parentJob: { job_id: job.id, image_num: index },
        imageWasEdited: true,
      },
      label: operation.kind === 'zoom' ? 'zoom out' : operation.kind,
      options,
      metadata: { imagePrompts: 0, imageReferences: 0, characterReferences: 0, depthReferences: 0 },
    })
  }

  /**
   * Download a cdn.midjourney.com file (image or video) through the page.
   * The CDN is behind Cloudflare bot protection, so a fetch from Node gets 403.
   */
  async downloadImage(url: string): Promise<Buffer> {
    const page = await this.ensurePage()
    const result: { ok: true; base64: string } | { ok: false; status: number } = await page.evaluate(async (url) => {
      const res = await fetch(url)
      if (!res.ok) return { ok: false as const, status: res.status }
      const bytes = new Uint8Array(await res.arrayBuffer())
      let binary = ''
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      }
      return { ok: true as const, base64: btoa(binary) }
    }, url)
    if (!result.ok) throw new Error(`Midjourney download failed ${result.status}: ${url}`)
    return Buffer.from(result.base64, 'base64')
  }

  /**
   * Upload an image file to Midjourney's storage.
   *
   * Returns `{ shortUrl, bucketPathname }`. The `shortUrl` (e.g. `https://s.mj.run/xxx`)
   * can be used as `imagePrompt`, `startingFrame`, `styleRef`, `characterRef`
   * or `editRef` in generation calls. The full CDN URL is
   * `https://cdn.midjourney.com/u/{bucketPathname}`.
   *
   * Uploading is only needed for local files or URLs Midjourney's server
   * cannot fetch. Any publicly accessible URL works directly in prompts.
   *
   * @param fileBuffer - Image file contents as a Buffer.
   * @param filename - Filename with extension. Extension determines MIME type:
   *   `.png` = `image/png`, `.webp` = `image/webp`, anything else = `image/jpeg`.
   */
  async uploadFile(fileBuffer: Buffer, filename: string): Promise<UploadFileResponse> {
    const contentType = filename.endsWith('.png')
      ? 'image/png'
      : filename.endsWith('.webp')
        ? 'image/webp'
        : 'image/jpeg'
    return this.uploadInPage({ source: { kind: 'bytes', base64: fileBuffer.toString('base64'), contentType }, filename })
  }

  /**
   * Upload an image from inside the page. `source` is bytes or a URL the page
   * can fetch (the Midjourney CDN). With `canvas`, the image is first drawn on
   * a canvas of `canvas.frame` size like the website's editor: at
   * `canvas.image` if given (the rest stays transparent), else cover-fit.
   */
  private async uploadInPage(input: {
    source: { kind: 'bytes'; base64: string; contentType: string } | { kind: 'url'; url: string }
    filename: string
    canvas?: { frame: { width: number; height: number }; image?: { x: number; y: number; width: number; height: number } }
    editor?: boolean
  }): Promise<UploadFileResponse> {
    const page = await this.ensurePage()

    const result: ApiResult = await page.evaluate(
      async ({ source, filename, canvas, editor }) => {
        let blob: Blob
        if (source.kind === 'url') {
          const res = await fetch(source.url)
          if (!res.ok) {
            return { ok: false as const, error: 'request_failed' as const, status: res.status, statusText: `fetching ${source.url}` }
          }
          blob = await res.blob()
        } else {
          blob = new Blob([Uint8Array.from(atob(source.base64), (c) => c.charCodeAt(0))], { type: source.contentType })
        }

        if (canvas) {
          const bitmap = await createImageBitmap(blob)
          const { frame } = canvas
          const offscreen = new OffscreenCanvas(frame.width, frame.height)
          const ctx = offscreen.getContext('2d')!
          if (canvas.image) {
            ctx.drawImage(bitmap, canvas.image.x, canvas.image.y, canvas.image.width, canvas.image.height)
          } else {
            const scale = Math.max(frame.width / bitmap.width, frame.height / bitmap.height)
            const w = bitmap.width * scale
            const h = bitmap.height * scale
            ctx.drawImage(bitmap, (frame.width - w) / 2, (frame.height - h) / 2, w, h)
          }
          blob = await offscreen.convertToBlob({ type: 'image/png' })
        }

        const formData = new FormData()
        formData.append('file', blob, filename)

        const res = await fetch(`/api/storage-upload-file${editor ? '?source=editor' : ''}`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'x-csrf-protection': '1' },
          body: formData,
        })

        const body = !res.ok ? await res.text().catch(() => '') : undefined

        if (res.status === 401 || res.status === 403) {
          return { ok: false as const, error: 'not_logged_in' as const, status: res.status, body }
        }

        if (!res.ok) {
          return {
            ok: false as const,
            error: 'request_failed' as const,
            status: res.status,
            statusText: res.statusText,
            body,
          }
        }

        return { ok: true as const, data: await res.json() }
      },
      input,
    )

    if (!result.ok) {
      if (result.error === 'not_logged_in') throw new MidjourneyNotLoggedInError(result.status, result.body)
      const detail = result.body ? `: ${result.body}` : ''
      throw new Error(`Upload failed ${result.status} ${result.statusText}${detail}`)
    }

    return result.data as UploadFileResponse
  }

  /** Status of one job. Throws when Midjourney does not know the job. */
  async getJob(jobId: string): Promise<JobStatus> {
    const [job] = await this.getJobStatus([jobId])
    if (!job) throw new Error(`Job ${jobId} not found`)
    return job
  }

  /**
   * Get the status of one or more jobs.
   *
   * POST /api/job-status with `{ jobIds: [...] }`.
   */
  async getJobStatus(jobIds: string[]): Promise<JobStatus[]> {
    return (await this.apiFetch('/api/job-status', {
      method: 'POST',
      // the site rejects job-status requests without _frontend_source (400 Invalid request)
      body: { jobIds, _frontend_source: 'useJobSubmitter_fetchJobStatus' },
    })) as JobStatus[]
  }

  /**
   * Poll for a job until it reaches a terminal status (completed/failed/cancelled).
   *
   * @param jobId - The job to wait for.
   * @param options.pollInterval - Milliseconds between polls. Default: 3000 (3s).
   * @param options.timeout - Max milliseconds to wait. Default: 300000 (5min).
   */
  async waitForJob(
    jobId: string,
    options: { pollInterval?: number; timeout?: number } = {},
  ): Promise<JobStatus> {
    const pollInterval = options.pollInterval ?? 3000
    const timeout = options.timeout ?? 300_000
    const start = Date.now()

    while (true) {
      // job-status sometimes returns [] for a job that is queued or running, so keep polling
      const [status] = await this.getJobStatus([jobId])
      const current = status?.current_status
      if (status && (current === 'completed' || current === 'failed' || current === 'cancelled')) {
        return status
      }

      if (Date.now() - start > timeout) {
        throw new Error(`Timed out waiting for job ${jobId} after ${timeout}ms (last status: ${current ?? 'not found'})`)
      }

      await new Promise((resolve) => setTimeout(resolve, pollInterval))
    }
  }

  /**
   * List the user's uploaded storage files.
   *
   * GET /api/storage — returns all uploaded images.
   */
  async getStorage(): Promise<StorageFile[]> {
    return (await this.apiFetch('/api/storage')) as StorageFile[]
  }

  /**
   * Disconnect from Chrome. Does NOT close the browser or any tabs,
   * only drops the CDP connection.
   */
  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close()
      this.browser = null
      this.page = null
    }
  }
}
