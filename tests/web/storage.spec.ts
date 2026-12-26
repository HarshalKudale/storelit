import { expect, test } from '@playwright/test'
import { menu, path, projectNamed, remove, saveAs, saved } from '../e2e/pages'
import { add, create, openKit, phones } from './ways'

test('two tabs with one project take over what the other changes', async ({ page, context }) => {
  await create(page, 'Tabs')
  await add(page, ['fixtures/logo.png', phones[0]!])
  await saved(page)
  const other = await context.newPage()
  await other.goto(page.url().replace(/assets$/, 'project'))
  await expect(other.getByLabel('Product name')).toHaveValue('Tabs')

  // Both at the same moment: one of the two saves is refused, takes in the other and comes again.
  await Promise.all([
    page.getByLabel('Headline of phone-1.png', { exact: true }).fill('From the first tab'),
    other.getByLabel('One-line description').fill('From the second tab'),
  ])
  await Promise.all([saved(page), saved(other)])
  for (const tab of [page, other]) {
    await tab.bringToFront()
    await tab.goto(page.url().replace(/assets$/, 'overview'))
    await tab.reload()
    await expect(tab.getByText('From the second tab')).toBeVisible()
    await tab.goto(page.url().replace(/overview$/, 'assets'))
    await expect(tab.getByLabel('Headline of phone-1.png', { exact: true })).toHaveValue('From the first tab')
  }
  // One that is only looked at follows by itself.
  await other.getByLabel('Headline of phone-1.png', { exact: true }).fill('Once more')
  await saved(other)
  await page.bringToFront()
  await expect(page.getByLabel('Headline of phone-1.png', { exact: true })).toHaveValue('Once more')
})

test('a template of one’s own is there for the next project', async ({ page }) => {
  await create(page, 'Own')
  await add(page, ['fixtures/logo.png', ...phones.slice(0, 2)])
  await openKit(page, 'Play Store')
  await page.getByRole('slider', { name: 'Corners' }).fill('0.2')
  await saveAs(page, 'template', 'Rounder')
  await saved(page)

  await create(page, 'Next')
  await add(page, ['fixtures/logo.png', phones[2]!])
  await openKit(page, 'Play Store')
  await page.getByRole('region', { name: 'My templates' }).getByRole('button', { name: 'Rounder' }).click()
  await expect(path(page)).toContainText('Rounder, yours')
  await expect(page.getByRole('slider', { name: 'Corners' })).toHaveValue('0.2')
  await saved(page)
  await page.reload()
  await expect(path(page)).toContainText('Rounder, yours')
  await (await menu(page)).getByRole('button', { name: 'Rename…' }).click()
  await page.getByRole('textbox', { name: 'Template name' }).fill('Roundest')
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(path(page)).toContainText('Roundest, yours')
  await remove(page)
  await expect(page.getByRole('region', { name: 'My templates' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('frame').first()).toBeVisible()
  await expect(page.getByRole('region', { name: 'My templates' })).toHaveCount(0)
})

test('deleting a project asks first, and leaves its copy whole', async ({ page }) => {
  await create(page, 'First')
  await add(page, ['fixtures/logo.png', phones[0]!])
  await saved(page)
  await page.goto('./#/')
  const all = page.getByTestId('project')
  await all.getByRole('button', { name: 'Copy First' }).click()
  await expect(all).toHaveCount(2)
  const copy = all.filter({ hasText: '· Copy' })
  const first = all.filter({ hasNotText: '· Copy' })
  await first.getByRole('button', { name: 'Delete First' }).click()
  await expect(first).toContainText('nothing brings them back')
  await first.getByRole('button', { name: 'Keep it' }).click()
  await expect(all).toHaveCount(2)
  await first.getByRole('button', { name: 'Delete First' }).click()
  await first.getByRole('button', { name: 'Delete for good' }).click()
  await expect(all).toHaveCount(1)
  await page.reload()
  await expect(all).toHaveCount(1)
  await copy.getByRole('link', { name: 'First' }).click()
  await expect(projectNamed(page, 'First')).toBeVisible()
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Assets' }).click()
  await expect(page.getByTestId('asset').getByRole('img')).toHaveCount(2)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('a project that another tab deleted is not made again', async ({ page, context }) => {
  await create(page, 'Gone')
  await add(page, [phones[0]!])
  await saved(page)
  const other = await context.newPage()
  await other.goto('./#/')
  await other.getByRole('button', { name: 'Delete Gone' }).click()
  await other.getByRole('button', { name: 'Delete for good' }).click()
  await expect(other.getByText('None yet.')).toBeVisible()
  await page.getByLabel('Headline of phone-1.png', { exact: true }).fill('Too late')
  await expect(page.getByRole('alert')).toContainText('not saved yet. This project is not in this browser.')
  await other.reload()
  await expect(other.getByText('None yet.')).toBeVisible()
})

test('says so when the browser keeps nothing', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('The operation is insecure.', 'SecurityError')
    }
  })
  await page.goto('./')
  await expect(page.getByRole('alert')).toContainText('This browser does not let Storelit keep anything')
  await create(page, 'Nowhere')
  await expect(page.getByRole('alert')).toContainText('This browser does not let Storelit keep anything')
  await expect(page.getByLabel('Product name')).toHaveValue('Nowhere')
})
