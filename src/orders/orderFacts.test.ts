import { describe, expect, it } from 'vitest'
import { formatDay, formatTime, formName, orderSteps, paymentMethodName, productLine } from './orderFacts'

describe('orderFacts', () => {
  it('shows a moment in Indian time, whatever the device is set to', () => {
    expect(formatTime('2026-12-24T09:40:00Z')).toBe('24 Dec 2026, 3:10 pm')
    expect(formatTime('2026-12-24T18:30:00Z')).toBe('25 Dec 2026, 12:00 am')
    expect(formatTime('2026-12-24T12:05:59.123456+05:30')).toBe('24 Dec 2026, 12:05 pm')
  })

  it('shows a plain date as that date', () => {
    expect(formatDay('2027-01-02')).toBe('2 Jan 2027')
  })

  it('shows what it was given when it is no date', () => {
    expect(formatTime('soon')).toBe('soon')
    expect(formatDay('')).toBe('')
  })

  it('knows how far an order is', () => {
    const states = (status: string) => orderSteps(status).map((step) => step.state)
    expect(orderSteps('PENDING').map((step) => step.label)).toEqual(['Placed', 'Packed', 'Shipped', 'Delivered'])
    expect(states('PENDING')).toEqual(['current', 'next', 'next', 'next'])
    expect(states('SHIPPED')).toEqual(['done', 'done', 'current', 'next'])
    expect(states('DELIVERED')).toEqual(['done', 'done', 'done', 'current'])
  })

  it('shows no steps for a cancelled order or a status it does not know', () => {
    expect(orderSteps('CANCELLED')).toEqual([])
    expect(orderSteps('TELEPORTED')).toEqual([])
  })

  it('names forms and payment methods', () => {
    expect(formName('POWDER')).toBe('Powder')
    expect(paymentMethodName('NETBANKING')).toBe('Net banking')
    expect(paymentMethodName('COD')).toBe('Cash on delivery')
    expect(paymentMethodName('WALLET')).toBe('WALLET')
  })

  it('says what was bought in one line', () => {
    expect(productLine({
      name: 'Classic Jaggery', form: 'BLOCK', form_display: 'Block', pack_size_grams: 500, quantity: 2,
    })).toBe('Classic Jaggery · Block 500g\u00a0×\u00a02')
  })
})
