// Parts of three-gpu-pathtracer that it does not describe itself.
declare module 'three-gpu-pathtracer/src/objects/PhysicalCamera.js' {
  import { PerspectiveCamera } from 'three'
  export class PhysicalCamera extends PerspectiveCamera {
    /** Width of the lens opening, in thousandths of a unit. */
    bokehSize: number
    focusDistance: number
  }
}
declare module 'three-gpu-pathtracer/src/webgpu/compute/targets.js' {
  import type { StorageTexture } from 'three/webgpu'
  export function createAuxImageTarget(name?: string): StorageTexture
}
declare module 'three-gpu-pathtracer/src/webgpu/compute/UnpackAuxKernel.js' {
  import type { ComputeNode, StorageTexture, Texture } from 'three/webgpu'
  /** Splits what the tracer noted about surfaces into their colours and their directions. */
  export class UnpackAuxKernel {
    auxTarget: Texture
    albedoTarget: StorageTexture
    normalTarget: StorageTexture
    readonly kernel: ComputeNode
    setWorkgroupSize(x: number, y: number, z: number): this
    getDispatchSize(x: number, y: number): number[]
    dispose(): void
  }
}
