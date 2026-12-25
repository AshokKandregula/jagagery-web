import type { Page } from '@playwright/test'
import { expect, test } from './fakeApi'
import {
  cancelledCancellation, cashOrder, cashPayment, cashRow, cashTracking, lateCancellation, lateOrder, latePayment,
  paidOrderPayment, seller, TEST_OTP, TEST_PHONE_DIGITS, unpaidRow,
} from './fixtures'
import { snap } from './journey'

// Past orders, from the account page to the details, at both sizes.

async function signInFromOrders(page: Page) {
  await page.goto('/orders')
  await page.getByRole('link', { name: 'Sign in with phone' }).click()
  await page.getByRole('textbox', { name: 'Phone number' }).fill(TEST_PHONE_DIGITS)
  await page.getByRole('button', { name: 'Send secure code' }).click()
  await page.getByRole('textbox', { name: 'Code' }).fill(TEST_OTP)
  await page.getByRole('checkbox', { name: /order fulfilment/ }).check()
  await page.getByRole('button', { name: 'Verify & continue' }).click()
  await expect(page).toHaveURL(/\/orders$/)
}

const noSidewaysScroll = (page: Page) => page.evaluate(
  () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
)

for (const size of [
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 375, height: 812 } },
]) {
  test.describe(`your orders at ${size.name} size`, () => {
    test.use({ viewport: size.viewport })

    test('a customer finds an order and reads what it cost', async ({ page }, testInfo) => {
      await signInFromOrders(page)
      await expect(page.getByRole('article', { name: unpaidRow.code })).toBeVisible()
      await page.getByRole('button', { name: 'Show older orders' }).click()
      const cash = page.getByRole('article', { name: cashRow.code })
      await expect(cash.getByText('₹414.20')).toBeVisible()
      expect(await noSidewaysScroll(page)).toBe(true)
      await snap(page, testInfo, `orders-${size.name}`)

      await cash.getByRole('link', { name: `Details of order ${cashRow.code}` }).click()
      await expect(page.getByRole('region', { name: 'Price' })).toContainText('Cash on delivery fee₹25.00')
      await expect(page.getByRole('region', { name: 'Price' })).toContainText('Total₹414.20')
      await page.getByRole('button', { name: /See certificate/ }).click()
      await expect(page.getByText('Test Mill, Anakapalli')).toBeVisible()
      const help = page.getByRole('region', { name: 'Need to cancel?' })
      await expect(help.getByRole('link', { name: seller.customer_care_phone })).toBeVisible()
      await expect(help.getByRole('link', { name: seller.customer_care_email })).toBeVisible()
      expect(await noSidewaysScroll(page)).toBe(true)
      await snap(page, testInfo, `order-details-${size.name}`)
    })

    test('an unpaid order is paid from the list', async ({ page, api }) => {
      await signInFromOrders(page)
      api.set(`GET /api/orders/${unpaidRow.id}/`, () => ({ status: 200, body: { ...lateOrder, payment_due_at: null } }))
      api.set(`GET /api/orders/${unpaidRow.id}/payment/`, () => ({ status: 200, body: paidOrderPayment }))
      await page.getByRole('button', { name: 'Pay now · ₹389.20' }).click()
      await expect(page.getByText('Order confirmed')).toBeVisible()
      await expect(page.getByRole('heading', { name: unpaidRow.code })).toBeVisible()
      await expect(page.getByText('Total paid')).toBeVisible()
      expect(api.calls('POST /api/payments/')).toEqual([{ order: unpaidRow.id }])
    })

    test('every other state has its own face', async ({ page, api }, testInfo) => {
      await page.goto('/orders')
      await expect(page.getByRole('heading', { name: 'Sign in to see your orders.' })).toBeVisible()
      await snap(page, testInfo, `state-signed-out-${size.name}`)
      await signInFromOrders(page)

      await page.getByRole('link', { name: `Details of order ${unpaidRow.code}` }).click()
      await expect(page.getByRole('button', { name: 'Pay now · ₹389.20' })).toBeVisible()
      await snap(page, testInfo, `state-unpaid-${size.name}`)

      const details = `/api/orders/${cashRow.id}/`
      api.set(`GET ${details}`, () => ({
        status: 200, body: { ...cashOrder, status: 'CANCELLED', status_display: 'Cancelled' },
      }))
      api.set(`GET ${details}payment/`, () => ({
        status: 200, body: { ...cashPayment, payment_state: 'NOT_PAID', payment_state_display: 'Not paid' },
      }))
      api.set(`GET ${details}tracking/`, () => ({ status: 200, body: { ...cashTracking, shipment: null } }))
      api.set(`GET ${details}cancellation/`, () => ({
        status: 200,
        body: { ...cancelledCancellation, refund_state: 'NOTHING_TO_REFUND', cancelled_text: 'Cancelled by the mill' },
      }))
      await page.goto(`/orders/${cashRow.id}`)
      await expect(page.getByText('This order was cancelled.')).toBeVisible()
      await snap(page, testInfo, `state-cancelled-${size.name}`)

      api.set(`GET ${details}`, () => ({ status: 404, body: { detail: 'Order not found.' } }))
      await page.reload()
      await expect(page.getByRole('alert')).toBeVisible()
      await snap(page, testInfo, `state-failed-${size.name}`)

      api.set('GET /api/order-history/', () => ({ status: 200, body: { results: [], next_before: null } }))
      await page.goto('/orders')
      await expect(page.getByRole('heading', { name: 'No orders yet.' })).toBeVisible()
      await snap(page, testInfo, `state-empty-${size.name}`)
    })

    test('a paid order is cancelled with a reason, and its refund is shown', async ({ page, api }, testInfo) => {
      const path = `/api/orders/${unpaidRow.id}/`
      const paid = { ...lateOrder, status_display: 'To pack', payment_due_at: null }
      api.set(`GET ${path}`, () => ({ status: 200, body: paid }))
      api.set(`GET ${path}payment/`, () => ({
        status: 200,
        body: { ...latePayment, payment_state: 'PAID', payment_state_display: 'Paid', cash_on_delivery_amount: null },
      }))
      api.set(`GET ${path}cancellation/`, () => ({ status: 200, body: { ...lateCancellation, refund_amount: '389.20' } }))
      await signInFromOrders(page)
      await page.goto(`/orders/${unpaidRow.id}`)
      await page.getByRole('button', { name: 'Cancel order' }).click()
      await expect(page.getByText('₹389.20 goes back to the way you paid.')).toBeVisible()
      await page.getByRole('radio', { name: 'It takes too long' }).check()
      expect(await noSidewaysScroll(page)).toBe(true)
      await snap(page, testInfo, `cancel-reason-${size.name}`)

      api.set(`GET ${path}`, () => ({ status: 200, body: { ...paid, status: 'CANCELLED', status_display: 'Cancelled' } }))
      api.set(`GET ${path}cancellation/`, () => ({ status: 200, body: cancelledCancellation }))
      await page.getByRole('button', { name: 'Yes, cancel the order' }).click()
      await expect(page.getByText('Refund: ₹389.20 · On its way')).toBeVisible()
      await snap(page, testInfo, `cancelled-${size.name}`)
      expect(api.calls(`POST ${path}cancellation/`)).toEqual([{ reason: 'TOO_SLOW' }])
    })

    test('an unpaid order becomes cash on delivery', async ({ page, api }) => {
      await signInFromOrders(page)
      await page.goto(`/orders/${unpaidRow.id}`)
      const inCash = page.getByRole('button', { name: 'Pay cash on delivery instead · ₹414.20' })
      await expect(inCash).toBeVisible()
      api.set(`GET /api/orders/${unpaidRow.id}/payment/`, () => ({ status: 200, body: cashPayment }))
      await inCash.click()
      await expect(page.getByText('To pay in cash on delivery')).toBeVisible()
      await expect(page.getByRole('button', { name: /Pay/ })).toHaveCount(0)
    })

    test('the account page leads to the orders', async ({ page }, testInfo) => {
      await signInFromOrders(page)
      await page.goto('/account')
      await snap(page, testInfo, `account-${size.name}`)
      await page.getByRole('link', { name: 'Your orders' }).click()
      await expect(page.getByRole('heading', { name: 'Your orders' })).toBeVisible()
    })
  })
}
