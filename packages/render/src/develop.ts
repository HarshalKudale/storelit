/** Turns measured light into a picture, as a film is developed. On the graphics card, where the light already is. */

/** sRGB, 0 to 255, for a linear value from 0 to 1. */
const curve = Float32Array.from({ length: 4097 }, (_, n) => {
  const v = n / 4096
  return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
})

/**
 * Screens come from the light as it was measured, in exactly the capture's colours; the rest from what the noise remover
 * made of it, with a fixed grain finer than one step so that dark slopes show no bands.
 */
const CODE = /* wgsl */ `
@group(0) @binding(0) var<storage, read> clean: array<vec4f>;
@group(0) @binding(1) var raw: texture_2d<f32>;
@group(0) @binding(2) var surface: texture_2d<f32>;
@group(0) @binding(3) var<storage, read> curve: array<f32>;
@group(0) @binding(4) var<storage, read_write> made: array<u32>;

// Where light starts to be squeezed, so that bright spots keep their shape.
const SHOULDER = 0.72;
const REST = 1.0 - SHOULDER;

fn encode(v: f32) -> f32 {
  let x = clamp(v, 0.0, 1.0) * 4096.0;
  // The curve is too steep for the table near black.
  if (x < 13.0) { return x * (12.92 * 255.0 / 4096.0); }
  let n = min(4095u, u32(x));
  return curve[n] + (curve[n + 1u] - curve[n]) * (x - f32(n));
}
fn encoded(v: vec3f) -> vec3f { return vec3f(encode(v.x), encode(v.y), encode(v.z)); }

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) at: vec3u) {
  let size = textureDimensions(raw);
  if (at.x >= size.x || at.y >= size.y) { return; }
  let p = at.y * size.x + at.x;
  let own = textureLoad(surface, at.xy, 0).rgb;
  var c: vec3f;
  // Only screens reflect no colour of their own: a pixel that is black here is all screen.
  if (own.r + own.g + own.b < 0.003) {
    c = floor(encoded(textureLoad(raw, at.xy, 0).rgb) + 0.5);
  } else {
    let light = clean[p].rgb;
    let top = max(light.r, max(light.g, light.b));
    let kept = select(top, 1.0 - REST * REST / (top + REST - SHOULDER), top > SHOULDER);
    let k = select(0.0, kept / top, top > 0.0);
    // The brightest go a little towards white, as they do on film.
    let pale = 1.0 - 1.0 / (0.15 * (top - kept) + 1.0);
    var h = (p ^ 0x9e3779b9u) * 0x85ebca6bu;
    h = (h ^ (h >> 13u)) * 0xc2b2ae35u;
    let grain = f32(h ^ (h >> 16u)) / 4294967296.0;
    c = floor(encoded(light * k * (1.0 - pale) + kept * pale) + grain);
  }
  let b = vec3u(clamp(c, vec3f(0.0), vec3f(255.0)));
  made[p] = b.r | (b.g << 8u) | (b.b << 16u) | (255u << 24u);
}`

export interface Exposed {
  /** What the noise remover made of the light, four numbers a pixel. */
  clean: GPUBuffer
  /** The light as it was measured. */
  raw: GPUTexture
  /** The colours that surfaces have of their own. */
  surface: GPUTexture
}

export function createDeveloper(device: GPUDevice) {
  const pipeline = device.createComputePipeline({
    layout: 'auto',
    compute: { module: device.createShaderModule({ code: CODE }), entryPoint: 'main' },
  })
  const table = device.createBuffer({ size: curve.byteLength, usage: 8 | 128 })
  device.queue.writeBuffer(table, 0, curve)
  return {
    /** Finished pixels. Waits for the card. */
    async develop({ clean, raw, surface }: Exposed): Promise<ImageData> {
      const { width, height } = raw
      const size = width * height * 4
      const made = device.createBuffer({ size, usage: 4 | 128 })
      const back = device.createBuffer({ size, usage: 1 | 8 })
      try {
        const commands = device.createCommandEncoder()
        const pass = commands.beginComputePass()
        pass.setPipeline(pipeline)
        const parts = [{ buffer: clean }, raw.createView(), surface.createView(), { buffer: table }, { buffer: made }]
        pass.setBindGroup(
          0,
          device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: parts.map((resource, binding) => ({ binding, resource })),
          }),
        )
        pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8))
        pass.end()
        commands.copyBufferToBuffer(made, 0, back, 0, size)
        device.queue.submit([commands.finish()])
        await back.mapAsync(1)
        return new ImageData(new Uint8ClampedArray(back.getMappedRange().slice(0)), width, height)
      } finally {
        made.destroy()
        back.destroy()
      }
    },
    dispose: () => table.destroy(),
  }
}
