---
title: Update model IDs
description: >
  Managed by kimaki routine 47 (Mondays 08:00 UTC). Weekly check that every
  hardcoded model ID in egaki is current. Do not move or delete this file
  without also updating the routine (kimaki routine list / kimaki routine edit).
---

# Update model IDs

Goal: every default and catalog model ID works today and points at the newest
model. Remove IDs the provider shut down. Prefer a moving alias when the provider
has one (Cartesia `sonic-preview` and `sonic-3.6` are fine).

Do not commit. Report the diff with critique and list what you could not verify.
Mention Tommy (`<@535922349652836367>`) only when you changed IDs or need a decision.
When nothing changed, archive the session with `kimaki session archive`.

## 1. Where IDs live

| File | What |
| --- | --- |
| `cli/src/cli/model-catalog.ts` | Image `CATALOG` and video `VIDEO_CATALOG` (ids, costs, features) |
| `cli/src/cli/models.ts` | `DEFAULT_MODEL`, `DEFAULT_VIDEO_MODEL` |
| `cli/src/cli/speech-catalog.ts`, `speech-models.ts` | TTS catalog, `DEFAULT_SPEECH_MODEL` |
| `cli/src/cli/transcription-catalog.ts`, `transcription-models.ts` | STT catalog, `DEFAULT_TRANSCRIPTION_MODEL` |
| `cli/src/cli/transcription-providers.ts` | `JSON_ONLY_TRANSCRIBE_MODELS` (OpenAI models without word timestamps) |
| `cli/src/cli/voice-change-generate.ts` | ElevenLabs speech-to-speech models |
| `cli/src/cli/cartesia-provider.ts` | `CARTESIA_API_VERSION` (shared by TTS, STT, clone, voice change) |
| `cli/src/cli/generate.ts`, `speech-generate.ts`, `transcription-generate.ts` | `*ModelId` autocomplete unions |
| `cli/src/cli/cli.ts` | `FEATURED_IMAGE_MODELS`, help text model lists, `.example()` lines |

The gateway derives prices from `CATALOG`, so there is nothing to change in
`gateway/`. ChatGPT image requests resolve the Codex model at runtime.

After changing IDs, update references:

```bash
rg -n -g '!node_modules' -g '!opensrc' -g '!**/dist/**' -g '!CHANGELOG.md' '<old-id>' .
```

Usual places: `README.md`, `cli/skills/egaki/SKILL.md`, `website/src/pages/docs/*.mdx`,
`example-*/`. Regenerate `website/src/pages/docs/cli/` with
`cd website && pnpm generate-cli-docs`.

## 2. Check each provider

Keys: `~/.config/egaki/credentials.json` has `cartesia`, `elevenlabs`, `egaki` (gateway),
`fal`. The shell env has `GOOGLE_GENERATIVE_AI_API_KEY` and `CARTESIA_API_KEY`.
No OpenAI, Deepgram or Groq keys, so check those in docs only.

| Provider | How to check |
| --- | --- |
| Vercel AI Gateway (egaki subscription) | `curl -s https://ai-gateway.vercel.sh/v1/models`. Compare image, video and `*-image` language models with catalog IDs. A catalog ID missing here fails for subscribers. Pricing is in `.pricing`. |
| Google Gemini API | `curl -s "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=$GOOGLE_GENERATIVE_AI_API_KEY"`, plus shutdown dates in `https://ai.google.dev/gemini-api/docs/deprecations.md` (Nano Banana, Imagen, Veo tables). |
| Cartesia | TTS: `https://docs.cartesia.ai/build-with-cartesia/tts-models/latest.md`. STT: `.../stt/latest.md` and `https://docs.cartesia.ai/use-the-api/stt/compare-endpoints.md` (batch `/stt` supports only `ink-whisper`). API versions: first line of `https://docs.cartesia.ai/llms.txt`. News: `https://docs.cartesia.ai/changelog/2026` (change the year). |
| ElevenLabs | `curl -s https://api.elevenlabs.io/v1/models -H "xi-api-key: $(jq -r .elevenlabs ~/.config/egaki/credentials.json)"` lists TTS and STS models with `character_cost_multiplier` (1.0 = $100/M in the catalog, 0.5 = $50/M). STT models: `https://elevenlabs.io/docs/models.md`. Prices: `https://elevenlabs.io/docs/changelog.md`. |
| OpenAI | `https://developers.openai.com/api/docs/deprecations.md` (search tts, transcribe, image) and `https://developers.openai.com/api/docs/models/<id>.md` for endpoints and price. |
| xAI, BFL, Recraft, ByteDance, Kling, Alibaba, fal | Gateway list above. fal and Replicate IDs need their own docs. |
| Deepgram, Groq | `https://developers.deepgram.com/docs/models`, `https://console.groq.com/docs/models` and `https://console.groq.com/docs/deprecations`. |

