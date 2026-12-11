/**
 * Type definitions for Midjourney API responses.
 * Reverse-engineered from midjourney.com network traffic.
 */

export interface MidjourneyPrompt {
  /** Negative prompt terms */
  no: string[]
  /** Reference image URLs */
  images: string[]
  stop: number | null
  chaos: number | null
  /** Aspect ratio */
  ar: { w: number; h: number } | null
  seed: number | null
  speed: string | null
  visibility: string | null
  batchSize: number | null
  exp: string | null
  /** Standard definition mode */
  sd: boolean
  /** Decoded prompt segments with weights */
  decodedPrompt: { content: string; weight: number }[]
  params: unknown | null
  /** Model version (e.g. "8.1", "7", "6.1") */
  version: string
  quality: number | null
  tile: boolean
  styleRaw: boolean
  styleRef: { content: string; weight: number }[]
  personalize: { content: string; weight: number }[]
  /** Personalization version */
  pv: string | null
  /** Style version */
  sv: string | null
  /** Style weight */
  sw: number | null
  depthRef: { content: string; weight: number }[]
  /** Depth weight */
  dw: number | null
  stylize: number | null
  weird: number | null
  imageWeight: number | null
  video: boolean
  draft: boolean
  /** HD generation */
  hd: boolean
  preview: boolean
  /** Aspect version */
  av: string | null
}

export interface MidjourneyJobItem {
  filtered: boolean
  liked_by_user: boolean
  actions: Record<string, unknown>
  server_filtered: boolean
}

export interface MidjourneyJob {
  isFeedJob: boolean
  /** UUID of the generation job */
  id: string
  /** e.g. "v8-1_hd_diffusion", "v7_diffusion" */
  job_type: string
  event_type: string
  /** Unix millisecond timestamp */
  enqueue_time: number
  parent_grid: string | null
  parent_id: string | null
  width: number
  height: number
  username_v2: string
  display_name: string
  /** UUID of the creator */
  user_id: string
  prompt: MidjourneyPrompt
  published: boolean
  /** Grid items (typically 4 per generation) */
  items: MidjourneyJobItem[]
  owner_profile: unknown | null
  type: 'image' | 'video'
  video_segments: unknown | null
}

export interface MidjourneySearchOptions {
  /** Page number, 1-indexed. Default: 1 */
  page?: number
  /**
   * Filter results by aspect ratio tolerance. Only jobs whose width/height
   * ratio is within this tolerance of the target ratio are returned.
   * Format: "16:9", "1:1", "2:3", etc.
   */
  aspectRatio?: string
  /**
   * How close a job's aspect ratio must be to the target to pass the filter.
   * Default: 0.1 (10% tolerance). Lower values are stricter.
   */
  aspectRatioTolerance?: number
}

// ---------------------------------------------------------------------------
// Submit-jobs request/response types (reverse-engineered from /api/submit-jobs)
// ---------------------------------------------------------------------------

/** Response item from /api/submit-jobs for a successfully submitted job. */
export interface SubmitJobResult {
  job_id: string
  prompt: string
  is_queued: boolean
  softban: boolean
  event_type: string
  job_type: string
  flags: { mode: string; visibility: string }
  meta: {
    height: number
    width: number
    batch_size: number
    parent_id: string | null
    parent_grid: number | null
  }
  optimisticJobIndex: number
  personalization_codes: { code: string; type: string; user_id: string }[] | null
}

/** Full response from /api/submit-jobs. */
export interface SubmitJobsResponse {
  success: SubmitJobResult[]
  failure: unknown[]
}

/** Job status returned by POST /api/job-status. */
export interface JobStatus {
  id: string
  job_type: string
  event_type: string
  full_command: string
  enqueue_time: string
  width: number
  height: number
  batch_size: number
  published: boolean
  liked_by_user: boolean
  user_id: string
  current_status: 'completed' | 'running' | 'queued' | 'failed' | 'cancelled' | string
  /** Frame counts for video jobs, null for images. */
  video_segments: number[] | null
  display_name: string
  username_v2: string
  parent_grid: number | null
  parent_id: string | null
}

