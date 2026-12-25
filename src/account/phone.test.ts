import { describe, expect, it } from 'vitest'
import { indianMobile } from './phone'

describe('indianMobile', () => {
  it.each(['9845022319', '98450 22319', '+91 98450-22319', '919845022319', '09845022319'])(
    'reads %j as one number', (typed) => {
      expect(indianMobile(typed)).toBe('+919845022319')
    },
  )

  it.each(['', '984502231', '98450223199', '5845022319', '+449845022319', '9845022319x'])(
    'refuses %j', (typed) => {
      expect(indianMobile(typed)).toBeNull()
    },
  )
})