## 3. Verify with real calls

Build first (`cd cli && pnpm build`), then call only the changed models with tiny
inputs. Total cost was under $1 on 2026-11-23.

```bash
T=$TMPDIR
node dist/cli/main.js speech "Hello from egaki." -m <tts-id> -o $T/s.wav
node dist/cli/main.js transcribe $T/s.wav -m <stt-id> -o $T/t.json   # check segments have timestamps
node dist/cli/main.js image "a small red cube on white" -m <image-id> -o $T/i.png
# gateway path: hide the Google key so the egaki key is used
env -u GOOGLE_GENERATIVE_AI_API_KEY -u GEMINI_API_KEY node dist/cli/main.js image "a red cube" -m <google-id> -o $T/g.png
# Cartesia API version bump: also test clone + voice change, then delete the test voice
node dist/cli/main.js voice change $T/s.mp3 -p cartesia --voice <voice-id> -o $T/vc.mp3
node dist/cli/main.js voice clone $T/s.mp3 --name egaki-test -p cartesia
curl -X DELETE https://api.cartesia.ai/voices/<id> -H "Cartesia-Version: <version>" -H "Authorization: Bearer $CARTESIA_API_KEY"
```

Skip video calls unless a video default changes; they cost dollars.

## 4. Finish

1. `cd cli && pnpm build && pnpm test`, and `cd gateway && pnpm typecheck`.
2. Add a changeset (`.changeset/*.md`, package `egaki`) that lists added, renamed and removed IDs.
3. Share the diff with `bunx critique --web 'Update model IDs' --filter ...`.
4. Report: IDs changed, IDs you could not verify, and new models you did not add.

## Known open items (2026-11-30)

- `veo-3.1-*` work through the gateway, but not with a direct Google key (Gemini API replaced Veo with `gemini-omni-1.2-flash`).
- `vertex/*` IDs are not verified (no Vertex key). `vertex/gemini-3-pro-image-preview` and `vertex/gemini-3.1-flash-image-preview` may be retired on Vertex too.
- `DEFAULT_TRANSCRIPTION_MODEL` is `whisper-1`, deprecated on 2027-02-26. It is the only OpenAI model with word timestamps. Waiting for Tommy's decision (switch to `scribe_v3`?).
- `gpt-image-2` shuts down 2027-02-10 and `gemini-2.5-flash-image` on 2027-03-15: remove them after those dates.
- fal video IDs (`luma-ray-2`, `minimax-video`, `hunyuan-video`) are not verified (cost dollars).
- xAI OAuth in `~/.config/egaki/credentials.json` can expire. To test xAI through the gateway, run with `XDG_CONFIG_HOME` pointing to a temp folder whose `egaki/credentials.json` holds only the `egaki` key.
- New gateway models not in the catalog yet: flux-3, seedream-5.5, seedream-5.0-pro, seedance-2.5, seedance-2.5-flash, wan-v3.0, mai-image-2.7, minimax-h3, veo-3.1-lite, recraft-v4.1-flash-v2 and others. New Gemini TTS (`gemini-3.8-flash-tts`) and Cartesia `ink-preview` STT (realtime only) are not supported.