/** Response from POST /api/storage-upload-file. */
export interface UploadFileResponse {
  shortUrl: string
  bucketPathname: string
}

/** An uploaded file from GET /api/storage. */
export interface StorageFile {
  state: string
  bucketPathname: string
  shortUrl: string | null
  timeCreated: number
  hidden: boolean
  cleanedContentType: string
  optimisticId?: string
}

// ---------------------------------------------------------------------------
// Generation option types
// ---------------------------------------------------------------------------

/** One image of a job's grid: the target of upscale, vary, edit, pan, zoom and animate. */
export interface JobImage {
  jobId: string
  /** Grid index: 0-3, or 0-23 for a v9 draft. */
  index: number
}

/** Fields shared by every `/api/submit-jobs` call. */
export interface SubmitOptions {
  /**
   * Generation speed mode. `"fast"` uses GPU-hours from your plan,
   * `"relax"` is unlimited but queued (Standard+ plans), `"turbo"`
   * is fastest but costs 2x fast hours. The site sends `"fast"` instead of
   * `"turbo"` for v8 and v9. Default: `"fast"`.
   */
  mode?: 'fast' | 'relax' | 'turbo'
  /** If true, the generation is only visible to you. Requires Pro plan. */
  private?: boolean
}

export interface GenerateOptions extends SubmitOptions {
  /**
   * Model version (`--v`). Default: `"9"`, the latest model and the site
   * default. `"7"` is used when `characterRef` is set, because `--oref` only
   * works in v7. Others: `"8.2"`, `"8.1"`, `"6.1"`, `"niji 7"`.
   */
  version?: string
  /**
   * Aspect ratio as `"W:H"`. Common values: `"1:1"` (square),
   * `"16:9"` (widescreen), `"9:16"` (portrait/vertical),
   * `"4:3"`, `"3:2"`, `"2:3"`, `"4:5"`, `"5:4"`, `"21:9"` (ultrawide).
   * Midjourney accepts any integer ratio.
   */
  aspectRatio?: string
  /**
   * Image prompt URL. The image influences the composition and content of
   * the generation. Can be any publicly accessible URL; does not need to be
   * on Midjourney's CDN. Midjourney's server fetches the URL, so it must
   * not block non-browser user agents (e.g. Wikipedia returns 403).
   * For guaranteed reliability, upload first with `uploadFile()`.
   */
  imagePrompt?: string
  /**
   * Style reference URLs (`--sref`). Midjourney copies the visual style
   * (colors, texture, mood) from these images. Any public URL works.
   * Multiple URLs can be provided; they blend together.
   */
  styleRef?: string[]
  /**
   * Character reference URLs (`--oref`). Maintains consistent character
   * appearance across generations. Provide an image of the character you
   * want to keep consistent. Any public URL works. Only v7 supports it.
   */
  characterRef?: string[]
  /**
   * Edit reference URLs (`--edit`, max 4). The prompt becomes an edit
   * instruction for these images ("make the sky red"). Submitted as an
   * `edit_diffusion` job; v9 edits run on v8.2, like the website.
   */
  editRef?: string[]
  /** HD mode (`--hd`): v8 and v9 render at a 2048 base resolution. */
  hd?: boolean
  /**
   * Draft mode (`--draft`): fast low-res previews. v9 drafts return 24
   * images at 512px (grid index 0-23). Use `enhance()` on a draft to render it in full.
   */
  draft?: boolean
  /** Thinking mode (`--thinking`, v9 and v8.2): the model reasons about the prompt first. */
  thinking?: boolean
  /** Raw style (`--raw`): less Midjourney beautification, more literal. */
  raw?: boolean
  /** Quality (`--q`). Range 0.25-5. */
  quality?: number
  /** Negative prompt (`--no`), e.g. `"text, watermark"`. */
  no?: string
  /** Image prompt weight (`--iw`) for `imagePrompt`. */
  imageWeight?: number
  /** Style reference weight (`--sw`, 0-1000) for `styleRef`. */
  styleWeight?: number
  /**
   * Personalization (`--p`). `true` uses your default profile, a string
   * or array uses profile or moodboard codes.
   */
  personalize?: boolean | string | string[]
  /**
   * Stylization amount (`--s`). Controls how strongly MJ applies its own
   * artistic style. Range: 0-1000. Default: 100. Lower values are more
   * literal to the prompt, higher values are more artistic.
   */
  stylize?: number
  /**
   * Weirdness (`--w`). Introduces unexpected, experimental qualities.
   * Range: 0-3000. Default: 0. Higher values produce stranger results.
   */
  weird?: number
  /** Seed for reproducible results. Same seed + same prompt = similar output. */
  seed?: number
  /**
   * Chaos (`--chaos`). Controls variation between the 4 grid images.
   * Range: 0-100. Default: 0. Higher values produce more diverse grids.
   */
  chaos?: number
}

