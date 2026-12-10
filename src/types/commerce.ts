export interface ProductImage {
  id: number;
  src: string;
  alt: string;
  name?: string;
}

export interface ProductCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  count: number;
  image?: ProductImage | null;
  parent?: number;
}

export interface ProductAttribute {
  id: number;
  name: string;
  slug?: string;
  variation: boolean;
  visible: boolean;
  options: string[];
}

export interface ProductVariation {
  id: number;
  sku: string;
  price: string;
  regular_price: string;
  sale_price: string;
  on_sale: boolean;
  stock_status: 'instock' | 'outofstock' | 'onbackorder';
  stock_quantity: number | null;
  attributes: Array<{
    id?: number;
    name: string;
    option: string;
  }>;
  image?: ProductImage | null;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  type: 'simple' | 'variable' | 'grouped' | 'external';
  sku: string;
  price: string;
  regular_price: string;
  sale_price: string;
  on_sale: boolean;
  stock_status: 'instock' | 'outofstock' | 'onbackorder';
  stock_quantity: number | null;
  manage_stock: boolean;
  featured: boolean;
  average_rating: string;
  rating_count: number;
  total_sales?: number;
  date_created?: string;
  short_description: string;
  description: string;
  ingredients?: string;
  usage_instructions?: string;
  shipping_info?: string;
  categories: Array<{ id: number; name: string; slug: string }>;
  images: ProductImage[];
  attributes: ProductAttribute[];
  variations: ProductVariation[];
  related_ids: number[];
  isDevFixture?: boolean;
}

export interface ProductReview {
  id: number;
  product_id: number;
  product_name?: string;
  reviewer: string;
  reviewer_email?: string;
  review: string;
  rating: number;
  date_created: string;
  verified: boolean;
  status: 'approved' | 'hold' | 'spam' | 'trash';
}

export interface CartItem {
  key: string;
  id: number;
  variation_id?: number;
  name: string;
  slug: string;
  sku: string;
  quantity: number;
  variation: Array<{ attribute: string; value: string }>;
  image: string;
  price: string;
  line_subtotal: string;
  line_total: string;
  stock_status: 'instock' | 'outofstock' | 'onbackorder';
}

export interface CartCoupon {
  code: string;
  discount_type: string;
  discount_amount: string;
}

export interface ShippingRate {
  rate_id: string;
  name: string;
  description?: string;
  price: string;
  selected: boolean;
}

export interface CartState {
  items: CartItem[];
  item_count: number;
  coupons: CartCoupon[];
  shipping_rates: ShippingRate[];
  selected_shipping_rate: string | null;
  currency: {
    code: string;
    symbol: string;
    minor_unit: number;
  };
  totals: {
    subtotal: string;
    discount_total: string;
    shipping_total: string;
    tax_total: string;
    total: string;
  };
  source: 'woocommerce-store-api' | 'development-fixture';
}

export interface CustomerAddress {
  first_name: string;
  last_name: string;
  company?: string;
  address_1: string;
  address_2?: string;
  city: string;
  state: string;
  postcode?: string;
  country: string;
  email?: string;
  phone?: string;
}

export interface CustomerProfile {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  username: string;
  billing: CustomerAddress;
  shipping: CustomerAddress;
  orders_count?: number;
  isDevFixture?: boolean;
}

export interface OrderLineItem {
  id: number;
  name: string;
  product_id: number;
  variation_id: number;
  quantity: number;
  sku: string;
  total: string;
  price: number;
  image?: string;
}

export interface OrderRecord {
  id: number;
  number: string;
  status: string;
  currency: string;
  currency_symbol: string;
  date_created: string;
  total: string;
  subtotal: string;
  discount_total: string;
  shipping_total: string;
  total_tax: string;
  payment_method: string;
  payment_method_title: string;
  transaction_id: string;
  customer_note?: string;
  billing: CustomerAddress;
  shipping: CustomerAddress;
  line_items: OrderLineItem[];
  isDevFixture?: boolean;
}

