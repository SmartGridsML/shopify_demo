// Deterministic seed data for the mock Shopify API
// Uses seedrandom for reproducibility across runs

import Seedrandom from 'seedrandom';

const rng = new Seedrandom('shopify-ops-toolkit-seed-42');

function rand(min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function pick(arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function randFloat(min, max, decimals = 2) {
  return parseFloat((rng() * (max - min) + min).toFixed(decimals));
}

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  // Vary the time within the day
  d.setHours(rand(0, 23), rand(0, 59), rand(0, 59), 0);
  return d.toISOString();
}

const FIRST_NAMES = ['Alice', 'Bob', 'Carol', 'David', 'Emma', 'Frank', 'Grace', 'Hank', 'Iris', 'Jack', 'Kate', 'Liam', 'Mia', 'Noah', 'Olivia', 'Paul', 'Quinn', 'Rose', 'Sam', 'Tina'];
const LAST_NAMES = ['Smith', 'Jones', 'Brown', 'Wilson', 'Taylor', 'Davis', 'Clark', 'Lewis', 'Walker', 'Hall'];
const DOMAINS = ['gmail.com', 'hotmail.com', 'yahoo.com', 'outlook.com', 'icloud.com'];
const FINANCIAL_STATUSES = ['paid', 'paid', 'paid', 'paid', 'pending', 'refunded', 'partially_refunded'];
const FULFILLMENT_STATUSES = ['fulfilled', 'fulfilled', 'unfulfilled', 'partial', null];
const RISK_LEVELS = ['low', 'low', 'low', 'low', 'medium', 'high'];
const CITIES = ['London', 'Berlin', 'Amsterdam', 'Paris', 'Madrid', 'Rome', 'Vienna', 'Zurich', 'Stockholm', 'Copenhagen'];
const COUNTRY_CODES = ['GB', 'DE', 'NL', 'FR', 'ES', 'IT', 'AT', 'CH', 'SE', 'DK'];
const CURRENCIES = ['EUR', 'EUR', 'EUR', 'EUR', 'GBP', 'USD'];

const PRODUCT_TITLES = [
  'Ergonomic Office Chair', 'Standing Desk Pro', 'Mechanical Keyboard', 'Ultra-wide Monitor',
  'Webcam HD 4K', 'USB-C Hub 7-in-1', 'Noise Cancelling Headphones', 'LED Desk Lamp',
  'Wireless Mouse', 'Laptop Stand Adjustable', 'Bamboo Desk Organiser', 'Cable Management Kit',
  'Monitor Arm Dual', 'Anti-fatigue Mat', 'Smart Power Strip', 'Blue Light Glasses',
  'Portable SSD 1TB', 'Stream Deck Mini', 'Ring Light 18"', 'Green Screen Kit',
  'Podcast Microphone', 'Speaker Stereo Compact', 'Wrist Rest Ergonomic', 'Footrest Adjustable',
  'Whiteboard Magnetic'
];

const PRODUCT_TYPES = ['Furniture', 'Electronics', 'Accessories', 'Lighting', 'Storage'];
const VENDORS = ['ErgoTech', 'DeskMaster', 'KeyZen', 'LumioGear', 'ProSetup'];

// Generate 25 products
export const products = PRODUCT_TITLES.map((title, i) => {
  const basePrice = randFloat(29.99, 599.99);
  const variantCount = rand(1, 3);
  const variants = Array.from({ length: variantCount }, (_, vi) => ({
    id: 9000000000 + i * 10 + vi,
    product_id: 8000000000 + i,
    title: variantCount === 1 ? 'Default Title' : pick(['Small', 'Medium', 'Large', 'Black', 'White', 'Silver']),
    price: (basePrice + vi * 20).toFixed(2),
    sku: `SKU-${String(i + 1).padStart(3, '0')}-${vi + 1}`,
    inventory_quantity: rand(0, 50),
    inventory_management: 'shopify',
    inventory_policy: 'deny',
    created_at: daysAgo(rand(30, 180)),
    updated_at: daysAgo(rand(1, 30)),
  }));

  return {
    id: 8000000000 + i,
    title,
    handle: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
    body_html: `<p>Premium quality ${title.toLowerCase()} for your workspace.</p>`,
    vendor: pick(VENDORS),
    product_type: pick(PRODUCT_TYPES),
    created_at: daysAgo(rand(30, 180)),
    updated_at: daysAgo(rand(1, 30)),
    published_at: daysAgo(rand(30, 180)),
    status: 'active',
    tags: '',
    variants,
    image: null,
    images: [],
  };
});

// Build a customer pool (some repeat customers)
const CUSTOMER_COUNT = 80;
const customers = Array.from({ length: CUSTOMER_COUNT }, (_, i) => {
  const firstName = pick(FIRST_NAMES);
  const lastName = pick(LAST_NAMES);
  const cityIdx = rand(0, CITIES.length - 1);
  return {
    id: 7000000000 + i,
    first_name: firstName,
    last_name: lastName,
    email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}${i}@${pick(DOMAINS)}`,
    orders_count: 0, // will be incremented
    city: CITIES[cityIdx],
    country_code: COUNTRY_CODES[cityIdx],
  };
});

// Generate ~120 orders spread over the last 14 days
let orderIdCounter = 6000000000;
let orderNameCounter = 1001;

export const orders = Array.from({ length: 120 }, (_, i) => {
  const customer = customers[rand(0, CUSTOMER_COUNT - 1)];
  customer.orders_count++;

  const lineItemCount = rand(1, 4);
  const lineItems = Array.from({ length: lineItemCount }, (_, li) => {
    const product = products[rand(0, products.length - 1)];
    const variant = product.variants[rand(0, product.variants.length - 1)];
    const qty = rand(1, 3);
    return {
      id: 5000000000 + i * 10 + li,
      title: product.title,
      quantity: qty,
      price: variant.price,
      sku: variant.sku,
      variant_id: variant.id,
      product_id: product.id,
      fulfillment_status: null,
      total_discount: '0.00',
    };
  });

  const subtotal = lineItems.reduce((sum, li) => sum + parseFloat(li.price) * li.quantity, 0);
  const taxRate = 0.2;
  const totalTax = parseFloat((subtotal * taxRate).toFixed(2));
  const totalPrice = parseFloat((subtotal + totalTax).toFixed(2));
  const currency = pick(CURRENCIES);
  const financialStatus = pick(FINANCIAL_STATUSES);
  const riskLevel = pick(RISK_LEVELS);
  const createdAt = daysAgo(rand(0, 13));

  const id = orderIdCounter++;
  const name = `#${orderNameCounter++}`;

  return {
    id,
    name,
    email: customer.email,
    created_at: createdAt,
    updated_at: createdAt,
    closed_at: null,
    number: orderNameCounter - 1001,
    note: null,
    token: `token-${id}`,
    gateway: pick(['stripe', 'paypal', 'shopify_payments']),
    test: true,
    total_price: totalPrice.toFixed(2),
    subtotal_price: subtotal.toFixed(2),
    total_weight: rand(100, 5000),
    total_tax: totalTax.toFixed(2),
    taxes_included: false,
    currency,
    financial_status: financialStatus,
    confirmed: true,
    total_discounts: '0.00',
    buyer_accepts_marketing: rand(0, 1) === 1,
    cancel_reason: null,
    cancelled_at: null,
    cart_token: null,
    checkout_token: null,
    reference: null,
    user_id: null,
    location_id: null,
    source_identifier: null,
    source_url: null,
    processed_at: createdAt,
    fulfillment_status: pick(FULFILLMENT_STATUSES),
    tags: riskLevel === 'high' ? 'fraud-risk' : '',
    contact_email: customer.email,
    order_status_url: `https://example.myshopify.com/orders/${id}/authenticate`,
    risk_level: riskLevel, // non-standard field included for convenience
    customer: {
      id: customer.id,
      first_name: customer.first_name,
      last_name: customer.last_name,
      email: customer.email,
      orders_count: customer.orders_count,
    },
    billing_address: {
      first_name: customer.first_name,
      last_name: customer.last_name,
      address1: `${rand(1, 999)} Main St`,
      city: customer.city,
      country: customer.country_code,
      zip: `${rand(10000, 99999)}`,
    },
    shipping_address: null,
    line_items: lineItems,
    shipping_lines: [],
    tax_lines: [{ title: 'VAT', rate: taxRate, price: totalTax.toFixed(2) }],
    refunds: financialStatus === 'refunded' ? [{ id: rand(1e9, 9e9), created_at: createdAt }] : [],
  };
});

// Sort orders by created_at DESC (as Shopify does by default)
orders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