/** Video flags shared by `generateVideo()`, `animate()` and `extendVideo()`. */
export interface VideoOptions extends SubmitOptions {
  /** `--motion`: `"low"` for calm scenes, `"high"` for big camera and subject motion. */
  motion?: 'low' | 'high'
  /** `--raw`: follow the prompt more literally. */
  raw?: boolean
  /** Videos per job (`--bs`): 1, 2 or 4. Default: 4. */
  batchSize?: 1 | 2 | 4
  /**
   * Output resolution. `"720p"` (HD) costs more GPU time and cannot run in
   * relax mode. Default: `"480p"`. `extendVideo()` keeps the parent's resolution.
   */
  resolution?: '480p' | '720p'
}

export interface GenerateVideoOptions extends VideoOptions {
  /**
   * Image URL for the starting frame. This is the first frame of the video;
   * Midjourney animates from this image. Any public URL works, or upload
   * first with `uploadFile()` for guaranteed reliability.
   */
  startingFrame?: string
  /**
   * Image URL for the ending frame. Combined with `startingFrame`, MJ
   * creates a video that transitions from start to end. Any public URL
   * works. Mutually exclusive with `loop` (loop takes priority).
   */
  endingFrame?: string
  /**
   * `"manual"` = you provide starting/ending frames and MJ animates between
   * them. `"auto"` = MJ decides the motion from just the prompt text.
   * Default: `"manual"` when `startingFrame` or `endingFrame` is set,
   * `"auto"` when neither is provided.
   */
  animateMode?: 'manual' | 'auto'
  /**
   * If true, appends `--end loop` so the video loops seamlessly
   * (last frame connects back to first frame). Takes priority over
   * `endingFrame` if both are set.
   */
  loop?: boolean
  /** Aspect ratio as `"W:H"`. See {@link GenerateOptions.aspectRatio}. */
  aspectRatio?: string
}

export interface AnimateOptions extends VideoOptions {
  /**
   * Motion prompt ("waves crash slowly"). Omit to let Midjourney pick the
   * motion from the parent image prompt (`animateMode: "auto"`).
   */
  prompt?: string
  /** Image URL for the last frame. */
  endingFrame?: string
  /** Seamless loop (`--end loop`). Takes priority over `endingFrame`. */
  loop?: boolean
}

export interface ExtendVideoOptions extends Omit<VideoOptions, 'resolution'> {
  /** Motion prompt for the extension. Omit to reuse the parent prompt. */
  prompt?: string
}

/** Upscaler names accepted by `t: "upscale"` in `/api/submit-jobs`. */
export type UpscaleType =
  | 'v9_upscale_4x'
  | 'v8_upscale_4x'
  | 'v8r2_2x_subtle'
  | 'v8r2_2x_creative'
  | 'v8r1_2x_subtle'
  | 'v8r1_2x_creative'
  | 'v7_2x_subtle'
  | 'v7_2x_creative'
  | 'v6r1_2x_subtle'
  | 'v6r1_2x_creative'
  | 'v6_2x_subtle'
  | 'v6_2x_creative'

