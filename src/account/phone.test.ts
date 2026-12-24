import { describe, expect, it } from 'vitest'
import { isIndianMobile, nationalDigits } from './phone'

describe('Indian mobile numbers', () => {
  it.each([
    ['9845022319', '9845022319'],
    ['98450 22319', '9845022319'],
    ['+91 98450-22319', '9845022319'],
    ['919845022319', '9845022319'],
    ['09845022319', '9845022319'],
    ['9145022319', '9145022319'],
    ['98450223199', '9845022319'],
    ['', ''],
  ])('reads %j as %j', (typed, digits) => {
    expect(nationalDigits(typed)).toBe(digits)
  })

  it('knows a mobile number from other digits', () => {
    expect(isIndianMobile('9845022319')).toBe(true)
    expect(isIndianMobile('6000000000')).toBe(true)
    expect(isIndianMobile('5845022319')).toBe(false)
    expect(isIndianMobile('984502231')).toBe(false)
  })
})
