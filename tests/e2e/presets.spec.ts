import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'

/** Templates and films that people keep as their own, for every product. */
async function create(page: Page, name: string) {
  await page.goto('/#/new')
  await page.getByLabel('Product name').fill(name)
  await page.getByLabel('Android app').check()
  await page.getByRole('button', { name: 'Create and add assets' }).click()
  await page.getByLabel('Drop everything here').setInputFiles(['fixtures/logo.png', 'fixtures/phone-1.png'])
  await expect(page.getByTestId('asset')).toHaveCount(2)
  await page.getByRole('link', { name: 'Show my kits' }).click()
  await page.getByRole('link', { name: 'Open Play Store kit' }).click()
}
const own = (kit: string) => join('test-results-app/home/_templates', kit)
const named = (kit: string, name: string) =>
  readdirSync(own(kit)).filter((file) => JSON.parse(readFileSync(join(own(kit), file), 'utf8')).name === name)

test('a template is renamed for every product, without the changes that were not saved', async ({ page }) => {
  await create(page, 'Namer')
  const current = page.getByRole('region', { name: 'Current template' })
  await page.getByRole('button', { name: 'Save as new template…' }).click()
  await page.getByRole('textbox', { name: 'Template name' }).fill('First name')
  await page.getByRole('button', { name: 'Save template' }).click()
  await expect(current).toContainText('First name · yours')
  const [file] = named('play-store', 'First name')
  const before = JSON.parse(readFileSync(join(own('play-store'), file!), 'utf8'))

  await page.getByLabel('ground', { exact: true }).fill('#123456')
  await expect(current).toContainText('First name · changed')
  await current.getByRole('button', { name: 'Rename…' }).click()
  await page.getByRole('textbox', { name: 'Template name' }).fill('Second name')
  await current.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(current).toContainText('Second name · changed')
  expect(named('play-store', 'Second name')).toEqual([file])
  expect(JSON.parse(readFileSync(join(own('play-store'), file!), 'utf8'))).toEqual({ ...before, name: 'Second name' })

  await create(page, 'Other product')
  await expect(page.getByRole('region', { name: 'My templates' })).toContainText('Second name')
})

test('a changed film is kept, renamed, updated and offered to every product', async ({ page }) => {
  await create(page, 'Filmer')
  const cinematics = page
    .getByRole('navigation', { name: 'Sections' })
    .getByRole('button', { name: 'cinematics', exact: true })
  await cinematics.click()
  await page.getByRole('button', { name: /^Turntable/ }).click()
  const current = page.getByRole('region', { name: 'Current film' })
  const light = page.getByRole('combobox', { name: 'Light' })
  const device = page.getByRole('combobox', { name: 'Device phone' })
  const usual = await light.inputValue()
  await expect(current).not.toContainText('changed')
  await light.selectOption('glow')
  await device.selectOption('android-square')
  await expect(current).toContainText('Turntable · changed')

  await page.getByRole('button', { name: 'Save as new film…' }).click()
  await page.getByRole('textbox', { name: 'Film name' }).fill('Evening')
  await page.getByRole('button', { name: 'Save film' }).click()
  await expect(current).toContainText('Evening · yours')
  await expect(light).toHaveValue('glow')
  await expect(device).toHaveValue('android-square')
  // The film it was made from is as it came.
  await page.getByRole('button', { name: /^Turntable/ }).click()
  await expect(light).toHaveValue(usual)
  await expect(current).not.toContainText('changed')

  const mine = page.getByRole('region', { name: 'My films' })
  await mine.getByRole('button', { name: /^Evening/ }).click()
  await light.selectOption('dark')
  await current.getByRole('button', { name: 'Update film' }).click()
  await expect(current).toContainText('Evening · yours')
  await current.getByRole('button', { name: 'Rename…' }).click()
  await page.getByRole('textbox', { name: 'Film name' }).fill('Night')
  await current.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(current).toContainText('Night · yours')
  const [file] = named('cinematics', 'Night')
  expect(JSON.parse(readFileSync(join(own('cinematics'), file!), 'utf8')).stage.look).toBe('dark')

  await create(page, 'Second filmer')
  await cinematics.click()
  await mine.getByRole('button', { name: /^Night/ }).click()
  await expect(light).toHaveValue('dark')
  await expect(device).toHaveValue('android-square')
  await current.getByRole('button', { name: 'Delete', exact: true }).click()
  await current.getByRole('button', { name: 'Delete for good?' }).click()
  await expect(page.getByRole('button', { name: /^Night/ })).toHaveCount(0)
  expect(named('cinematics', 'Night')).toEqual([])
})