export interface UpscaleOptions extends SubmitOptions {
  /**
   * Upscaler. Default: picked from the parent job like the website:
   * v9 jobs get `"v9_upscale_4x"` (4K), v8 jobs `"v8_upscale_4x"`, v7 jobs
   * `"v7_2x_subtle"`. The 2x `*_creative` upscalers add new detail.
   */
  type?: UpscaleType
}

export interface VaryOptions extends SubmitOptions {
  /** Strong variation (bigger changes). Default: false (subtle). */
  strong?: boolean
  /** Render the variation in HD. Only v8 and v9 jobs support it. Default: false. */
  hd?: boolean
}

export interface RerunOptions extends SubmitOptions {
  /** New prompt for the rerun. Omit to reuse the parent prompt. */
  prompt?: string
}

export interface EditOptions extends SubmitOptions {
  /** Edit instruction, e.g. `"make the sky red"`. */
  prompt: string
  /** Render in HD (`--hd`). Default: false. */
  hd?: boolean
}

export interface UpscaleImageOptions extends UpscaleOptions {
  /**
   * Prompt stored with the uploaded image job. Midjourney rejects empty
   * prompts. Creative upscales follow it, subtle upscales mostly ignore it.
   */
  prompt?: string
  /** Max milliseconds to wait for each job. Default: 600000 (10 min). */
  timeout?: number
}

export interface UpscaleImageResult {
  image: Buffer
  width: number
  height: number
  /** Job that registered the uploaded image. */
  uploadJobId: string
  /** Upscale job. Its CDN URL is `getImageUrl(upscaleJobId, 0)`. */
  upscaleJobId: string
}

export interface OutpaintOptions extends SubmitOptions {
  /**
   * Prompt for the new area. Default: the parent prompt. For v8 and v9
   * jobs it is the edit prompt text; the SDK adds the `--ar`, `--edit` and `--v` flags.
   */
  newPrompt?: string
  /** v8 and v9 only: compose and render in HD. Default: false. */
  hd?: boolean
}

export interface PanOptions extends OutpaintOptions {
  direction: keyof typeof PAN_DIRECTION_MAP
  /**
   * How far to extend the image in the pan direction. Range: 0-1.
   * Default: 0.5 (extends by half the image dimension).
   */
  fraction?: number
}

export interface ReframeOptions extends OutpaintOptions {
  /** New aspect ratio as `"W:H"`, e.g. `"16:9"`. The image keeps its shape; Midjourney fills the new area. */
  aspectRatio: string
  /**
   * Where the image sits on the axis that grows. `"start"` is left or top,
   * `"end"` is right or bottom. Default: `"center"`. v8 and v9 jobs only.
   */
  align?: ReframeAlign
}

export interface ZoomOutOptions extends OutpaintOptions {
  /** How much bigger the new canvas is, above 1 and at most 2. The website offers 1.5 and 2. Default: 1.5. */
  factor?: number
}

/** Simplified search result stored in the JSON cache. */
export interface CachedSearchResult {
  /** CDN URL for the image */
  url: string
  /** The original prompt text */
  prompt: string
  width: number
  height: number
  /** Creator's display name */
  username: string
  /** Model version (e.g. "8.1") */
  version: string
  /** Original job ID */
  jobId: string
}

/** Convert a full MidjourneyJob to a simplified CachedSearchResult. */
export function simplifyJob(job: MidjourneyJob, gridIndex = 0): CachedSearchResult {
  return {
    url: getImageUrl(job, gridIndex),
    prompt: getPromptText(job),
    width: job.width,
    height: job.height,
    username: job.display_name,
    version: job.prompt.version,
    jobId: job.id,
  }
}

