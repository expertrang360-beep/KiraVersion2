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

export interface ProductDimensions {
  length: string;
  width: string;
  height: string;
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
  weight?: string;
  dimensions?: ProductDimensions;
  shipping_class?: string;
  shipping_class_id?: number;
  virtual?: boolean;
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
  weight?: string;
  formatted_weight?: string;
  dimensions?: ProductDimensions;
  formatted_dimensions?: string;
  shipping_class?: string;
  shipping_class_id?: number;
  virtual?: boolean;
  shipping_required?: boolean;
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
  product_slug?: string;
  product_image?: string;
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
  virtual?: boolean;
}

export interface CartCoupon {
  code: string;
  discount_type: string;
  discount_amount: string;
}

export interface ShippingDestination {
  address_1?: string;
  address_2?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string;
}

export interface ShippingRate {
  rate_id: string;
  package_id?: number;
  method_id?: string;
  instance_id?: number | string;
  name: string;
  description?: string;
  delivery_time?: string;
  price: string;
  taxes?: string;
  currency_code?: string;
  currency_symbol?: string;
  selected: boolean;
}

export interface ShippingPackage {
  package_id: number;
  name: string;
  destination: ShippingDestination;
  items?: Array<{ key: string; name: string; quantity: number }>;
  rates: ShippingRate[];
}

export interface ShippingRatesResponse {
  cart: CartState;
  cartToken: string;
  needsShipping: boolean;
  hasCalculatedShipping: boolean;
  shippingPackages: ShippingPackage[];
  rates: ShippingRate[];
  selectedRateId: string | null;
  destination: ShippingDestination;
  formattedWeight?: string;
  freeShippingNotice?: string;
  unavailableReason?: string;
}

export interface WooFlexibleShippingSetup {
  pluginDetected: boolean;
  pluginName?: string;
  pluginVersion?: string;
  isPro?: boolean;
  weightUnit?: string;
  dimensionUnit?: string;
  shippingClasses: Array<{
    id: number;
    name: string;
    slug: string;
    count: number;
  }>;
  zones: Array<{
    id: number;
    name: string;
    locations: Array<{ code: string; type: string }>;
    methods: Array<{
      id: number;
      instance_id: number;
      title: string;
      method_id: string;
      method_title?: string;
      enabled: boolean;
      hasRules?: boolean;
      rulesCount?: number;
      calculationMethod?: string;
    }>;
  }>;
}

export interface CartState {
  items: CartItem[];
  item_count: number;
  coupons: CartCoupon[];
  shipping_rates: ShippingRate[];
  shipping_packages?: ShippingPackage[];
  selected_shipping_rate: string | null;
  needs_shipping?: boolean;
  has_calculated_shipping?: boolean;
  items_weight?: string;
  formatted_weight?: string;
  free_shipping_notice?: string;
  shipping_address?: CustomerAddress;
  billing_address?: CustomerAddress;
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
  display_name?: string;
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

export interface OrderNote {
  id: number;
  date_created: string;
  note: string;
  customer_note: boolean;
  author?: string;
}

export interface OrderDownloadItem {
  download_id: string;
  download_name: string;
  product_id: number;
  product_name: string;
  downloads_remaining: string;
  access_expires: string;
  order_id: number;
}

export interface CustomerDownload {
  download_id: string;
  product_id: number;
  product_name: string;
  download_name: string;
  order_id: number;
  downloads_remaining: string;
  access_expires: string;
  file_name?: string;
}

export interface OrderShippingLine {
  id?: number;
  method_id: string;
  method_title: string;
  total: string;
}

export interface OrderRecord {
  id: number;
  number: string;
  order_key?: string;
  customer_id?: number;
  status: string;
  needs_payment?: boolean;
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
  shipping_lines?: OrderShippingLine[];
  total_weight?: string;
  formatted_weight?: string;
  notes?: OrderNote[];
  downloads?: OrderDownloadItem[];
  isDevFixture?: boolean;
}

export interface PaginatedOrdersResult {
  orders: OrderRecord[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
}

export interface SavedPaymentMethod {
  id: number;
  gateway_id: string;
  type: string;
  last4?: string;
  brand?: string;
  expiry_month?: string;
  expiry_year?: string;
  is_default: boolean;
  label: string;
}

export interface PaymentTokenCapabilities {
  supported: boolean;
  reason: string;
  supportedGateways: Array<{
    id: string;
    title: string;
    supportsTokenization: boolean;
  }>;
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

export type CurrencyCode = 'NGN' | 'USD';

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

export interface SearchSuggestionProduct {
  id: number;
  name: string;
  slug: string;
  sku: string;
  price: string;
  regular_price: string;
  on_sale: boolean;
  stock_status: 'instock' | 'outofstock' | 'onbackorder';
  image: string;
  category: string;
}

export interface SearchSuggestionResponse {
  query: string;
  totalMatched: number;
  products: SearchSuggestionProduct[];
  categories: Array<{
    id: number;
    name: string;
    slug: string;
    count: number;
  }>;
  popularQueries: string[];
}

export interface PublicAnalyticsConfig {
  trackingEnabled: boolean;
  gaMeasurementId: string;
  googleSiteVerification: string;
  updatedAt: string;
}

export type AnalyticsEventType =
  | 'page_view'
  | 'search'
  | 'product_view'
  | 'add_to_cart'
  | 'begin_checkout'
  | 'purchase'
  | 'whatsapp_click';

export interface AdminAnalyticsSnapshot {
  generatedAt: string;
  rangeDays: number;
  config: PublicAnalyticsConfig;
  summary: {
    pageViews: number;
    uniqueSessions: number;
    productViews: number;
    searches: number;
    zeroResultSearches: number;
    addToCarts: number;
    checkoutsStarted: number;
    purchases: number;
    trackedRevenueNgn: number;
    wooOrdersCount: number;
    wooRevenueNgn: number;
    averageOrderValueNgn: number;
    conversionRatePct: number;
    whatsappClicks: number;
  };
  funnel: Array<{
    stage: string;
    count: number;
    pctOfTop: number;
  }>;
  dailySeries: Array<{
    date: string;
    label: string;
    pageViews: number;
    searches: number;
    addToCarts: number;
    orders: number;
    revenueNgn: number;
  }>;
  topPages: Array<{
    path: string;
    views: number;
    uniqueSessions: number;
  }>;
  topSearches: Array<{
    query: string;
    count: number;
    avgResults: number;
    zeroResultCount: number;
  }>;
  zeroResultQueries: Array<{
    query: string;
    count: number;
    lastSearchedAt: string;
  }>;
  topProducts: Array<{
    productId: number;
    name: string;
    slug: string;
    views: number;
    addToCarts: number;
  }>;
  topReferrers: Array<{
    source: string;
    visits: number;
  }>;
  deviceBreakdown: {
    mobile: number;
    tablet: number;
    desktop: number;
  };
  paymentChannelMix: Array<{
    method: string;
    orders: number;
    revenueNgn: number;
  }>;
  seoHealth: {
    siteUrl: string;
    sitemapUrlCount: number;
    robotsConfigured: boolean;
    openSearchConfigured: boolean;
    googleVerificationConfigured: boolean;
    gaConfigured: boolean;
  };
}


