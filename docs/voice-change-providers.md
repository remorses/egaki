---
title: Voice change (speech-to-speech) providers
description: Which APIs convert an existing recording into another voice while keeping timing and delivery, checked 2026-11-23. Endpoints, models, limits, prices, licenses, and which to add to `egaki voice change`.
---

# Voice change (speech-to-speech) providers

Checked on **2026-11-23** against official docs, pricing pages and model pages. Facts that could not be confirmed on a primary source are marked "unverified". No paid test runs were made.

**Gist:** ElevenLabs is the only big provider still selling a hosted voice changer. Cartesia, Hume, Resemble and PlayHT shut theirs down in 2025-2026. For "any voice from a short clip", the cheapest option is `fal-ai/chatterbox/speech-to-speech` on fal ($0.015/min, MIT weights).

| Provider | Status | Target voice | Limit per request | Price | Streaming |
|---|---|---|---|---|---|
| ElevenLabs | active | library, cloned, designed voices | 5 min, 50 MB | $0.12/min | yes (`/stream`) |
| fal `fal-ai/chatterbox/speech-to-speech` | active | zero-shot reference clip | not stated | $0.015/min | no |
| fal `resemble-ai/chatterboxhd/speech-to-speech` | active, at risk | reference clip or 9 presets | not stated | $0.02/min | no |
| fal `fal-ai/elevenlabs/voice-changer` | active | ElevenLabs preset names only | not stated | $0.30/min | no |
| Replicate `pseudoram/rvc-v2` | active | trained RVC `.pth` model | not stated | ~$0.008/run (GPU time) | no |
| Murf | active | Murf voices | 3 min | $0.10/min | no |
| Azure Speech | public preview | ~22 multilingual neural voices | 100 MB URL | $0.10/min | no |
| Respeecher Marketplace | active | library voices (custom: Enterprise) | not stated | ~$1/min, plan from $89/mo | no |
| Kits.ai | alpha | library or own clones (singing) | 100 MB | plans $0-60/mo | no, 1 job/min |
| LALAL.AI | active | 7 packs or own clone | upload up to 10 GB | Pro plan, ~$0.06/min extra | no |
| Musicfy | active | royalty-free, "parody", own voices | 50 MB | $0.07/min | no |
| Cartesia | **shut down 2026-08-20** | | | | |
| Hume Octave | **shut down 2026-11-13** | | | | |
| Resemble AI | **no new customers since 2026-08** | | | | |
| PlayHT | **shut down (end of 2025)** | | | | |

## ElevenLabs Voice Changer

