import { fontFamily } from '@assetkit/render'
import { FONTS, type FontId } from '@assetkit/templates/fonts'
import bigShouldersExt from '@fontsource-variable/big-shoulders/files/big-shoulders-latin-ext-wght-normal.woff2?url'
import bigShoulders from '@fontsource-variable/big-shoulders/files/big-shoulders-latin-wght-normal.woff2?url'
import bricolageGrotesqueExt from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-ext-wght-normal.woff2?url'
import bricolageGrotesque from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?url'
import frauncesExt from '@fontsource-variable/fraunces/files/fraunces-latin-ext-wght-normal.woff2?url'
import fraunces from '@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2?url'
import interExt from '@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2?url'
import inter from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url'
import jetbrainsMonoExt from '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-ext-wght-normal.woff2?url'
import jetbrainsMono from '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2?url'
import newsreaderExt from '@fontsource-variable/newsreader/files/newsreader-latin-ext-wght-normal.woff2?url'
import newsreader from '@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2?url'
import nunitoExt from '@fontsource-variable/nunito/files/nunito-latin-ext-wght-normal.woff2?url'
import nunito from '@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url'
import spaceGroteskExt from '@fontsource-variable/space-grotesk/files/space-grotesk-latin-ext-wght-normal.woff2?url'
import spaceGrotesk from '@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2?url'
import unboundedExt from '@fontsource-variable/unbounded/files/unbounded-latin-ext-wght-normal.woff2?url'
import unbounded from '@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2?url'

/** Latin, then extended Latin. */
const FILES: Record<FontId, [string, string]> = {
  inter: [inter, interExt],
  fraunces: [fraunces, frauncesExt],
  newsreader: [newsreader, newsreaderExt],
  'big-shoulders': [bigShoulders, bigShouldersExt],
  'bricolage-grotesque': [bricolageGrotesque, bricolageGrotesqueExt],
  'space-grotesk': [spaceGrotesk, spaceGroteskExt],
  unbounded: [unbounded, unboundedExt],
  nunito: [nunito, nunitoExt],
  'jetbrains-mono': [jetbrainsMono, jetbrainsMonoExt],
}
const EXTENDED = 'U+0100-02BA, U+1E00-1EFF, U+2020, U+20A0-20C0, U+2C60-2C7F, U+A720-A7FF'

const loading = new Map<FontId, Promise<unknown>>()
function load(id: FontId) {
  const set = (globalThis as unknown as { fonts?: FontFaceSet }).fonts ?? document.fonts
  const found =
    loading.get(id) ??
    Promise.all(
      FILES[id].map(async (url, i) => {
        const face = new FontFace(fontFamily(id), `url(${url})`, {
          weight: FONTS[id].weights.join(' '),
          ...(i === 1 ? { unicodeRange: EXTENDED } : {}),
        })
        await face.load()
        set.add(face)
      }),
    )
  loading.set(id, found)
  // Asked for again next time, rather than missing until the page is loaded anew.
  found.catch(() => loading.delete(id))
  return found
}

/** Fonts must be loaded in the drawing thread before the first draw, or text falls back silently. Inter covers the rest. */
export const fontReady = (id: FontId) => Promise.all([load('inter'), load(id)])