/** Parse an aspect ratio string like "16:9" into a numeric ratio. */
export function parseAspectRatio(ar: string): number | null {
  const parts = ar.split(':')
  if (parts.length !== 2) return null
  const w = Number(parts[0])
  const h = Number(parts[1])
  if (!w || !h) return null
  return w / h
}

/** Filter jobs by aspect ratio tolerance. */
export function filterByAspectRatio(options: {
  jobs: MidjourneyJob[]
  aspectRatio: string
  tolerance?: number
}): MidjourneyJob[] {
  const { jobs, aspectRatio, tolerance = 0.1 } = options
  const target = parseAspectRatio(aspectRatio)
  if (!target) return jobs
  return jobs.filter((job) => {
    const ratio = job.width / job.height
    return Math.abs(ratio - target) / target <= tolerance
  })
}

/**
 * Constructs the full-res CDN URL for a Midjourney job image.
 *
 * Accepts either a `MidjourneyJob` object or a plain job ID string.
 *
 * Midjourney CDN URL patterns (reverse-engineered from their website):
 *   Full-res:   `https://cdn.midjourney.com/<id>/0_N.jpeg`  (job detail page)
 *   Thumbnail:  `https://cdn.midjourney.com/<id>/0_N_384_N.webp` (~17KB, 384px wide)
 *   Full webp:  `https://cdn.midjourney.com/<id>/0_N.webp`  (full-res as webp)
 *   Lossless:   `https://cdn.midjourney.com/<id>/0_N.png`   (the editor uses this)
 *
 * N is the grid index (0-3 for a 4-image grid, 0-23 for a v9 draft).
 */
export function getImageUrl(jobOrId: MidjourneyJob | string, gridIndex = 0): string {
  const id = typeof jobOrId === 'string' ? jobOrId : jobOrId.id
  return `https://cdn.midjourney.com/${id}/0_${gridIndex}.jpeg`
}

/**
 * Constructs a smaller webp preview URL.
 *
 * Accepts either a `MidjourneyJob` object or a plain job ID string.
 *
 * Midjourney CDN supports these widths: 384, 640, 1024, 2048.
 * Default is 1024 (~76KB vs ~5MB for the original).
 */
export function getPreviewUrl(jobOrId: MidjourneyJob | string, gridIndex = 0, width = 1024): string {
  const id = typeof jobOrId === 'string' ? jobOrId : jobOrId.id
  return `https://cdn.midjourney.com/${id}/0_${gridIndex}_${width}_N.webp`
}

/**
 * Derives a smaller preview URL from a full-res CDN URL.
 * `/0_0.jpeg` or `/0_0.png` -> `/0_0_1024_N.webp`
 *
 * Supported widths: 384, 640, 1024, 2048.
 */
export function toPreviewUrl(fullUrl: string, width = 1024): string {
  return fullUrl.replace(/\/0_(\d+)\.(jpeg|png|webp)$/, `/0_$1_${width}_N.webp`)
}

/**
 * Extracts the full decoded prompt text from a job.
 */
export function getPromptText(job: MidjourneyJob): string {
  return job.prompt.decodedPrompt.map((s) => s.content).join(' ')
}

// ---------------------------------------------------------------------------
// Video CDN URL helpers
// ---------------------------------------------------------------------------

/**
 * Constructs the video CDN URL for a completed video job.
 *
 * Video URLs use a different path from images:
 *   `https://cdn.midjourney.com/video/{jobId}/{gridIndex}.mp4`
 */
export function getVideoUrl(jobId: string, gridIndex = 0): string {
  return `https://cdn.midjourney.com/video/${jobId}/${gridIndex}.mp4`
}

/**
 * Constructs a video thumbnail (last frame) URL.
 *
 * Pattern: `https://cdn.midjourney.com/video/{jobId}/{gridIndex}_640_N.webp?frame=last`
 */
export function getVideoThumbnailUrl(jobId: string, gridIndex = 0, width = 640): string {
  return `https://cdn.midjourney.com/video/${jobId}/${gridIndex}_${width}_N.webp?frame=last`
}