export type PaymentMethodType = 'online-gateway' | 'bank_transfer' | 'western_union' | 'custom';

export interface BankAccountDetail {
  id: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  currency: string;
  routingOrSwift?: string;
}

export interface WesternUnionDetails {
  receiverName: string;
  receiverCity: string;
  receiverCountry: string;
  payoutCurrency: string;
  mtcnInstruction: string;
}

export interface PaymentMethodConfig {
  id: string;
  type: PaymentMethodType;
  title: string;
  description: string;
  instructions: string;
  enabled: boolean;
  isDefault?: boolean;
  sortOrder: number;
  supportedCurrencies: string[];
  bankAccounts?: BankAccountDetail[];
  remittanceDetails?: WesternUnionDetails;
}

export interface PaymentConfiguration {
  methods: PaymentMethodConfig[];
  updatedAt: string;
}

export interface PaymentGatewayInfo {
  id: string;
  type?: PaymentMethodType;
  title: string;
  description: string;
  instructions?: string;
  enabled: boolean;
  isDefault?: boolean;
  supportsStoreApi: boolean;
  requiresServerBridge: boolean;
  configured: boolean;
  supportedCurrencies?: string[];
  bankAccounts?: BankAccountDetail[];
  remittanceDetails?: WesternUnionDetails;
  configurationNotes?: string;
}

export interface IntegrationHealthStatus {
  mode: 'live' | 'development-fixture';
  environment: string;
  woocommerce: {
    storeUrlConfigured: boolean;
    restApiConfigured: boolean;
    reachable: boolean;
    storeName?: string;
    currency?: string;
    error?: string;
  };
  nomba: {
    configured: boolean;
    supportsStoreApi: boolean;
    bridgeMode: 'store-api' | 'server-bridge' | 'unconfigured';
    missingVariables: string[];
  };
  wordpressAuth: {
    configured: boolean;
    method: 'jwt-or-wp-rest' | 'woocommerce-bridge' | 'development-fixture';
  };
  webhooks: {
    secretConfigured: boolean;
    endpoints: string[];
  };
}

export type CurrencyCode = 'NGN' | 'USD' | 'GBP' | 'EUR' | 'CAD' | 'GHS' | 'XAF';

export interface CurrencyOption {
  code: CurrencyCode;
  symbol: string;
  name: string;
  locale: string;
  rateFromNgn: number;
  minorUnit: number;
}

export interface CurrencyFeed {
  base: 'NGN';
  updatedAt: string;
  source: 'live-fx' | 'baseline';
  currencies: CurrencyOption[];
}

export interface ShippingMethodRule {
  id: string;
  name: string;
  description: string;
  eta: string;
  baseRateNgn: number;
  freeAboveThreshold: boolean;
  enabled: boolean;
}

export interface ShippingZoneConfig {
  id: string;
  name: string;
  countries: string[];
  states: string[];
  isDefault?: boolean;
  methods: ShippingMethodRule[];
}

export interface ShippingGlobalRules {
  freeShippingEnabled: boolean;
  freeShippingThresholdNgn: number;
  handlingFeeNgn: number;
  estimatedDispatchWindow: string;
  packagingNote: string;
  internationalNotice: string;
}

export interface ShippingConfiguration {
  rules: ShippingGlobalRules;
  zones: ShippingZoneConfig[];
  updatedAt: string;
}

export interface ShippingCalculationResult {
  zoneId: string;
  zoneName: string;
  freeShippingEnabled: boolean;
  freeShippingThresholdNgn: number;
  amountToFreeShippingNgn: number;
  freeShippingUnlocked: boolean;
  estimatedDispatchWindow: string;
  rates: Array<{
    rate_id: string;
    name: string;
    description: string;
    eta: string;
    price: string;
    originalPrice: string;
    isFree: boolean;
  }>;
}

