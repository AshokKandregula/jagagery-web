import { expect, test } from './fakeApi'
import {
  cashDuePayment, outOfStockError, pendingPayment, placedCashOrder, placedOrder, products, proof, startedCashPayment,
} from './fixtures'
import { addBlocksToBag, fillAddress, reachReview, shellReady, signIn, snap, summaryCard, summaryRow } from './journey'

test.describe('customer checkout journey', () => {
  test('a customer finds a pack, buys two and sees the order the server placed', async ({ page, api }, testInfo) => {
    await page.goto('/')
    await shellReady(page)
    await expect(page.getByRole('heading', { name: 'Jaggery, exactly as it left the kadhai.' })).toBeVisible()
    await snap(page, testInfo, '01-home')

    await page.getByRole('link', { name: 'Shop the catalog' }).click()
    await expect(page.getByText('2 products')).toBeVisible()
    const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Classic Jaggery Block' }) })
    await expect(card.getByText('₹ 180')).toBeVisible()
    await snap(page, testInfo, '02-listing')

    await card.getByRole('link', { name: 'Classic Jaggery Block' }).click()
    await expect(page).toHaveURL(/\/shop\/1$/)
    await expect(page.getByRole('heading', { name: 'Classic Jaggery Block', level: 1 })).toBeVisible()
    await expect(page.getByRole('button', { name: /^500g/ })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Increase quantity' }).click()
    await expect(page.getByRole('button', { name: 'Add to bag · ₹360' })).toBeVisible()
    await snap(page, testInfo, '03-product-detail')

    await page.getByRole('button', { name: 'Add to bag · ₹360' }).click()
    await expect(page.getByRole('link', { name: /^Bag/ })).toHaveText('Bag 2')
    await page.getByRole('link', { name: 'Review bag →' }).click()

    await expect(page.getByRole('heading', { name: 'Bag · 2 items' })).toBeVisible()
    const line = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Classic Jaggery Block' }) })
    await expect(line).toContainText('500g · Block · Current allocation E2E-LOT-01')
    await expect(line.getByRole('button', { name: 'Decrease Classic Jaggery Block' })).toBeVisible()
    await expect(line.getByText('2', { exact: true })).toBeVisible()
    await expect(line.getByText('₹360', { exact: true })).toBeVisible()
    const bagSummary = summaryCard(page, 'Order summary')
    await expect(summaryRow(bagSummary, 'Subtotal')).toContainText('₹360')
    await expect(summaryRow(bagSummary, 'Shipping')).toContainText('₹49')
    await expect(summaryRow(bagSummary, 'GST (estimated)')).toContainText('₹18')
    await expect(summaryRow(bagSummary, 'Total')).toContainText('₹427')
    await expect(page.getByText('HARVEST10')).toBeVisible()
    await snap(page, testInfo, '04-bag')

    await page.getByRole('link', { name: 'Continue to checkout' }).click()
    await expect(page.getByRole('heading', { name: 'Sign in to place your order.' })).toBeVisible()
    await signIn(page)
    expect(api.calls('POST /api/auth/otp/verify/')).toEqual([
      { phone: '+919000000001', code: '123456', consent_fulfilment: true, consent_marketing: false },
    ])

    await expect(page.getByRole('heading', { name: 'Checkout', level: 1 })).toBeVisible()
    await fillAddress(page)
    await snap(page, testInfo, '05-checkout-address')
    await page.getByRole('button', { name: 'Continue to payment' }).click()
    await expect(page.getByRole('radio', { name: /UPI/ })).toBeChecked()
    await page.getByRole('textbox', { name: /Harvest code/ }).fill('harvest10')
    await page.getByRole('button', { name: 'Review order' }).click()
    await expect(page.getByText('1 Test Street, Testpur · 531001')).toBeVisible()
    await snap(page, testInfo, '06-checkout-review')

    // ₹427 is the client's preview before the server prices the order, on
    // purpose: the confirmation below must show the server's ₹389.20 instead.
    await page.getByRole('button', { name: 'Pay securely · ₹427' }).click()

    await expect(page).toHaveURL(new RegExp(`/order/${placedOrder.id}$`))
    await expect(page.getByRole('heading', { name: placedOrder.code })).toBeVisible()
    const paid = summaryCard(page, 'In your order')
    await expect(summaryRow(paid, /^Classic Jaggery Block × 2/)).toContainText('₹360.00')
    await expect(summaryRow(paid, 'Discount')).toContainText('−₹36.00')
    await expect(summaryRow(paid, 'Shipping')).toContainText('₹49.00')
    await expect(summaryRow(paid, 'GST')).toContainText('₹16.20')
    await expect(summaryRow(paid, 'Total paid')).toContainText('₹389.20')
    await expect(page.getByText('We reserved 1.00 kg from lot E2E-LOT-01.')).toBeVisible()
    await expect(page.getByRole('link', { name: /^Bag/ })).toHaveText('Bag 0')
    await snap(page, testInfo, '07-confirmation')

    // The order carries what was chosen, never an amount worked out in the browser.
    expect(api.calls('POST /api/orders/')).toEqual([{
      items: [{ variant: 11, quantity: 2 }],
      address: {
        name: 'Test Customer', phone: '+919000000001', line: '1 Test Street',
        city: 'Testpur', pincode: '531001', state: 'Andhra Pradesh',
      },
      coupon: 'HARVEST10',
      payment_method: 'UPI',
    }])
    expect(api.calls('POST /api/payments/')).toEqual([{ order: placedOrder.id }])
    expect(api.calls(`POST /api/payments/${pendingPayment.id}/confirm/`)).toEqual([proof])
  })

  test('a cash order costs the same on its confirmation as at checkout', async ({ page, api }, testInfo) => {
    api.set('POST /api/orders/', () => ({ status: 201, body: placedCashOrder }))
    api.set('POST /api/payments/', () => ({ status: 201, body: startedCashPayment }))
    api.set(`GET /api/orders/${placedCashOrder.id}/`, () => ({ status: 200, body: placedCashOrder }))
    api.set(`GET /api/orders/${placedCashOrder.id}/payment/`, () => ({ status: 200, body: cashDuePayment }))
    await addBlocksToBag(page, 2)
    await signIn(page)
    await fillAddress(page)
    await page.getByRole('button', { name: 'Continue to payment' }).click()
    await page.getByRole('radio', { name: /Cash on delivery/ }).check()
    await page.getByRole('button', { name: 'Review order' }).click()
    const atCheckout = summaryCard(page, 'Your order')
    await expect(summaryRow(atCheckout, 'Cash handling fee')).toContainText('₹25')
    await expect(summaryRow(atCheckout, 'Preview total')).toContainText('₹452')
    await page.getByRole('button', { name: 'Place COD order · ₹452' }).click()

    await expect(page.getByRole('heading', { name: placedCashOrder.code })).toBeVisible()
    const confirmed = summaryCard(page, 'In your order')
    await expect(summaryRow(confirmed, 'Cash on delivery fee')).toContainText('₹25.00')
    await expect(summaryRow(confirmed, 'Total')).toContainText('₹452.00')
    await expect(page.getByText('Total paid')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Print / save order' })).toBeVisible()
    await snap(page, testInfo, 'confirmation-cash')
  })

  test('an order the server rejects for stock keeps the customer on checkout with the bag intact', async ({ page, api }, testInfo) => {
    api.set('POST /api/orders/', () => ({ status: 400, body: outOfStockError }))
    await reachReview(page)

    await page.getByRole('button', { name: 'Pay securely · ₹427' }).click()

    const alert = page.getByRole('alert')
    await expect(alert).toContainText('We kept your order details.')
    await expect(alert).toContainText('Classic Jaggery Block 500 g does not have enough sellable stock.')
    await expect(page).toHaveURL(/\/checkout$/)
    await expect(page.getByRole('button', { name: 'Pay securely · ₹427' })).toBeEnabled()
    await expect(page.getByRole('link', { name: /^Bag/ })).toHaveText('Bag 2')
    expect(api.calls('POST /api/orders/')).toHaveLength(1)
    expect(api.calls('POST /api/payments/')).toEqual([])
    await snap(page, testInfo, 'checkout-out-of-stock')
  })

  test('an order refused for an expired sign-in asks the customer to sign in and starts no payment', async ({ page, api }, testInfo) => {
    api.set('POST /api/orders/', () => ({ status: 401, body: { detail: 'Invalid token.' } }))
    await reachReview(page)

    await page.getByRole('button', { name: 'Pay securely · ₹427' }).click()

    await expect(page.getByRole('alert')).toContainText('Please sign in to place your order.')
    await expect(page).toHaveURL(/\/checkout$/)
    await expect(page.getByRole('link', { name: /^Bag/ })).toHaveText('Bag 2')
    expect(api.calls('POST /api/orders/')).toHaveLength(1)
    expect(api.calls('POST /api/payments/')).toEqual([])
    await snap(page, testInfo, 'checkout-signed-out')
  })

  test('a payment that cannot start keeps the placed order, and the retry pays it without a second order', async ({ page, api }, testInfo) => {
    api.set('POST /api/payments/', () => ({ status: 503 }))
    await reachReview(page, 'HARVEST10')

    await page.getByRole('button', { name: 'Pay securely · ₹427' }).click()

    await expect(page.getByRole('alert')).toContainText('Order saved, but payment could not start.')
    await expect(page).toHaveURL(/\/checkout$/)
    // From here the button and the summary show the placed order's own total.
    const retry = page.getByRole('button', { name: 'Pay securely · ₹389.20' })
    await expect(retry).toBeVisible()
    await expect(summaryRow(summaryCard(page, 'Your order'), 'Order total')).toContainText('₹389.20')
    await snap(page, testInfo, 'checkout-payment-failed')

    api.set('POST /api/payments/', () => ({ status: 201, body: pendingPayment }))
    await retry.click()

    await expect(page).toHaveURL(new RegExp(`/order/${placedOrder.id}$`))
    expect(api.calls('POST /api/orders/')).toHaveLength(1)
    expect(api.calls('POST /api/payments/')).toEqual([{ order: placedOrder.id }, { order: placedOrder.id }])
    expect(api.calls(`POST /api/payments/${pendingPayment.id}/confirm/`)).toHaveLength(1)
  })

  test('an unknown coupon is refused with an error and nothing is discounted or paid', async ({ page, api }, testInfo) => {
    // A field error from OrderCreateSerializer.validate_coupon, as DRF sends it.
    api.set('POST /api/orders/', () => ({ status: 400, body: { coupon: ['Unknown coupon code.'] } }))
    await reachReview(page, 'NOSUCHCODE')

    await page.getByRole('button', { name: 'Pay securely · ₹427' }).click()

    const alert = page.getByRole('alert')
    await expect(alert).toContainText('We kept your order details.')
    await expect(alert).toContainText('Unknown coupon code.')
    await expect(page).toHaveURL(/\/checkout$/)
    const summary = summaryCard(page, 'Your order')
    await expect(summaryRow(summary, 'Discount')).toHaveCount(0)
    await expect(summaryRow(summary, 'Preview total')).toContainText('₹427')
    expect(api.calls('POST /api/orders/')).toEqual([expect.objectContaining({ coupon: 'NOSUCHCODE' })])
    expect(api.calls('POST /api/payments/')).toEqual([])
    await snap(page, testInfo, 'checkout-unknown-coupon')
  })

  test('a catalog that fails to load shows the failed state, not an empty catalog', async ({ page, api }, testInfo) => {
    api.set('GET /api/products/', () => ({ status: 500, body: { detail: 'Server error.' } }))
    await page.goto('/shop')

    await expect(page.getByRole('alert')).toContainText('We could not read the harvest right now.')
    await expect(page.getByRole('heading', { name: 'No catalog match.' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Classic Jaggery Block' })).toHaveCount(0)
    await snap(page, testInfo, 'listing-failed')

    api.set('GET /api/products/', () => ({ status: 200, body: products }))
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('heading', { name: 'Classic Jaggery Block' })).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('an empty bag offers no way to check out', async ({ page, api }, testInfo) => {
    await page.goto('/bag')
    await expect(page.getByRole('heading', { name: 'Your bag is waiting.' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Continue to checkout' })).toHaveCount(0)
    await snap(page, testInfo, 'bag-empty')

    await signIn(page)
    await expect(page.getByRole('heading', { name: 'Your bag is empty.' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Pay securely|Place COD order/ })).toHaveCount(0)
    await expect(page.getByRole('textbox', { name: 'Full name' })).toHaveCount(0)
    expect(api.calls('POST /api/orders/')).toEqual([])
    await snap(page, testInfo, 'checkout-empty-bag')
  })
})
