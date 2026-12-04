#!/usr/bin/env node
/**
 * Copy MediaPipe WASM from node_modules and download the hand landmarker
 * model when it is not already present. Safe to run repeatedly.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const wasmSrc = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
const wasmDest = join(root, 'public', 'mediapipe', 'wasm')
const modelDest = join(root, 'public', 'models', 'hand_landmarker.task')
const modelUrl =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

mkdirSync(wasmDest, { recursive: true })
mkdirSync(join(root, 'public', 'models'), { recursive: true })

if (!existsSync(wasmSrc)) {
  console.warn('[prepare-assets] @mediapipe/tasks-vision is not installed; skip wasm copy.')
} else {
  for (const name of readdirSync(wasmSrc)) {
    const from = join(wasmSrc, name)
    if (statSync(from).isFile()) copyFileSync(from, join(wasmDest, name))
  }
  console.log('[prepare-assets] copied MediaPipe wasm to public/mediapipe/wasm')
}

if (existsSync(modelDest) && statSync(modelDest).size > 1000) {
  console.log('[prepare-assets] hand landmarker model already present')
} else {
  const nearby = join(root, '..', 'hammer-summon', 'public', 'models', 'hand_landmarker.task')
  if (existsSync(nearby) && statSync(nearby).size > 1000) {
    copyFileSync(nearby, modelDest)
    console.log('[prepare-assets] copied official hand landmarker model from local cache')
  } else {
    console.log('[prepare-assets] downloading hand landmarker model…')
    const res = await fetch(modelUrl)
    if (!res.ok) {
      throw new Error(`Failed to download model: ${res.status} ${res.statusText}`)
    }
    const buf = Buffer.from(await res.arrayBuffer())
    writeFileSync(modelDest, buf)
    console.log(`[prepare-assets] saved model (${(buf.length / 1024 / 1024).toFixed(1)} MB)`)
  }
}
