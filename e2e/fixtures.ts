import type { Certificate, Customer, CurrentLot, Offer, Order, Payment, PaymentProof, Product, Seller } from '../src/api/client'

// Fake backend data. Every shape follows contract/openapi.yaml in the hub
// (field names, types, decimal strings for money), including fields the
// storefront does not read, so the fake answers exactly what the server does.
// Test data only: no real customer, phone number or token.

// Contract fields the client types leave out because no screen reads them.
type OrderRead = Order & { ship_phone: string; ship_line: string; ship_pincode: string }
type PaymentRead = Payment & {
  handling_fee: string; provider_ref: string; created_at: string; paid_at: string | null
}

export const TEST_TOKEN = 'e2e-fake-token-not-real'
export const TEST_PHONE_DIGITS = '9000000001'
export const TEST_OTP = '123456'

export const seller: Seller = {
  packer_name: 'Test Packer, Testpur',
  packer_address: '1 Test Road, Testpur 531001',
  customer_care_phone: '+910000000000',
  customer_care_email: 'care@example.com',
  fssai_licence: '00000000000000',
}

export const lot: CurrentLot = {
  id: 7,
  code: 'E2E-LOT-01',
  pressed_on: '2026-11-02',
  best_before: '2027-05-02',
  pressed_kg: '600.00',
  remaining_kg: '412.00',
  purity_note: 'Single boil, no additives',
  sulphur: 'Not detected',
  moisture_pct: '6.5',
  lab: 'Test Lab, Visakhapatnam',
  mill: 'Test Mill, Anakapalli',
  farms: 'Four test farms',
}

export const blockProduct: Product = {
  id: 1,
  name: 'Classic Jaggery Block',
  jaggery_type: 'SUGARCANE',
  jaggery_type_display: 'Sugarcane',
  description: 'Open-pan sugarcane jaggery set in wooden moulds.',
  subtitle: 'Slow-set, iron-boiled block',
  use_cases: ['chai', 'daily'],
  nutrition: { iron: '11.4 mg', sucrose: '72 g' },
  rating: '4.8',
  review_count: 42,
  is_published: true,
  is_available: true,
  gst_rate: '5.00',
  country_of_origin: 'India',
  organic_certificate: null,
  current_lot: lot,
  variants: [
    {
      id: 11, sku: 'BLK-500', form: 'BLOCK', form_display: 'Block', pack_size_grams: 500,
      price: '180.00', mrp: '200.00', unit_price_per_kg: '360.00', is_sample: false, is_active: true,
      is_available: true, available_quantity: 12, current_lot: lot,
    },
    {
      id: 12, sku: 'BLK-1000', form: 'BLOCK', form_display: 'Block', pack_size_grams: 1000,
      price: '340.00', mrp: '380.00', unit_price_per_kg: '340.00', is_sample: false, is_active: true,
      is_available: true, available_quantity: 5, current_lot: lot,
    },
  ],
}

export const powderProduct: Product = {
  id: 2,
  name: 'Jaggery Powder',
  jaggery_type: 'SUGARCANE',
  jaggery_type_display: 'Sugarcane',
  description: 'Fine powder that dissolves in seconds.',
  subtitle: 'For chai and baking',
  use_cases: ['chai', 'baking'],
  nutrition: {},
  rating: '4.6',
  review_count: 18,
  is_published: true,
  is_available: true,
  gst_rate: '5.00',
  country_of_origin: 'India',
  organic_certificate: null,
  current_lot: lot,
  variants: [
    {
      id: 21, sku: 'PWD-400', form: 'POWDER', form_display: 'Powder', pack_size_grams: 400,
      price: '150.00', mrp: '165.00', unit_price_per_kg: '375.00', is_sample: false, is_active: true,
      is_available: true, available_quantity: 20, current_lot: lot,
    },
  ],
}

export const products: Product[] = [blockProduct, powderProduct]

export const offers: Offer[] = [
  { code: 'HARVEST10', percent_off: 10, amount_off: null, min_subtotal: '300.00' },
]

// The verify response is { token, customer } (accounts/views.py); the contract
// still declares it as a bare Customer.
export const customer: Customer = { id: 31, phone: `+91${TEST_PHONE_DIGITS}`, name: 'Test Customer' }

// Two 500 g blocks with HARVEST10. The server's figures (10% off, GST on the
// discounted value) differ from the bag's preview of ₹427 on purpose, so a
// screen showing them proves it shows the server's numbers.
export const placedOrder: OrderRead = {
  id: 501,
  code: 'VAJ-E2E-0501',
  status: 'PENDING',
  status_display: 'To pack',
  payment_method: 'UPI',
  ship_name: 'Test Customer',
  ship_phone: `+91${TEST_PHONE_DIGITS}`,
  ship_line: '1 Test Street',
  ship_city: 'Testpur',
  ship_pincode: '531001',
  ship_state: 'Andhra Pradesh',
  subtotal: '360.00',
  discount: '36.00',
  shipping: '49.00',
  tax: '16.20',
  total: '389.20',
  coupon_code: 'HARVEST10',
  payment_due_at: null,
  reserved_kg: '1.00',
  created_at: '2026-12-01T09:30:00+05:30',
  items: [
    {
      id: 801, variant: 11, variant_sku: 'BLK-500', product_name: 'Classic Jaggery Block',
      form: 'BLOCK', pack_size_grams: 500, lot_code: lot.code, quantity: 2,
      unit_price: '180.00', line_total: '360.00',
      tax_rate: '5.00', taxable_value: '324.00', tax_amount: '16.20',
    },
  ],
}

export const pendingPayment: PaymentRead = {
  id: 9001, order: placedOrder.id, provider: 'RAZORPAY', status: 'PENDING',
  handling_fee: '0.00', amount: placedOrder.total, provider_ref: '',
  created_at: '2026-12-01T09:30:01+05:30', paid_at: null,
  checkout: {
    key_id: 'e2e-key-id-not-real', razorpay_order_id: 'order_e2e', amount_paise: 38920, currency: 'INR',
  },
}

// What Razorpay's window hands back after a payment.
export const proof: PaymentProof = { razorpay_payment_id: 'pay_e2e', razorpay_signature: 'e2e-signature' }

export const unpaidOrder: OrderRead = {
  ...placedOrder, status_display: 'Awaiting payment', payment_due_at: '2026-12-01T10:15:00+05:30',
}

export const paidPayment: PaymentRead = {
  ...pendingPayment, status: 'PAID', paid_at: '2026-12-01T09:30:05+05:30', provider_ref: 'pay_e2e', checkout: null,
}

export const certificate: Certificate = {
  lot: lot.code,
  pressed_on: lot.pressed_on,
  best_before: lot.best_before,
  mill: lot.mill,
  farms: lot.farms,
  sulphur: 'Not detected',
  moisture_pct: '6.5',
  lab: lot.lab,
  report_date: '2026-11-05',
  fssai_licence: '00000000000000',
  production_log: [{ label: 'Pressed', detail: 'Nine-hour boil', happened_on: '2026-11-02' }],
}

// What DRF sends when OrderCreateSerializer.create raises a ValidationError:
// a bare list of messages, with no `detail` key.
export const outOfStockError = ['Classic Jaggery Block 500 g does not have enough sellable stock.']