// ---------------------------------------------------------------------------
// Frame sizes and outpaint geometry (ports of the website's editor code)
// ---------------------------------------------------------------------------

type Size = { width: number; height: number }

function gcd(a: number, b: number): number {
  while (b !== 0) [a, b] = [b, a % b]
  return a
}

/**
 * Scale the short side of a W:H ratio to `base`, then pick the 16px grid
 * size under `maxMegapixels` closest in area and shape. Port of the bundle's
 * `VR` + `VD` helpers.
 */
function gridFrame(opts: { width: number; height: number; base: number; maxMegapixels: number }): Size {
  const divisor = gcd(opts.width, opts.height)
  const w = opts.width / divisor
  const h = opts.height / divisor
  const ratio = Math.max(w, h) / Math.min(w, h)
  const long = (Math.floor(opts.base * ratio) + 8) & ~15
  const target = w > h ? { width: long, height: opts.base } : { width: opts.base, height: long }

  const shape = target.height > target.width ? (a: number, b: number) => a / b : (a: number, b: number) => b / a
  const targetArea = target.width * target.height
  const targetShape = shape(target.width, target.height)
  const maxArea = opts.maxMegapixels * 1e6
  let best = { width: 1024, height: 1024 }
  let bestScore = Infinity
  for (let m = 1; m <= MAX_FRAME_SIDE / 16; m++) {
    for (let f = 1; f <= MAX_FRAME_SIDE / 16; f++) {
      const cw = m * 16
      const ch = f * 16
      const area = cw * ch
      if (area > maxArea) continue
      const score = Math.abs(area - targetArea) / 1e6 + Math.abs(shape(cw, ch) - targetShape) * 16
      if (score < bestScore) {
        bestScore = score
        best = { width: cw, height: ch }
      }
    }
  }
  return best
}

const MAX_FRAME_SIDE = 4096
const SD_FRAME = { base: 1024, maxMegapixels: 1.22 }
const HD_FRAME = { base: 2048, maxMegapixels: 4.88 }

/**
 * Frame size Midjourney v7 requires for an uploaded image with this aspect
 * ratio (the website's `qD`): scale the short side to 1024, then pick the
 * 16px grid size under 1.22 MP. `/api/submit-jobs` rejects any other frame
 * with "Invalid frame dimensions given for aspect ratio. Should be WxH".
 */
export function midjourneyFrameSize(width: number, height: number): Size {
  const best = gridFrame({ width, height, ...SD_FRAME })
  // the site maps these three near-4:3 results to one size
  const key = `${best.width}x${best.height}`
  if (key === '1328x912' || key === '1312x896' || key === '1328x896') return { width: 1312, height: 912 }
  return best
}

function isValidEditFrame({ width, height, hd }: Size & { hd: boolean }): boolean {
  const { base, maxMegapixels } = hd ? HD_FRAME : SD_FRAME
  const area = width * height
  return width % 16 === 0 && height % 16 === 0 && Math.max(width, height) <= MAX_FRAME_SIDE && area <= maxMegapixels * 1e6 && area >= base * base
}

/**
 * Canvas size for a v8/v9 editor image (the website's `Ehe`). Keeps the size
 * when it is already valid, otherwise snaps it to the nearest valid frame.
 */
export function editFrameSize({ width, height, hd = false }: Size & { hd?: boolean }): Size {
  const long = Math.max(width, height)
  const short = Math.min(width, height)
  if (short <= 0) throw new Error('Frame size must be positive')
  if (hd && long > short * 4) throw new Error('--hd supports aspect ratios up to 4:1')
  if (isValidEditFrame({ width, height, hd })) return { width, height }
  if (hd && isValidEditFrame({ width: width * 2, height: height * 2, hd })) return { width: width * 2, height: height * 2 }
  const { maxMegapixels } = hd ? HD_FRAME : SD_FRAME
  if (long * maxMegapixels * 1e6 > MAX_FRAME_SIDE * MAX_FRAME_SIDE * short) {
    const side = Math.max(16, Math.floor((MAX_FRAME_SIDE * short) / long / 16) * 16)
    return width >= height ? { width: MAX_FRAME_SIDE, height: side } : { width: side, height: MAX_FRAME_SIDE }
  }
  return gridFrame({ width, height, ...(hd ? HD_FRAME : SD_FRAME) })
}

