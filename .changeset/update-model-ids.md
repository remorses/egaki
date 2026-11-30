---
'egaki': minor
---

Update model IDs to the latest provider releases and remove models that providers shut down.

- **Images:** the default model is now `gemini-3-pro-image` (Nano Banana Pro, GA ID). The old default `nano-banana-pro-preview` failed with the egaki subscription. Add `gemini-nano-banana-2.1` and `gemini-3.1-flash-lite-image`, and rename `gemini-3.1-flash-image-preview` to `gemini-3.1-flash-image`.
- **Removed:** `imagen-4.0-*` (Gemini API shut it down on 2026-08-17; `vertex/imagen-*` stays), `gemini-2.0-flash-exp-image-generation`, `gemini-3-pro-image-preview`, `nano-banana-pro-preview`, `veo-3.0-generate-001`, `veo-3.0-fast-generate-001` and Groq `distil-whisper-large-v3-en`.
- **Removed OpenAI images:** `dall-e-2`, `dall-e-3` and `gpt-image-1` are shut down. `gpt-image-1-mini`, `gpt-image-1.5` and `chatgpt-image-latest` shut down on 2026-12-01. Use `gpt-image-2.6-flare` or `gpt-image-2.6-sunburst`. `gpt-image-2` is marked deprecated (shutdown 2027-02-10).
- **Removed xAI and ByteDance:** `grok-imagine-image-quality` (xAI retired it on 2026-11-02, use `grok-imagine-image-2.0`), `seedance-v1.5-pro`, `seedance-v1.0-lite-t2v` and `seedance-v1.0-lite-i2v` (no longer served, use `seedance-2.0`).
- **Speech:** add ElevenLabs `eleven_v4` and `eleven_v4_turbo`. OpenAI `tts-1`, `tts-1-hd` and `gpt-4o-mini-tts` are marked deprecated (shutdown 2027-01-06).
- **Transcription:** add OpenAI `gpt-transcribe`, and ElevenLabs `scribe_v3` and `scribe_v2`, which replace `scribe_v1`. `whisper-1` and `gpt-4o-*-transcribe` are marked deprecated (shutdown 2027-02-26).
- **Cartesia:** all calls use API version `2026-08-14`.
