import type { Certificate, Customer, CurrentLot, Offer, Order, OrderCancellation, OrderHistoryRow, OrderPayment, Payment, PaymentProof, Product, Seller, Tracking } from '../src/api/client'

// Fake backend data. Every shape follows contract/openapi.yaml in the hub
// (field names, types, decimal strings for money), including fields the
// storefront does not read, so the fake answers exactly what the server does.
// Test data only: no real customer, phone number or token.

// Contract fields the client types leave out because no screen reads them.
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

export const customer: Customer = { id: 31, phone: `+91${TEST_PHONE_DIGITS}`, name: 'Test Customer' }

// Two 500 g blocks with HARVEST10. The server's figures (10% off, GST on the
// discounted value) differ from the bag's preview of ₹427 on purpose, so a
// screen showing them proves it shows the server's numbers.
export const placedOrder: Order = {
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

export const unpaidOrder: Order = {
  ...placedOrder, status_display: 'Awaiting payment', payment_due_at: '2026-12-01T10:15:00+05:30',
}

export const paidPayment: PaymentRead = {
  ...pendingPayment, status: 'PAID', paid_at: '2026-12-01T09:30:05+05:30', provider_ref: 'pay_e2e', checkout: null,
}

// OrderPayment: of the order above once paid, and of the same bag without a coupon in cash.
export const paidOrderPayment: OrderPayment = {
  payment_state: 'PAID', payment_state_display: 'Paid', amount: placedOrder.total, handling_fee: '0.00',
  paid_at: '2026-12-01T09:30:05+05:30', reference: 'pay_e2e', refunds: [], cash_on_delivery_amount: null,
}
export const placedCashOrder: Order = {
  ...placedOrder, payment_method: 'COD', coupon_code: '', discount: '0.00', tax: '18.00', total: '427.00',
  items: [{ ...placedOrder.items[0], taxable_value: '360.00', tax_amount: '18.00' }],
}
export const startedCashPayment: PaymentRead = {
  ...pendingPayment, provider: 'COD', handling_fee: '25.00', amount: '452.00', checkout: null,
}
export const cashDuePayment: OrderPayment = {
  payment_state: 'DUE_ON_DELIVERY', payment_state_display: 'To pay in cash on delivery',
  amount: '452.00', handling_fee: '25.00', paid_at: null, reference: '', refunds: [], cash_on_delivery_amount: null,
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

// --- Your orders and order details ---------------------------------------------
export const unpaidRow: OrderHistoryRow = {
  id: 503, code: 'VAJ-E2E-0503', created_at: '2026-12-03T09:30:00+05:30', status: 'PENDING',
  status_display: 'Awaiting payment', payment_method: 'UPI', payment_due_at: '2026-12-03T10:15:00+05:30',
  payment_state: 'AWAITING_PAYMENT', payment_state_display: 'Not paid yet', amount: '389.20',
  products: [{ name: 'Classic Jaggery Block', form: 'BLOCK', form_display: 'Block', pack_size_grams: 500, quantity: 2 }],
}
export const cashRow: OrderHistoryRow = {
  ...unpaidRow, id: 502, code: 'VAJ-E2E-0502', created_at: '2026-12-02T18:05:00+05:30', status: 'SHIPPED',
  status_display: 'Shipped', payment_method: 'COD', payment_due_at: null,
  payment_state: 'DUE_ON_DELIVERY', payment_state_display: 'To pay in cash on delivery', amount: '414.20',
  products: [
    ...unpaidRow.products,
    {
      name: 'Slow-set festival jaggery with a very long name for a narrow phone', form: 'POWDER',
      form_display: 'Powder', pack_size_grams: 400, quantity: 1,
    },
  ],
}
export const lateOrder: Order = { ...unpaidOrder, id: unpaidRow.id, code: unpaidRow.code, created_at: unpaidRow.created_at }
export const latePayment: OrderPayment = {
  payment_state: 'AWAITING_PAYMENT', payment_state_display: 'Not paid yet',
  amount: '389.20', handling_fee: '0.00', paid_at: null, reference: '', refunds: [],
  cash_on_delivery_amount: '414.20',
}
// OrderCancellation: of an unpaid order, of one already shipped, and after a cancel.
export const lateCancellation: OrderCancellation = {
  can_cancel: true, refund_amount: '0.00', refund_state: null, refund_state_display: '',
  cancelled_at: null, cancelled_text: '',
  reasons: [
    { code: 'CHANGED_MIND', label: 'I changed my mind' },
    { code: 'ORDERED_BY_MISTAKE', label: 'I ordered by mistake' },
    { code: 'WRONG_DETAILS', label: 'The address or phone number is wrong' },
    { code: 'TOO_SLOW', label: 'It takes too long' },
    { code: 'OTHER', label: 'Another reason' },
  ],
}
export const shippedCancellation: OrderCancellation = { ...lateCancellation, can_cancel: false, reasons: [] }
export const cancelledCancellation: OrderCancellation = {
  ...shippedCancellation, refund_amount: '389.20', refund_state: 'ON_ITS_WAY', refund_state_display: 'On its way',
  cancelled_at: '2026-12-04T10:00:00+05:30', cancelled_text: 'Cancelled by you',
}
export const cashOrder: Order = {
  ...placedOrder, id: cashRow.id, code: cashRow.code, status: 'SHIPPED', status_display: 'Shipped',
  payment_method: 'COD', created_at: cashRow.created_at,
}
export const cashPayment: OrderPayment = {
  payment_state: 'DUE_ON_DELIVERY', payment_state_display: 'To pay in cash on delivery',
  amount: '414.20', handling_fee: '25.00', paid_at: null, reference: '', refunds: [],
}
export const cashTracking: Tracking = {
  order: cashOrder.code, status: 'SHIPPED', status_display: 'Shipped', placed_at: cashOrder.created_at,
  items: cashOrder.items,
  shipment: {
    courier: 'Test Courier', awb: 'TC-42', status: 'IN_TRANSIT', status_display: 'In transit',
    expected_delivery: '2026-12-06', delivery_partner_name: '', delivery_partner_phone: '',
    map_latitude: null, map_longitude: null,
    events: [{ id: 5, label: 'Left the mill', detail: 'Anakapalli', happened_at: '2026-12-03T10:00:00+05:30' }],
  },
}
