/**
 * Draws a film's set the quick way, in milliseconds: shadows, reflections and bounced light are good guesses.
 * Deterministic: a frame depends on the film, the time and the pictures on the screens, never on the frame before.
 */
import type { Film } from '@storelit/films'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { type Look, surroundings } from './looks'
import { type Marks, marksAt, marksOf } from './marks'
import { pixelReader } from './pixels'
import { type Aspects, createSets, type Posed, type Screens } from './sets'

export interface Stage {
  /** Draws one moment. The canvas is reused, so read it before the next call. */
  draw(film: Film, aspects: Aspects, time: number, size: StageSize, screens: Screens, held?: string): OffscreenCanvas
  /** Where the devices of the picture that was drawn last are in it. */
  marks(): Marks | undefined
  /** The card has given up on this stage. What it drew last may be anything: make a new one. */
  lost(): boolean
  dispose(): void
}
export interface StageSize {
  width: number
  height: number
  /** Pixels drawn for each one asked for, along one side. 2 unless told otherwise. */
  fine?: number
}

export function createStage(): Stage {
  const canvas = new OffscreenCanvas(16, 16)
  // Without the canvas's own edge smoothing: with it, some cards now and then draw the same frame with other edges.
  // Frames are drawn into a buffer of our own that smooths them, see `target`.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  const maker = new THREE.PMREMGenerator(renderer)
  const plain = maker.fromScene(new RoomEnvironment(), 0.04).texture
  const rooms = new Map<Look, THREE.Texture>()
  RectAreaLightUniformsLib.init()
  const sets = createSets((look) => {
    if (!look) return plain
    if (!rooms.has(look)) rooms.set(look, surroundings(look, maker))
    return rooms.get(look)!
  }, renderer.capabilities.getMaxAnisotropy())
  const read = pixelReader()
  let mirrored: THREE.WebGLRenderTarget | undefined
  let target: THREE.WebGLRenderTarget | undefined
  let last: { film: Film; time: number; posed: Posed; ratio: number } | undefined

  return {
    marks: () =>
      last &&
      (last.film.kit
        ? marksOf(last.film, last.posed, last.ratio, sets)
        : marksAt(last.film, last.time, last.posed, last.ratio, sets)),
    lost: () => renderer.getContext().isContextLost(),
    draw(film, aspects, time, size, screens, held) {
      const { width, height, fine = 2 } = size
      const posed = sets.pose(film, aspects, time, width / height, screens, held)
      last = { film, time, posed, ratio: width / height }
      const { set, camera } = posed
      const { scene, look, mirror, ground, shadows } = set
      renderer.shadowMap.type = look ? THREE.PCFShadowMap : THREE.VSMShadowMap
      const W = Math.round(width * fine)
      const H = Math.round(height * fine)
      if (!target || target.width !== W || target.height !== H) {
        target?.dispose()
        target = new THREE.WebGLRenderTarget(W, H, { samples: 4, colorSpace: THREE.SRGBColorSpace })
        target.texture.internalFormat = 'RGBA8'
        ;(target as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true
      }
      renderer.toneMapping = look ? THREE.NeutralToneMapping : THREE.NoToneMapping
      if (mirror) {
        // The scene upside down, as the floor shows it: only what stands on it, without shadows.
        const [mw, mh] = [Math.round(W / 4), Math.round(H / 4)]
        if (!mirrored || mirrored.width !== mw || mirrored.height !== mh) {
          mirrored?.dispose()
          mirrored = new THREE.WebGLRenderTarget(mw, mh, { type: THREE.HalfFloatType })
        }
        const { background } = scene
        for (const g of ground) g.visible = false
        for (const l of shadows) l.castShadow = false
        scene.background = null
        scene.scale.y = -1
        renderer.setClearColor('#000000', 0)
        renderer.setRenderTarget(mirrored)
        renderer.clear()
        renderer.render(scene, camera)
        scene.scale.y = 1
        scene.background = background
        for (const g of ground) g.visible = true
        for (const l of shadows) l.castShadow = true
        mirror.mirrored.value = mirrored.texture
        mirror.room.value.set(W, H)
      }
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      return read(renderer, W, H, target)
    },
    dispose() {
      sets.clear()
      plain.dispose()
      for (const t of rooms.values()) t.dispose()
      maker.dispose()
      target?.dispose()
      mirrored?.dispose()
      renderer.dispose()
    },
  }
}
