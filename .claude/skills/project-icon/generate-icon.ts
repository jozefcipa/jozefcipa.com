#!/usr/bin/env node
// Generate a square project icon via OpenRouter (Gemini Flash image model),
// in the same engineering-sketch style as the blog covers.
//
// Usage:
//   node .claude/skills/project-icon/generate-icon.ts <slug> "<scene>" [--ref <image>]
//
// Options:
//   --ref <image>   a photo/screenshot of the real object (or a previous attempt)
//                   for the model to redraw in the site style
//
// Output: static/img/projects/<slug>.webp (240x240), plus the full-size original
// at tmp/project-icons/<slug>-<timestamp>.png (reusable as --ref for edits).
// Requires OPENROUTER_API_KEY (read from the environment or pipeline/.env).

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..')
const OUT_DIR = path.join(REPO_ROOT, 'static/img/projects')
const RAW_DIR = path.join(REPO_ROOT, 'tmp/project-icons')
const MODEL = process.env.IMAGE_MODEL ?? 'google/gemini-2.5-flash-image'

// Locked style, kept in sync with the cover prompt in pipeline/steps/images.ts
const iconPrompt = (scene: string, hasRef: boolean): string =>
  [
    'Create a WORDLESS, completely text-free SQUARE ICON illustration for a side',
    'project, in exactly the style of the attached example images.',
    '',
    `The icon shows: ${scene}.`,
    ...(hasRef
      ? [
          'The FIRST attached image is a reference of the real object: redraw that',
          'object faithfully (shape, proportions, key features) but strictly in the',
          'sketch style of the other attached examples, never photorealistic.',
        ]
      : []),
    '',
    'It will be displayed small (about 80px), so use ONE or TWO bold, simple,',
    'instantly recognizable objects, centered, filling most of the square canvas',
    'with a small even margin. No background scene, no ground lines, no border or',
    'frame around the canvas: the white background runs to every edge.',
    '',
    'Match the attached examples exactly:',
    '- a minimal engineering sketch: dark-gray outline strokes (slightly thicker',
    '  than the examples so it reads at small size) on a plain white background',
    '- outlines only, no filled silhouettes, very few lines, no interior detail',
    '- monochromatic grays only, EXCEPT exactly one element highlighted in cobalt',
    '  blue (#1565C0)',
    '- flat 2D, SQUARE 1:1 composition',
    '',
    'STRICT RULE: NO TEXT OF ANY KIND: no words, letters, numbers, labels, logos.',
    'Also no photorealism, gradients, shading, drop shadows, 3D rendering, or any',
    'color other than grays and the single blue accent.',
  ].join('\n')

const dataUrl = async (file: string): Promise<string> => {
  const extension = path.extname(file).slice(1).toLowerCase()
  const type = extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : `image/${extension}`
  return `data:${type};base64,${(await readFile(file)).toString('base64')}`
}

const main = async (): Promise<void> => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { ref: { type: 'string' } },
  })
  const [slug, scene] = positionals
  if (!slug || !scene) {
    console.error('usage: node generate-icon.ts <slug> "<scene>" [--ref <image>]')
    process.exit(2)
  }

  if (!process.env.OPENROUTER_API_KEY) {
    try {
      process.loadEnvFile(path.join(REPO_ROOT, 'pipeline/.env'))
    } catch {
      // no .env file, rely on the environment
    }
  }
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    console.error('error: OPENROUTER_API_KEY is not set (checked the environment and pipeline/.env)')
    process.exit(1)
  }

  const { COVER_EXAMPLES } = await import(pathToFileURL(path.join(REPO_ROOT, 'pipeline/lib/cover-examples.ts')).href)
  const { default: sharp } = await import(
    pathToFileURL(path.join(REPO_ROOT, 'pipeline/node_modules/sharp/lib/index.js')).href
  )

  console.log(`generating icon "${slug}" via ${MODEL}${values.ref ? ' (with reference)' : ''}...`)
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: iconPrompt(scene, Boolean(values.ref)) },
            ...(values.ref ? [{ type: 'image_url', image_url: { url: await dataUrl(values.ref) } }] : []),
            ...COVER_EXAMPLES.map((url: string) => ({ type: 'image_url', image_url: { url } })),
          ],
        },
      ],
      modalities: ['image', 'text'],
      image_config: { aspect_ratio: '1:1' },
    }),
  })
  if (!response.ok) {
    console.error(`error: OpenRouter returned HTTP ${response.status}: ${await response.text()}`)
    process.exit(1)
  }

  const result = await response.json()
  const base64 = result.choices?.[0]?.message?.images?.[0]?.image_url?.url?.split(',')[1]
  if (!base64) {
    console.error(`error: the model returned no image: ${JSON.stringify(result).slice(0, 500)}`)
    process.exit(1)
  }

  const raw = Buffer.from(base64, 'base64')
  await mkdir(RAW_DIR, { recursive: true })
  await mkdir(OUT_DIR, { recursive: true })
  const rawFile = path.join(RAW_DIR, `${slug}-${Date.now()}.png`)
  await writeFile(rawFile, raw)
  const out = path.join(OUT_DIR, `${slug}.webp`)
  await sharp(raw).resize(240, 240).webp({ quality: 85 }).toFile(out)
  console.log(`raw: ${rawFile}`)
  console.log(out)
}

await main()
