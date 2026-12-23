/** Ways to light a stage. Colours stay the film's: a look only decides how much light falls where, and what shines. */
import type { LookId } from '@storelit/films'
import * as THREE from 'three'

type V3 = readonly [number, number, number]
export interface Look {
  /** The main light: how brightly it lights what faces it (about 3 shows a colour as it is), and how wide it falls. */
  key: number
  /** Half the angle of its cone, in degrees, and how soft the edge of it is, 0 to 1. */
  cone: number
  /** A light from behind that draws the edges. */
  rim: number
  /** How much light a screen throws on what is in front of it. */
  glow: number
  /** Light from all sides. */
  fill: number
  /** Soft boxes that metal and glass reflect: where they are, width and height, and strength. All face the middle. */
  boxes: readonly { at: V3; size: readonly [number, number]; power: number }[]
  /** How strongly metal and props reflect them, and the glass over a screen, which must not wash the capture out. */
  shine: number
  glare: number
  /** The floor: how strongly it mirrors, and how blurred that is, as a fraction of the picture. */
  mirror: number
  blur: number
  /** The backdrop's colour, next to the floor's. */
  back: number
  /** A pool of light on the backdrop behind the devices. */
  halo: number
  /** How much of the film's accent colour the rim light has. */
  tint: number
  /** The main light is the sun: small and far away, falling through what the film says. */
  sun?: boolean
}
export const LOOKS: Record<Exclude<LookId, 'flat'>, Look> = {
  soft: {
    key: 2.5,
    cone: 46,
    rim: 1.2,
    glow: 0.12,
    fill: 0.55,
    boxes: [
      { at: [0, 6, 1], size: [7, 5], power: 3 },
      { at: [-6, 2, 3], size: [2.4, 6], power: 4 },
      { at: [6, 2, 1], size: [1.2, 6], power: 3 },
    ],
    shine: 0.9,
    glare: 0.12,
    mirror: 0.14,
    blur: 0.02,
    back: 1,
    halo: 0.7,
    tint: 0,
  },
  dark: {
    key: 1.5,
    cone: 24,
    rim: 3.6,
    glow: 0.8,
    fill: 0.03,
    boxes: [
      { at: [-6, 1.5, 1.2], size: [1.1, 7], power: 13 },
      { at: [6, 1.5, -0.5], size: [0.8, 7], power: 15 },
      { at: [1, 7, -1.5], size: [6, 0.9], power: 9 },
      // Large and dim, behind the camera, so that a flat back is never plain black.
      { at: [-3.5, 4, 7], size: [5, 5], power: 1.6 },
      { at: [4.5, 1, 6], size: [1.2, 7], power: 3 },
    ],
    shine: 2.4,
    glare: 0.3,
    mirror: 0.62,
    blur: 0.012,
    back: 1,
    halo: 2.4,
    tint: 0.25,
  },
  glow: {
    key: 0.25,
    cone: 30,
    rim: 3,
    glow: 2.6,
    fill: 0.015,
    boxes: [
      { at: [-6, 2, -1.5], size: [0.6, 7], power: 9 },
      { at: [6, 2, -1.5], size: [0.6, 7], power: 9 },
      { at: [-4, 4, 7], size: [4, 4], power: 1.8 },
    ],
    shine: 2,
    glare: 0.3,
    mirror: 0.6,
    blur: 0.014,
    back: 1,
    halo: 0.9,
    tint: 0.7,
  },
  clean: {
    key: 1.5,
    cone: 62,
    rim: 0.5,
    glow: 0.04,
    fill: 1,
    boxes: [
      { at: [0, 7, 1], size: [9, 6], power: 2.6 },
      { at: [-6, 2, 2], size: [3, 7], power: 3.4 },
      { at: [6, 2, 3], size: [1.4, 7], power: 1.8 },
    ],
    shine: 1,
    glare: 0.1,
    mirror: 0.1,
    blur: 0.03,
    back: 1,
    halo: 0.5,
    tint: 0,
  },
  black: {
    key: 0.1,
    cone: 30,
    rim: 0.7,
    glow: 0.5,
    fill: 0.004,
    boxes: [
      { at: [-6, 2, -0.6], size: [1.6, 8], power: 9 },
      { at: [6, 2, -1], size: [0.8, 8], power: 12 },
      { at: [0, 7, -1], size: [7, 1.4], power: 8 },
      { at: [-4, 4, 7], size: [4, 4], power: 0.8 },
    ],
    shine: 2.2,
    glare: 0.25,
    mirror: 0.4,
    blur: 0.02,
    back: 0,
    halo: 0,
    tint: 0,
  },
  sun: {
    key: 3.6,
    cone: 9,
    rim: 0.3,
    glow: 0.04,
    fill: 0.5,
    boxes: [
      { at: [-6, 3, 3], size: [3, 5], power: 4 },
      { at: [5, 5, 2], size: [4, 4], power: 1 },
    ],
    shine: 0.9,
    glare: 0.1,
    mirror: 0.06,
    blur: 0.03,
    back: 1,
    halo: 0,
    tint: 0,
    sun: true,
  },
}

