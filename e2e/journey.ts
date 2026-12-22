import type { Locator, Page, TestInfo } from '@playwright/test'
import { expect } from './fakeApi'
import { TEST_OTP, TEST_PHONE_DIGITS, lot } from './fixtures'

// Steps of the customer journey shared by the browser tests, driven the way a
// customer does it: by role and visible label.

/** Attach a named full-page screenshot to the test report. */
export async function snap(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
}

/** The shell's lot banner has loaded, so no late re-render changes the page. */
export async function shellReady(page: Page) {
  await expect(page.getByText(`Open lot ${lot.code} · 412 kg remaining`)).toBeVisible()
}

/** One label/value row of an order summary card. */
export function summaryRow(card: Locator, label: string | RegExp): Locator {
  return card.locator(':scope > div').filter({ has: card.page().getByText(label, { exact: true }) })
}

export function summaryCard(page: Page, heading: string): Locator {
  return page.locator('aside').filter({ has: page.getByRole('heading', { name: heading }) })
}

/** Open the 500 g block and add `quantity` packs to the bag. */
export async function addBlocksToBag(page: Page, quantity: number) {
  await page.goto('/shop/1')
  await expect(page.getByRole('heading', { name: 'Classic Jaggery Block', level: 1 })).toBeVisible()
  for (let i = 1; i < quantity; i += 1) await page.getByRole('button', { name: 'Increase quantity' }).click()
  await page.getByRole('button', { name: /^Add to bag/ }).click()
  await expect(page.getByText('Added to your bag.')).toBeVisible()
}

/** Sign in with the phone code; the app then opens checkout. */
export async function signIn(page: Page) {
  await page.goto('/account')
  await page.getByRole('textbox', { name: 'Phone number' }).fill(TEST_PHONE_DIGITS)
  await page.getByRole('button', { name: 'Send secure code' }).click()
  await page.getByRole('textbox', { name: 'Code' }).fill(TEST_OTP)
  await page.getByRole('checkbox', { name: /order fulfilment/ }).check()
  await page.getByRole('button', { name: 'Verify & continue' }).click()
  await expect(page).toHaveURL(/\/checkout$/)
}

/** Two 500 g blocks in the bag, signed in, at the review step of checkout. */
export async function reachReview(page: Page, coupon?: string) {
  await addBlocksToBag(page, 2)
  await signIn(page)
  await fillAddress(page)
  await page.getByRole('button', { name: 'Continue to payment' }).click()
  if (coupon) await page.getByRole('textbox', { name: /Harvest code/ }).fill(coupon)
  await page.getByRole('button', { name: 'Review order' }).click()
}

/** Fill the delivery address (state is prefilled) and move to payment. */
export async function fillAddress(page: Page) {
  await page.getByLabel('Full name', { exact: true }).fill('Test Customer')
  await page.getByLabel('Phone', { exact: true }).fill(`+91${TEST_PHONE_DIGITS}`)
  await page.getByLabel('Address', { exact: true }).fill('1 Test Street')
  await page.getByLabel('City', { exact: true }).fill('Testpur')
  await page.getByLabel('Pincode', { exact: true }).fill('531001')
}