export type OutpaintOperation =
  | { kind: 'pan'; direction: keyof typeof PAN_DIRECTION_MAP; fraction: number }
  | { kind: 'zoom'; factor: number }
  | { kind: 'reframe'; aspectRatio: string; align: ReframeAlign }

/** Where a reframed image sits in its new canvas, on the axis that grows. */
export type ReframeAlign = 'start' | 'center' | 'end'

/**
 * Where the website draws the source image on a bigger transparent canvas
 * before a v8/v9 pan or zoom (the bundle's `Sje`). The transparent area is
 * what Midjourney fills in.
 */
export function outpaintGeometry(opts: {
  imageWidth: number
  imageHeight: number
  operation: OutpaintOperation
  hd?: boolean
}): { frame: Size; image: Size & { x: number; y: number } } {
  const { imageWidth: w, imageHeight: h, operation: op } = opts
  if (op.kind === 'reframe') return reframeGeometry({ imageWidth: w, imageHeight: h, aspectRatio: op.aspectRatio, align: op.align, hd: opts.hd })
  let targetW = w
  let targetH = h
  if (op.kind === 'zoom') {
    if (!(op.factor > 1)) throw new Error('Zoom factor must be greater than 1')
    targetW = w * op.factor
    targetH = h * op.factor
  } else {
    if (!(op.fraction > 0)) throw new Error('Pan fraction must be greater than 0')
    if (op.direction === 'left' || op.direction === 'right') targetW = w * (1 + op.fraction)
    else targetH = h * (1 + op.fraction)
  }
  const frame = editFrameSize({ width: Math.round(targetW), height: Math.round(targetH), hd: opts.hd })
  const scale =
    op.kind === 'zoom'
      ? Math.min(frame.width / targetW, frame.height / targetH)
      : op.direction === 'left' || op.direction === 'right'
        ? frame.height / h
        : frame.width / w
  const width = Math.min(frame.width, Math.round(w * scale))
  const height = Math.min(frame.height, Math.round(h * scale))
  let x = Math.round((frame.width - width) / 2)
  let y = Math.round((frame.height - height) / 2)
  if (op.kind === 'pan') {
    if (op.direction === 'left') x = frame.width - width
    if (op.direction === 'right') x = 0
    if (op.direction === 'up') y = frame.height - height
    if (op.direction === 'down') y = 0
  }
  return { frame, image: { x, y, width, height } }
}

/**
 * Reframe: the canvas gets the new aspect ratio and the image keeps its size
 * ratio, fitted inside it. Like the website's ratio picker (y4e), the canvas
 * is the v7 frame for the ratio (`qD`), doubled by `editFrameSize()` in HD.
 */
function reframeGeometry(opts: { imageWidth: number; imageHeight: number; aspectRatio: string; align: ReframeAlign; hd?: boolean }) {
  const match = /^\s*(\d+)\s*:\s*(\d+)\s*$/.exec(opts.aspectRatio)
  if (!match || Number(match[1]) <= 0 || Number(match[2]) <= 0) throw new Error(`Invalid aspect ratio ${opts.aspectRatio}, expected W:H`)
  const frame = editFrameSize({ ...midjourneyFrameSize(Number(match[1]), Number(match[2])), hd: opts.hd })
  const scale = Math.min(frame.width / opts.imageWidth, frame.height / opts.imageHeight)
  const width = Math.min(frame.width, Math.round(opts.imageWidth * scale))
  const height = Math.min(frame.height, Math.round(opts.imageHeight * scale))
  const place = (free: number) => (opts.align === 'start' ? 0 : opts.align === 'end' ? free : Math.round(free / 2))
  return { frame, image: { x: place(frame.width - width), y: place(frame.height - height), width, height } }
}

