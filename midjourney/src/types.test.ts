import { describe, expect, test } from 'vitest'
import { defaultUpscaleType, frameAspectRatio, outpaintGeometry, splitPrompt } from './types.ts'

describe('editor geometry', () => {
  // midjourney.com accepted these frames for a 1344x896 v9 image and rendered them at the same size
  test('pan and zoom canvas placement', () => {
    const pan = outpaintGeometry({ imageWidth: 1344, imageHeight: 896, operation: { kind: 'pan', direction: 'right', fraction: 0.5 } })
    const panLeft = outpaintGeometry({ imageWidth: 1344, imageHeight: 896, operation: { kind: 'pan', direction: 'left', fraction: 0.5 } })
    const panUp = outpaintGeometry({ imageWidth: 1344, imageHeight: 896, operation: { kind: 'pan', direction: 'up', fraction: 0.5 } })
    const zoom = outpaintGeometry({ imageWidth: 1344, imageHeight: 896, operation: { kind: 'zoom', factor: 1.5 } })
    // the website uploaded a 2912x1632 canvas with --ar 91:51 for an HD reframe to 16:9
    const reframeHd = outpaintGeometry({
      imageWidth: 1344,
      imageHeight: 896,
      operation: { kind: 'reframe', aspectRatio: '16:9', align: 'center' },
      hd: true,
    })
    expect({
      reframeHd: [frameAspectRatio(reframeHd.frame), reframeHd],
      pan: [frameAspectRatio(pan.frame), pan],
      panLeftX: panLeft.image.x,
      panUpY: panUp.image.y,
      zoom: [frameAspectRatio(zoom.frame), zoom],
    }).toMatchInlineSnapshot(`
      {
        "pan": [
          "103:46",
          {
            "frame": {
              "height": 736,
              "width": 1648,
            },
            "image": {
              "height": 736,
              "width": 1104,
              "x": 0,
              "y": 0,
            },
          },
        ],
        "panLeftX": 544,
        "panUpY": 341,
        "reframeHd": [
          "91:51",
          {
            "frame": {
              "height": 1632,
              "width": 2912,
            },
            "image": {
              "height": 1632,
              "width": 2448,
              "x": 232,
              "y": 0,
            },
          },
        ],
        "zoom": [
          "3:2",
          {
            "frame": {
              "height": 896,
              "width": 1344,
            },
            "image": {
              "height": 597,
              "width": 896,
              "x": 224,
              "y": 150,
            },
          },
        ],
      }
    `)
  })
})

test('splitPrompt keeps URLs and multi-word flag args', () => {
  expect(splitPrompt('https://s.mj.run/abc a cat--dog --ar 3:2 --sref https://a.com/x.png https://b.com/y.png --raw --v 9.0'))
    .toMatchInlineSnapshot(`
      {
        "flags": [
          {
            "args": "3:2",
            "name": "ar",
          },
          {
            "args": "https://a.com/x.png https://b.com/y.png",
            "name": "sref",
          },
          {
            "args": "",
            "name": "raw",
          },
          {
            "args": "9.0",
            "name": "v",
          },
        ],
        "text": "https://s.mj.run/abc a cat--dog",
      }
    `)
})

test('defaultUpscaleType follows the job model', () => {
  expect(['v9_diffusion', 'v8-2_hd_diffusion', 'v7_diffusion'].map(defaultUpscaleType)).toMatchInlineSnapshot(`
    [
      "v9_upscale_4x",
      "v8_upscale_4x",
      "v7_2x_subtle",
    ]
  `)
  expect(() => defaultUpscaleType('v9_draft_bs24_diffusion')).toThrow('enhance')
})
