import { expect, test } from '@playwright/test'
import { encodePng } from '../../packages/export/src/png'
import { cell, toDevice } from './pages'

/** A capture that no phone could have made. A square one would be taken for a logo. */
const almostSquare = (name: string, blue: number) => {
  const [width, height] = [1000, 1250]
  const rgba = new Uint8Array(width * height * 4).map((_, i) => [230, 90, blue, 255][i % 4]!)
  return { name, mimeType: 'image/png', buffer: Buffer.from(encodePng(rgba, width, height, false)) }
}

test('a capture of the wrong shape leaves the device as it is, and the panel says which size fits', async ({
  page,
}) => {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill('Square')
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  const drop = page.getByLabel('Drop everything here')
  await drop.setInputFiles([1, 2, 3].map((n) => `fixtures/phone-${n}.png`))
  await expect(page.getByTestId('asset')).toHaveCount(3)
  await drop.setInputFiles([almostSquare('odd-1.png', 60), almostSquare('odd-2.png', 200)])
  await expect(page.getByTestId('asset')).toHaveCount(5)
  // By their size they would be a tablet's, and no phone would show them.
  for (const name of ['odd-1.png', 'odd-2.png'])
    await page.getByLabel(`Device of ${name}`).selectOption('android-round')
  const odd = page.getByText(/“odd-\d\.png” is 1000 × 1250, but the screen of “[^”]+” is \d+ × \d+/)

  await toDevice(page, 'Cinematics', 'Google Pixel Style', 'Trio')
  await expect(odd).toHaveCount(0)
  for (const [place, name] of [
    ['First phone', 'odd-1.png'],
    ['Second phone', 'odd-2.png'],
  ] as const) {
    await cell(page, place, 'Group').click()
    await page.getByRole('button', { name: `Use ${name}` }).click()
  }
  await expect(odd).toHaveCount(2)
  await expect(page.getByRole('alert')).toHaveCount(0)

  // A simple mockup says it once, though each of its sizes shows the capture.
  await toDevice(page, 'Mockups', 'Google Pixel Style', 'Solo')
  await expect(page.getByTestId('frame')).toHaveCount(3)
  await expect(odd).toHaveCount(0)
  await page.getByRole('button', { name: 'Wide 1' }).click()
  await page
    .getByRole('button', { name: /^Screenshot/ })
    .first()
    .click()
  await page.getByRole('button', { name: 'Change…' }).click()
  await page.getByRole('button', { name: 'Use odd-1.png' }).click()
  await expect(odd).toHaveCount(1)
})
