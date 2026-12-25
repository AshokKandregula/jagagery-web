import { expect, test } from './fakeApi'
import { TEST_PHONE_DIGITS, customer } from './fixtures'
import { signIn, snap } from './journey'

for (const [size, viewport] of Object.entries({
  desktop: { width: 1280, height: 800 },
  phone: { width: 375, height: 812 },
})) {
  test.describe(`account at ${size} size`, () => {
    test.use({ viewport })

    test('a customer signs in, sees who is signed in, and signs out', async ({ page, api }, testInfo) => {
      await signIn(page)
      await page.goto('/account')
      await expect(page.getByRole('heading', { name: 'You are signed in' })).toBeVisible()
      await expect(page.getByText(customer.phone)).toBeVisible()
      await snap(page, testInfo, `account-signed-in-${size}`)

      await page.getByRole('button', { name: 'Sign out' }).click()
      await expect(page.getByRole('textbox', { name: 'Phone number' })).toBeVisible()
      expect(api.calls('POST /api/auth/sign-out/')).toHaveLength(1)
      await page.reload()
      await expect(page.getByRole('textbox', { name: 'Phone number' })).toBeVisible()
    })

    test('a limit shows the words of the server and the time left', async ({ page, api }, testInfo) => {
      api.set('POST /api/auth/otp/request/', () => ({
        status: 429,
        body: { detail: 'Too many codes for this number. Please try again later.', retry_after: 1800 },
      }))
      await page.goto('/account')
      await page.getByRole('textbox', { name: 'Phone number' }).fill(TEST_PHONE_DIGITS)
      await page.getByRole('button', { name: 'Send secure code' }).click()
      await expect(page.getByRole('alert')).toHaveText('Too many codes for this number. Please try again later.')
      await expect(page.getByRole('button', { name: /^New code in (30:00|29:5\d)$/ })).toBeDisabled()
      await snap(page, testInfo, `account-limit-${size}`)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    })
  })
}
