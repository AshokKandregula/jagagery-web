import { expect, test } from './fakeApi'
import { cashDuePayment, paidPayment, pendingPayment, placedCashOrder, placedOrder, proof, unpaidOrder } from './fixtures'
import { addBlocksToBag, fillAddress, reachReview, signIn, snap, summaryCard, summaryRow } from './journey'

const confirmRoute = `POST /api/payments/${pendingPayment.id}/confirm/`
const orderRoute = `GET /api/orders/${placedOrder.id}/`

for (const viewport of [{ width: 1280, height: 800 }, { width: 375, height: 812 }]) {
  test.describe(`paying online at ${viewport.width} px`, () => {
    test.use({ viewport })

    test('a declined payment keeps the order, and the retry pays the same one', async ({ page, api }, testInfo) => {
      api.razorpay('failed')
      await reachReview(page, 'HARVEST10')
      await page.getByRole('button', { name: 'Pay securely · ₹427' }).click()

      await expect(page.getByRole('alert')).toContainText(
        'Declined by the test bank. You can pay again for the same order.',
      )
      await expect(page).toHaveURL(/\/checkout$/)
      expect(api.calls(confirmRoute)).toEqual([])
      await snap(page, testInfo, 'payment-declined')

      api.razorpay('paid')
      await page.getByRole('button', { name: 'Pay securely · ₹389.20' }).click()
      await expect(page).toHaveURL(new RegExp(`/order/${placedOrder.id}$`))
      await expect(page.getByText('Order confirmed')).toBeVisible()
      expect(api.calls('POST /api/orders/')).toHaveLength(1)
      expect(api.calls(confirmRoute)).toEqual([proof])
    })

    test('an unpaid order can be paid later from its own page', async ({ page, api }, testInfo) => {
      api.set(orderRoute, () => ({ status: 200, body: unpaidOrder }))
      await signIn(page)
      await page.goto(`/order/${placedOrder.id}`)
      await expect(page.getByText('Payment not finished')).toBeVisible()
      await expect(page.getByText('Order confirmed')).toHaveCount(0)
      await snap(page, testInfo, 'order-unpaid')

      api.set(confirmRoute, () => {
        api.set(orderRoute, () => ({ status: 200, body: placedOrder }))
        return { status: 200, body: paidPayment }
      })
      await page.getByRole('button', { name: 'Pay now · ₹389.20' }).click()
      await expect(page.getByText('Order confirmed')).toBeVisible()
      expect(api.calls(confirmRoute)).toEqual([proof])
    })

    test('an amount that cannot be loaded is not guessed, and can be asked for again', async ({ page, api }, testInfo) => {
      api.set(orderRoute, () => ({ status: 200, body: placedCashOrder }))
      api.set(`${orderRoute}payment/`, () => ({ status: 500 }))
      await signIn(page)
      await page.goto(`/order/${placedOrder.id}`)
      await expect(page.getByRole('alert')).toContainText('The amount could not be loaded.')
      await expect(page.getByRole('heading', { name: placedOrder.code })).toBeVisible()
      await expect(page.getByText('₹427.00')).toHaveCount(0)
      await snap(page, testInfo, 'amount-not-loaded')

      api.set(`${orderRoute}payment/`, () => ({ status: 200, body: cashDuePayment }))
      await page.getByRole('button', { name: 'Try again' }).click()
      await expect(summaryRow(summaryCard(page, 'In your order'), 'Total')).toContainText('₹452.00')
      await snap(page, testInfo, 'amount-loaded')
    })
  })
}

test('Razorpay opens with the server\'s order and amount, and nothing about the customer', async ({ page, api }) => {
  api.razorpay('closed')
  await reachReview(page)
  await page.getByRole('button', { name: 'Pay securely · ₹427' }).click()
  await expect(page.getByRole('alert')).toContainText('The payment was not finished.')
  expect(await api.windows()).toEqual([{
    key: 'e2e-key-id-not-real', order_id: 'order_e2e', amount: 38920, currency: 'INR',
    name: 'Verified Anakapalli Jaggery', description: `Order ${placedOrder.code}`,
    prefill: { method: 'upi' }, modal: {},
  }])
})

test('without online payment a customer can still order with cash on delivery', async ({ page, api }, testInfo) => {
  api.set('GET /api/payments/options/', () => ({ status: 200, body: { is_online_available: false } }))
  await addBlocksToBag(page, 2)
  await signIn(page)
  await fillAddress(page)
  await page.getByRole('button', { name: 'Continue to payment' }).click()
  await expect(page.getByText('Online payment is not available right now.')).toBeVisible()
  await expect(page.getByRole('radio', { name: /UPI/ })).toBeDisabled()
  await expect(page.getByRole('radio', { name: /Cash on delivery/ })).toBeChecked()
  await snap(page, testInfo, 'online-not-available')
})

test('a cancelled order says so', async ({ page, api }, testInfo) => {
  api.set(orderRoute, () => ({ status: 200, body: { ...placedOrder, status: 'CANCELLED', status_display: 'Cancelled' } }))
  await signIn(page)
  await page.goto(`/order/${placedOrder.id}`)
  await expect(page.getByText('Order cancelled')).toBeVisible()
  await expect(page.getByRole('button', { name: /Pay now/ })).toHaveCount(0)
  await snap(page, testInfo, 'order-cancelled')
})
