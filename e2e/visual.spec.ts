import type { Page } from '@playwright/test'
import { expect, test } from './fakeApi'
import { placedOrder } from './fixtures'
import { addBlocksToBag, shellReady, signIn } from './journey'

// Reference images for the key screens, compared pixel for pixel. Fonts and
// anti-aliasing differ by platform, so references are made and compared on
// Linux in CI only (`npm run e2e:update` in the CI image to refresh them).
test.skip(process.platform !== 'linux', 'reference images are made and compared on Linux in CI')

const SIZES = [
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 375, height: 812 } },
]

const SCREENS: { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    name: 'home',
    open: async (page) => {
      await page.goto('/')
      await expect(page.getByRole('heading', { name: 'Classic Jaggery Block' })).toBeVisible()
    },
  },
  {
    name: 'listing',
    open: async (page) => {
      await page.goto('/shop')
      await expect(page.getByText('2 products')).toBeVisible()
    },
  },
  {
    name: 'product-detail',
    open: async (page) => {
      await page.goto('/shop/1')
      await expect(page.getByRole('heading', { name: 'Classic Jaggery Block', level: 1 })).toBeVisible()
    },
  },
  {
    name: 'bag-filled',
    open: async (page) => {
      await addBlocksToBag(page, 2)
      await page.goto('/bag')
      await expect(page.getByText('HARVEST10')).toBeVisible()
    },
  },
  {
    name: 'bag-empty',
    open: async (page) => {
      await page.goto('/bag')
      await expect(page.getByRole('heading', { name: 'Your bag is waiting.' })).toBeVisible()
    },
  },
  {
    name: 'checkout',
    open: async (page) => {
      await addBlocksToBag(page, 2)
      await signIn(page)
      await expect(page.getByRole('heading', { name: 'Where should it go?' })).toBeVisible()
    },
  },
  {
    name: 'confirmation',
    open: async (page) => {
      await signIn(page)
      await page.goto(`/order/${placedOrder.id}`)
      await expect(page.getByRole('heading', { name: placedOrder.code })).toBeVisible()
      await expect(page.getByText('Verified lot')).toBeVisible()
      await expect(page.getByText('Total paid')).toBeVisible()
    },
  },
]

for (const size of SIZES) {
  test.describe(`visual references at ${size.name} size`, () => {
    test.use({ viewport: size.viewport })

    for (const screen of SCREENS) {
      test(`${screen.name} matches its reference`, async ({ page }) => {
        await screen.open(page)
        await shellReady(page)
        await page.mouse.move(0, 0)
        // A page reached by a click can still hold the scroll of the page before, and the
        // sticky header is drawn where the scroll is.
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
        await expect(page).toHaveScreenshot(`${screen.name}-${size.name}.png`, { fullPage: true })
      })
    }
  })
}