/** What shiny things see: the soft boxes in a room that is nearly dark. */
export function surroundings(look: Look, maker: THREE.PMREMGenerator): THREE.Texture {
  const scene = new THREE.Scene()
  const made: { dispose(): void }[] = []
  const add = (g: THREE.BufferGeometry, light: number, side: THREE.Side) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(light, light, light), side, toneMapped: false })
    made.push(g, m)
    const mesh = new THREE.Mesh(g, m)
    scene.add(mesh)
    return mesh
  }
  add(new THREE.SphereGeometry(20, 32, 16), look.fill, THREE.BackSide)
  for (const { at, size, power } of look.boxes) {
    const box = add(new THREE.PlaneGeometry(...size), power, THREE.DoubleSide)
    box.position.set(...at)
    box.lookAt(0, 0, 0)
  }
  const texture = maker.fromScene(scene, 0.015, 0.1, 50).texture
  for (const m of made) m.dispose()
  return texture
}

/** A light that lights the middle with `strength`, however far away it stands. */
export function spot(strength: number, from: THREE.Vector3, to: THREE.Vector3, cone: number) {
  const distance = from.distanceTo(to)
  const light = new THREE.SpotLight('#ffffff', strength * distance ** 2, 0, (cone * Math.PI) / 180, 1, 2)
  light.position.copy(from)
  light.target.position.copy(to)
  return light
}

/** A floor that also shows `mirrored`, the scene upside down as the camera sees it, blurred and stronger at a low angle. */
export function mirrorFloor(material: THREE.MeshStandardMaterial, look: Look) {
  const uniforms = {
    mirrored: { value: null as THREE.Texture | null },
    room: { value: new THREE.Vector2(1, 1) },
    strength: { value: look.mirror },
    blur: { value: look.blur },
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D mirrored; uniform vec2 room; uniform float strength; uniform float blur;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  vec2 at = gl_FragCoord.xy / room;
  vec3 sum = vec3(0.0); float weight = 0.0;
  // A fixed spiral of samples, so that every frame is blurred the same way.
  for (int i = 0; i < 48; i++) {
    float t = (float(i) + 0.5) / 48.0; float a = float(i) * 2.3999632;
    vec2 off = vec2(cos(a) * room.y / room.x, sin(a)) * sqrt(t) * blur;
    float w = 1.0 - t * 0.8;
    // Capped one by one, or a single glint would smear into a white spot.
    sum += min(texture2D(mirrored, at + off).rgb, vec3(0.8)) * w; weight += w;
  }
  float low = 1.0 - abs(dot(normalize(vViewPosition), normal));
  outgoingLight += sum / weight * strength * mix(0.25, 1.0, low * low);
}
#include <opaque_fragment>`,
      )
  }
  return uniforms
}
