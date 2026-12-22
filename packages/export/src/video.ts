/** Reading recordings frame by frame and writing films. Runs in a worker; nothing is played, so nothing is skipped. */
import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSource,
  canEncodeVideo,
  Input,
  Mp4OutputFormat,
  Output,
  type VideoSample,
  VideoSampleSink,
} from 'mediabunny'

export interface Recording {
  width: number
  height: number
  seconds: number
  /** The picture at a time. Before the start it is the first one, after the end the last. Close it after use. */
  at(time: number): Promise<VideoSample>
  close(): void
}

/** Reading on is quick; jumping back or far ahead starts again from the nearest whole picture. */
const NEAR = 1.5

export async function openRecording(file: Blob): Promise<Recording> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  const track = await input.getPrimaryVideoTrack().catch(() => null)
  if (!track || !(await track.canDecode())) {
    input.dispose()
    throw new Error('This browser cannot read the recording. Save it as MP4 (H.264) or WebM and add it again.')
  }
  const sink = new VideoSampleSink(track)
  const first = await track.getFirstTimestamp()
  const seconds = (await track.computeDuration()) - first
  const [width, height] = [await track.getDisplayWidth(), await track.getDisplayHeight()]
  let run: AsyncGenerator<VideoSample, void, unknown> | undefined
  let current: VideoSample | undefined
  let next: VideoSample | undefined
  let queue: Promise<unknown> = Promise.resolve()

  async function stop() {
    const old = run
    current?.close()
    next?.close()
    run = current = next = undefined
    await old?.return()
  }
  const pull = async () => (await run!.next()).value ?? undefined
  async function find(time: number) {
    const t = first + Math.min(seconds, Math.max(0, time)) + 1e-6
    // A picture may stay for long, so what counts is how far away the one after it is.
    if (!current || t < current.timestamp || (next && t > next.timestamp + NEAR)) {
      await stop()
      run = sink.samples(t)
      current = await pull()
      if (!current) throw new Error('The recording has no pictures.')
      next = await pull()
    }
    while (next && next.timestamp <= t) {
      current.close()
      current = next
      next = undefined
      next = await pull()
    }
    return current.clone()
  }
  return {
    width,
    height,
    seconds,
    at(time) {
      const found = queue.then(() =>
        find(time).catch(async (e) => {
          // The next call starts afresh.
          await stop().catch(() => {})
          throw e
        }),
      )
      queue = found.catch(() => {})
      return found
    },
    close: () => void queue.then(stop).then(() => input.dispose()),
  }
}

export interface FilmFile {
  add(frame: number): Promise<void>
  finish(): Promise<Uint8Array<ArrayBuffer>>
  cancel(): Promise<void>
}
/** An MP4 made of what is on the canvas each time `add` is called. */
export async function writeFilm(canvas: OffscreenCanvas, fps: number): Promise<FilmFile> {
  const { width, height } = canvas
  // Every picture is stored whole. Chrome's encoder leaves specks in flat colours where it stores only changes, at any
  // bitrate; whole pictures cost about half as much again. The limit is seldom reached, and keeps to what players take.
  const bitrate = Math.min(240e6, Math.round(width * height * fps * 0.64))
  if (!(await canEncodeVideo('avc', { width, height, bitrate })))
    throw new Error('This browser cannot write MP4 video. Use a current Chrome, Edge, Brave or Firefox.')
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate, keyFrameInterval: 0 })
  output.addVideoTrack(source, { frameRate: fps })
  await output.start()
  return {
    add: (frame) => source.add(frame / fps, 1 / fps),
    async finish() {
      await output.finalize()
      return new Uint8Array(target.buffer!)
    },
    cancel: () => output.cancel(),
  }
}