/** Reduce a frame size to the `--ar W:H` value Midjourney expects for it. */
export function frameAspectRatio(frame: Size): string {
  const divisor = gcd(frame.width, frame.height)
  return `${frame.width / divisor}:${frame.height / divisor}`
}

/** Maps direction names to the numeric codes used by `t: "pan"` (the website's `eYr`). */
export const PAN_DIRECTION_MAP = {
  up: 2,
  right: 1,
  down: 0,
  left: 3,
} as const

/** `zoomFactor` field of a legacy `t: "outpaint"` zoom: 1.5x is 75, 2x is 50. */
export function legacyZoomFactor(factor: number): number {
  return Math.round(50 + (100 - (factor - 1) * 100) / 2)
}

/** Resolution tier of a video job from its size, used in the extend `videoType`. */
export function videoResolutionForSize(width: number, height: number): '240' | '480' | '720' {
  const cells = Math.floor(height / 16) * Math.floor(width / 16)
  if (cells <= 405) return '240'
  if (cells <= 1560) return '480'
  return '720'
}

// ---------------------------------------------------------------------------
// Job types and prompt strings
// ---------------------------------------------------------------------------

/**
 * Model version of a job from its `job_type` (`"v9_diffusion"` is `"9"`,
 * `"v8-2_hd_diffusion"` is `"8.2"`). Returns null for unknown types.
 */
export function jobModelVersion(jobType: string): string | null {
  const anime = jobType.includes('_anime')
  if (jobType.startsWith('v9_')) return '9'
  if (jobType.startsWith('v8-2_')) return '8.2'
  if (jobType.startsWith('v8-1_')) return anime ? 'niji 8' : '8.1'
  if (jobType.startsWith('v8_')) return '8'
  if (jobType.startsWith('v7_')) return anime ? 'niji 7' : '7'
  if (jobType.startsWith('vid_')) return 'video 1'
  return null
}

/** True for draft jobs (`v9_draft_bs24_diffusion`). Drafts need `enhance()` before upscale. */
export function isDraftJobType(jobType: string): boolean {
  return /_draft(_bs\d+)?(_hd)?_diffusion/.test(jobType)
}

/** The upscaler the website offers for a job type. */
export function defaultUpscaleType(jobType: string): UpscaleType {
  if (isDraftJobType(jobType)) throw new Error(`Draft job (${jobType}) cannot be upscaled. Call enhance() first.`)
  const version = jobModelVersion(jobType)
  switch (version) {
    case '9':
      return 'v9_upscale_4x'
    case '8.2':
    case '8.1':
    case 'niji 8':
      return 'v8_upscale_4x'
    case '7':
    case 'niji 7':
      return 'v7_2x_subtle'
    default:
      throw new Error(`No default upscaler for job type ${jobType}. Pass options.type.`)
  }
}

export interface PromptFlag {
  name: string
  args: string
}

/** Split a prompt into its text and `--flag args` parts. */
export function splitPrompt(prompt: string): { text: string; flags: PromptFlag[] } {
  const parts = prompt.split(/(?:^|\s+)--(?=[a-zA-Z])/)
  const text = parts[0]!.trim()
  const flags = parts.slice(1).map((part) => {
    const space = part.search(/\s/)
    return space === -1 ? { name: part.toLowerCase(), args: '' } : { name: part.slice(0, space).toLowerCase(), args: part.slice(space + 1).trim() }
  })
  return { text, flags }
}

/** Join prompt text and flags back into one prompt string. */
export function joinPrompt(text: string, flags: PromptFlag[]): string {
  return [text, ...flags.map((f) => (f.args ? `--${f.name} ${f.args}` : `--${f.name}`))].filter(Boolean).join(' ')
}