- **Endpoints:** `POST https://api.elevenlabs.io/v1/voice-changer/{voice_id}` and `POST /v1/voice-changer/{voice_id}/stream`, `multipart/form-data`. The old `/v1/speech-to-speech/{voice_id}` path still answers (401 without key, not 404) but the docs no longer list it.
- **Docs:** https://elevenlabs.io/docs/api-reference/speech-to-speech/convert, https://elevenlabs.io/docs/capabilities/voice-changer
- **Models:** `eleven_multilingual_sts_v2` (29 languages, recommended even for English), `eleven_english_sts_v2`. Check `can_do_voice_conversion` on `GET /v1/models`.
- **Fields:** `audio`, `model_id`, `voice_settings` (JSON string), `seed`, `remove_background_noise`, `file_format` (`pcm_s16le_16` for lower latency, or `other`).
- **Input:** max **5 min per request** on all plans (chunk longer audio), max 50 MB. MP3, M4A, FLAC, OGG, WAV, and video (MP4, MOV, MKV, WEBM).
- **Output:** `mp3_*`, `opus_48000_*`, `pcm_*`, `wav_*` (not on `/stream`), `ulaw_8000`, `alaw_8000`. 192 kbps MP3 needs Creator+, 44.1 kHz PCM needs Pro+.
- **Custom voices:** any voice in the library works, including instant clones, professional clones and designed voices.
- **Latency:** both endpoints take a full uploaded file; `/stream` streams the output back. No latency figure published.
- **Price:** **$0.12/min** of audio on every API tier (https://elevenlabs.io/pricing/api). 1,000 credits per minute on creative plans.
- **License:** commercial use from the first paid plan. Zero retention (`enable_logging=false`) is Enterprise only.

## fal.ai

fal has no Seed-VC, RVC, OpenVoice or CosyVoice VC endpoints. All three below are batch (queue API). None states a max duration. "Per minute" is most likely input audio length (unverified).

### `fal-ai/chatterbox/speech-to-speech`

- **Page:** https://fal.ai/models/fal-ai/chatterbox/speech-to-speech/api
- **Inputs:** `source_audio_url`, `target_voice_audio_url` (zero-shot reference clip). No other controls.
- **Price:** **$0.015/min**.
- **License:** open-source Chatterbox VC, **MIT** (https://github.com/resemble-ai/chatterbox). fal hosts the weights itself.
- **Note:** Resemble retired Chatterbox in August 2026 ("no longer maintained"). The weights are fixed, so the fal-hosted copy has low risk, but there will be no updates.

### `resemble-ai/chatterboxhd/speech-to-speech`

- **Page:** https://fal.ai/models/resemble-ai/chatterboxhd/speech-to-speech/api
- **Inputs:** `source_audio_url`, `target_voice` (Aurora, Blade, Britney, Carl, Cliff, Richard, Rico, Siobhan, Vicky) or `target_voice_audio_url`, `high_quality_audio` (48 kHz instead of 24 kHz).
- **Price:** **$0.02/min**. Output has Resemble's Perth watermark.
- **Risk:** partner API served by Resemble, which stopped selling voice AI. It could stop working without notice.

### `fal-ai/elevenlabs/voice-changer`

- **Page:** https://fal.ai/models/fal-ai/elevenlabs/voice-changer/api
- **Inputs:** `audio_url`, `voice` (preset name, default "Rachel"), `model_id`, `stability`, `similarity_boost`, `style`, `use_speaker_boost`, `remove_background_noise`, `seed`, `output_format`.
- **Price:** **$0.30/min**, 2.5x the direct ElevenLabs price. No reference clip; custom voice IDs unverified. Only useful for users with a fal key and no ElevenLabs key.

## Replicate

All prices are GPU seconds; "typical" is Replicate's median cost per run. All batch. Upstream code licenses are MIT unless noted. Preset RVC voices (Trump, Drake, ...) carry likeness risks separate from the code license.

| Model | Target voice | Price (typical) | Runs, last version | Notes |
|---|---|---|---|---|
| [`pseudoram/rvc-v2`](https://replicate.com/pseudoram/rvc-v2) | RVC presets or custom `.pth` zip URL | T4, $0.008 | 1.6M, 2024-06 | Speech version, semitone `pitch_change`. Best RVC fit for voiceover. |
| [`zsxkib/realistic-voice-cloning`](https://replicate.com/zsxkib/realistic-voice-cloning) | RVC presets or custom `.pth` | T4, $0.036 | 2.3M, 2023-11 | Song covers: splits vocals and remixes. |
| [`meta-innovation/ultimate_rvc`](https://replicate.com/meta-innovation/ultimate_rvc) | custom RVC zip (required) | T4 | 396, 2026-03 | Newest wrapper, very few runs. |
| [`replicate/train-rvc-model`](https://replicate.com/replicate/train-rvc-model) | trains the `.pth` | L40S, $0.24 | 668K, 2023-12 | Pairs with `zsxkib/create-rvc-dataset`. |
| [`jagilley/free-vc`](https://replicate.com/jagilley/free-vc) | zero-shot clip | T4, $0.009 | 84K, 2023-02 | 2022 model, old. |
| [`adirik/hierspeechpp`](https://replicate.com/adirik/hierspeechpp) | zero-shot `.wav` | L40S, $0.058 | 4.9K, 2023-12 | Low use. |
| [`usamaehsan/voices`](https://replicate.com/usamaehsan/voices) | zero-shot clip | L40S, $0.054 | 2.2K, 2024-10 | No readme; CosyVoice guess unverified. |

- **OpenVoice** (`chenxwh/openvoice`, MIT): the wrapper only does text-to-speech cloning, not voice conversion.
- **Chatterbox** on Replicate: text-to-speech only, the VC mode is not exposed.
- **Seed-VC:** not on fal or Replicate. Upstream https://github.com/Plachtaa/seed-vc is **GPL-3.0 and archived**.

## Other providers with a real API

### Murf

- **Endpoint:** `POST https://api.murf.ai/v1/voice-changer/convert`, multipart, `api-key` header. `file` or `file_url`, `voice_id`, `retain_prosody`, `retain_accent`, `pitch`, `rate`, `style`, optional `transcription`.
- **Docs:** https://murf.ai/api/docs/api-reference/voice-changer/convert.md
- **Input:** max **3 min**, wav, mp3, flac, alaw, ulaw. Output wav, mp3 or flac at 8-48 kHz, as URL (24 h) or base64.
- **Price:** **$0.10/min** (from the JSON the pricing page loads, not printed on the page).
- **Custom voices:** cloned voices as target unverified. Cloning needs a recorded consent statement.

### Azure Speech voice conversion (preview)

- **Endpoint:** `POST https://{region}.tts.speech.microsoft.com/cognitiveservices/v1` with SSML `<voice name="en-US-AvaMultilingualNeural"><mstts:voiceconversion url="https://.../src.wav"/></voice>`.
- **Docs:** https://learn.microsoft.com/en-us/azure/ai-services/speech-service/voice-conversion
- **Limits:** HTTPS URL to a file under 100 MB. Regions eastus, southeastasia, westeurope. About 22 multilingual neural voices; custom neural voice not listed as target.
- **Price:** **$0.10/min** (Azure Retail Prices API).
- **Status:** **public preview**, no SLA.

### Respeecher Marketplace API

- **Flow:** `https://gateway.respeecher.com`, `api-key` header. Create project and folder, upload recording, optional calibration, `POST /api/v2/orders` with voice and accent, poll, download WAV.
- **Docs:** https://space.respeecher.com/docs/marketplace/api-overview
- **Input:** wav, ogg, mp3, flac. No stated limit.
- **Price:** about **$1/min**. API needs Creator ($89/mo, 90 min) or Power ($499/mo, 900 min). Custom voices and real-time need Enterprise.
- **Note:** studio quality and ethically sourced voices, but heavy project workflow. The Space API is text-to-speech only.

### Kits.ai (singing)

- **Endpoint:** `POST https://arpeggi.io/api/kits/v1/voice-conversions`, Bearer. `voiceModelId`, `soundFile`, `conversionStrength`, `modelVolumeMix`, `pitchShift` (-24 to 24). Poll `GET /voice-conversions/{id}`; URLs expire after 4 h.
- **Docs:** https://docs.kits.ai/llms.txt
- **Limits:** wav, mp3, flac, max 100 MB. **Alpha: 1 job per minute.**
- **Price:** plans $0 (15 min) to $60/mo. Which plans include the API is unverified.
- **License:** output from your own clones is royalty-free; Kits owns the trained model and trains on uploads unless you opt out.

### LALAL.AI

- **Endpoints:** `POST /api/v1/upload/`, `POST /api/v1/change_voice/` with `voice_pack_id`, `accent`, `tonality_reference`, poll `POST /api/v1/check/`. Header `X-License-Key`.
- **Docs:** https://www.lalal.ai/api/v1/docs/
- **Voices:** 7 preset packs or your own clone, trained only in the web app.
- **Price:** API needs Pro (about EUR 13.5/mo yearly, 250 fast minutes), extra about $0.06/min, counted on output length.

### Musicfy

- **Endpoint:** `POST https://api.musicfy.lol/v1/convert-voice`, Bearer. `file` or `file_url`, `voice_id`, `pitch_shift`, `formant_shift`, `isolate_vocals`. Returns vocals, instrumental and mix URLs (1 h).
- **Docs:** https://docs.musicfy.lol/api-reference/openapi.json
- **Price:** **$0.07/min** of output (https://docs.musicfy.lol/pricing.md).
- **Note:** "parody" celebrity voices are a legal risk. Music-oriented.

## Shut down

- **Cartesia:** `/voice-changer/bytes` and `/voice-changer/sse` sunset on **2026-08-20** with no replacement (https://docs.cartesia.ai/build-with-cartesia/tts-models/api-changes.md). Was 15 credits per second.
- **Hume Octave:** `POST /v0/tts/voice_conversion/file` returns 404 "This API was retired on 2026-11-13". Was 12 s to 3 min input.
- **Resemble AI:** "We're not selling voice AI to new customers" (Aug 13 2026, https://www.resemble.ai/resources/why-a-former-voice-ai-company-went-all-in-on-deepfake-detection). Docs kept as archive only.
- **PlayHT:** service shut down; the archived homepage says so by 2026-01-06 and the domain no longer resolves.

## No voice change API

| Provider | What they offer instead |
|---|---|
| OpenAI | Realtime / GPT-Live agents, translation. Custom voices are output voices for TTS and Realtime only (https://developers.openai.com/api/docs/guides/custom-voices). |
| Deepgram | STT, TTS (Aura, Flux), voice agents. |
| Speechify | TTS and cloning only. |
| Fish Audio | Voice changer in the web app only. API is TTS, STT, infill, voice design. |
| MiniMax, Typecast, Google Cloud, AWS Polly, Speechmatics, Gooey | TTS / cloning / STT only. |
| Camb.ai | Its "speech to speech" translates; it does not keep the language and change the voice. |
| Voicemod | On-device C/C++ SDK only, licensed per app. |
| Supertone | Product moved to Antinode Audio; old API domains return 404. |
| Altered | Enterprise-only API, no public docs or prices. |
| Voice.ai, Voicestars | Consumer apps. |
| Sieve | Left the API business. |
| Lovo | TTS only; site currently returns 402. |

## Recommendation for `egaki voice change`

1. **ElevenLabs** (being built). Best quality, uses the user's cloned voices, streaming output. Chunk inputs over 5 minutes and join the outputs.
2. **fal `fal-ai/chatterbox/speech-to-speech`** next. It covers the case ElevenLabs does not: target any voice from a short reference clip, no account clone needed. It is 8x cheaper, MIT weights, and egaki already has `FAL_KEY` and fal upload code in `cli/src/cli/separation-generate.ts`. Expose it as `--reference voice.wav`.
3. **Replicate `pseudoram/rvc-v2`** later, only if users want trained RVC models (`--rvc-model <url-to-zip>`). `REPLICATE_API_TOKEN` is already supported.

Skip for now:

- **Murf, Azure:** same price class as ElevenLabs with a smaller voice choice and no clear clone support. Azure is still preview.
- **Respeecher, Kits.ai, LALAL.AI, Musicfy:** subscription gating, multi-step job flows or alpha rate limits. Kits.ai is worth a look only if egaki adds singing voice conversion.
- **`resemble-ai/chatterboxhd` and `fal-ai/elevenlabs/voice-changer` on fal:** the first depends on a company that left voice AI; the second costs 2.5x direct ElevenLabs with presets only.
- Cartesia, Hume, Resemble and PlayHT are gone. OpenAI, Deepgram and Speechify have no such API.
