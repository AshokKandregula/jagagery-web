import type { Page } from '@playwright/test'
import { expect, test } from './fakeApi'
import { placedOrder, unpaidOrder } from './fixtures'
import { addBlocksToBag, fillAddress, signIn } from './journey'

const orderRoute = `GET /api/orders/${placedOrder.id}/`

// Fingers need 44 px (design system). jsdom has no layout, so only a real
// browser can measure this.
const SMALLEST = 44

const shipment = {
  id: 1, courier: 'Test Courier', awb: 'TEST1', status: 'IN_TRANSIT', status_display: 'On its way',
  expected_delivery: null, delivery_partner_name: 'Test Partner', delivery_partner_phone: '',
  map_latitude: null, map_longitude: null, events: [],
}

async function expectTallButtons(page: Page, screen: string) {
  const buttons = page.locator('.btn:visible')
  await expect(buttons.first()).toBeVisible()
  const sizes = await buttons.evaluateAll((all) =>
    all.map((button) => ({ label: button.textContent, height: button.getBoundingClientRect().height })))
  expect(sizes.filter((size) => size.height < SMALLEST), `buttons under ${SMALLEST} px on ${screen}`).toEqual([])
}

for (const width of [375, 1280]) {
  test.describe(`buttons at ${width} px`, () => {
    test.use({ viewport: { width, height: 812 } })

    test('are tall enough on the way to checkout', async ({ page }) => {
      for (const path of ['/', '/shop', '/shop/1', '/bag', '/account', '/wholesale']) {
        await page.goto(path)
        if (path === '/') await expect(page.getByRole('button', { name: 'Add to bag' })).toHaveCount(2)
        await expectTallButtons(page, path)
      }

      await addBlocksToBag(page, 2)
      await page.goto('/bag')
      await expect(page.getByText('HARVEST10')).toBeVisible()
      await expectTallButtons(page, 'a filled bag')

      await signIn(page)
      await expectTallButtons(page, 'the address step')
      await fillAddress(page)
      await page.getByRole('button', { name: 'Continue to payment' }).click()
      await expectTallButtons(page, 'the payment step')
      await page.getByRole('button', { name: 'Review order' }).click()
      await expect(page.getByRole('button', { name: /^Pay securely/ })).toBeVisible()
      await expectTallButtons(page, 'the review step')
    })

    test('are tall enough on every page of an order', async ({ page, api }) => {
      await signIn(page)
      const pages = [
        { order: placedOrder, sign: 'Order confirmed' },
        { order: unpaidOrder, sign: 'Payment not finished' },
        { order: { ...placedOrder, status: 'CANCELLED' as const }, sign: 'Order cancelled' },
      ]
      for (const { order, sign } of pages) {
        api.set(orderRoute, () => ({ status: 200, body: order }))
        await page.goto(`/order/${placedOrder.id}`)
        await expect(page.getByText(sign)).toBeVisible()
        await expectTallButtons(page, sign)
      }

      api.set(`${orderRoute}tracking/`, () => ({ status: 200, body: {
        order: placedOrder.code, status: 'PENDING', status_display: 'To pack',
        placed_at: placedOrder.created_at, items: placedOrder.items, shipment,
      } }))
      await page.goto(`/order/${placedOrder.id}/tracking`)
      await expect(page.getByRole('heading', { name: shipment.delivery_partner_name })).toBeVisible()
      await expectTallButtons(page, 'tracking')
    })
  })
}
