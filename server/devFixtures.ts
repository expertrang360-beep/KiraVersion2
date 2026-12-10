import type {
  CartState,
  CustomerProfile,
  OrderRecord,
  Product,
  ProductCategory,
  ProductReview,
} from '../src/types/commerce';

/**
 * DEVELOPMENT-ONLY FIXTURES
 * Strictly gated behind `isDevFixtureMode()` (`NODE_ENV !== 'production' && !isWooRestConfigured()`).
 * Never exposed in production builds when NODE_ENV=production.
 */

export const DEV_CATEGORIES: ProductCategory[] = [
  {
    id: 101,
    name: 'Facial Serums',
    slug: 'facial-serums',
    description: 'Concentrated botanical and clinical active serums formulated for luminosity and barrier repair.',
    count: 2,
    image: {
      id: 1,
      src: '/src/assets/images/product_radiance_serum_1796899661045.jpg',
      alt: 'Kira Secret Facial Serums',
    },
  },
  {
    id: 102,
    name: 'Barrier Creams',
    slug: 'barrier-creams',
    description: 'Deeply nourishing ceramide and botanical butter moisturizers for resilient, supple skin.',
    count: 2,
    image: {
      id: 2,
      src: '/src/assets/images/product_barrier_cream_1796899658666.jpg',
      alt: 'Kira Secret Barrier Creams',
    },
  },
  {
    id: 103,
    name: 'Gentle Cleansers',
    slug: 'gentle-cleansers',
    description: 'pH-balanced amino acid and plant-extract cleansers that purify without stripping.',
    count: 1,
    image: {
      id: 3,
      src: '/src/assets/images/product_botanical_cleanser_1796899660865.jpg',
      alt: 'Kira Secret Gentle Cleansers',
    },
  },
  {
    id: 104,
    name: 'Toners & Essences',
    slug: 'toners-essences',
    description: 'Weightless hydrating mists and soothing botanical essences to prepare skin for treatment.',
    count: 1,
    image: {
      id: 4,
      src: '/src/assets/images/product_silk_toner_1796899660261.jpg',
      alt: 'Kira Secret Toners and Essences',
    },
  },
];

export const DEV_PRODUCTS: Product[] = [
  {
    id: 201,
    name: 'Luminous Botanical C+Niacinamide Serum',
    slug: 'luminous-botanical-c-niacinamide-serum',
    type: 'variable',
    sku: 'KIRA-SRM-01',
    price: '28500',
    regular_price: '32000',
    sale_price: '28500',
    on_sale: true,
    stock_status: 'instock',
    stock_quantity: 24,
    manage_stock: true,
    featured: true,
    average_rating: '4.9',
    rating_count: 2,
    total_sales: 142,
    date_created: '2026-11-01T10:00:00',
    short_description:
      'A silky brightening concentrate pairing stabilized Vitamin C, 5% Niacinamide, and hibiscus extract.',
    description:
      '<p>Formulated for daily radiance without irritation, our Luminous Botanical C+Niacinamide Serum visibly refines uneven tone and supports skin clarity. Suspended in a lightweight squalane and rosewater base for immediate absorption.</p>',
    ingredients:
      'Aqua, Ascorbyl Glucoside, Niacinamide, Glycerin, Squalane, Hibiscus Sabdariffa Flower Extract, Sodium Hyaluronate, Panthenol, Tocopherol.',
    usage_instructions:
      'Apply 3 to 4 drops onto clean, slightly damp skin morning and evening before moisturizer. Follow with broad-spectrum sunscreen during daytime.',
    shipping_info: 'Dispatched within 24–48 business hours. Carefully cushioned in recyclable glass-safe packaging.',
    categories: [{ id: 101, name: 'Facial Serums', slug: 'facial-serums' }],
    images: [
      {
        id: 2011,
        src: '/src/assets/images/product_radiance_serum_1796899661045.jpg',
        alt: 'Luminous Botanical C+Niacinamide Serum amber dropper bottle',
      },
      {
        id: 2012,
        src: '/src/assets/images/editorial_ritual_story_1796899661249.jpg',
        alt: 'Luminous Botanical Serum ritual flatlay',
      },
    ],
    attributes: [
      {
        id: 1,
        name: 'Size',
        slug: 'pa_size',
        variation: true,
        visible: true,
        options: ['30ml', '50ml'],
      },
    ],
    variations: [
      {
        id: 20101,
        sku: 'KIRA-SRM-01-30',
        price: '28500',
        regular_price: '32000',
        sale_price: '28500',
        on_sale: true,
        stock_status: 'instock',
        stock_quantity: 16,
        attributes: [{ name: 'Size', option: '30ml' }],
      },
      {
        id: 20102,
        sku: 'KIRA-SRM-01-50',
        price: '42000',
        regular_price: '42000',
        sale_price: '',
        on_sale: false,
        stock_status: 'instock',
        stock_quantity: 8,
        attributes: [{ name: 'Size', option: '50ml' }],
      },
    ],
    related_ids: [202, 203, 204],
    isDevFixture: true,
  },
  {
    id: 202,
    name: 'Velvet Ceramide Barrier Recovery Cream',
    slug: 'velvet-ceramide-barrier-recovery-cream',
    type: 'variable',
    sku: 'KIRA-CRM-02',
    price: '24000',
    regular_price: '24000',
    sale_price: '',
    on_sale: false,
    stock_status: 'instock',
    stock_quantity: 19,
    manage_stock: true,
    featured: true,
    average_rating: '4.8',
    rating_count: 1,
    total_sales: 118,
    date_created: '2026-10-15T10:00:00',
    short_description:
      'Rich yet breathable multi-ceramide balm engineered to cushion compromised or dry skin.',
    description:
      '<p>Velvet Ceramide Barrier Recovery Cream restores lipid balance with skin-identical Ceramides NP, AP, and EOP alongside unrefined shea esters and colloidal oat. Leaves a calm, satin finish with zero heaviness.</p>',
    ingredients:
      'Aqua, Butyrospermum Parkii Butter, Caprylic/Capric Triglyceride, Ceramide NP, Ceramide AP, Ceramide EOP, Avena Sativa Kernel Flour, Cholesterol, Phytosphingosine.',
    usage_instructions:
      'Warm a pearl-sized amount between fingertips and press gently into face and neck as the final step in your evening or morning hydration ritual.',
    shipping_info: 'Dispatched within 24–48 business hours.',
    categories: [{ id: 102, name: 'Barrier Creams', slug: 'barrier-creams' }],
    images: [
      {
        id: 2021,
        src: '/src/assets/images/product_barrier_cream_1796899658666.jpg',
        alt: 'Velvet Ceramide Barrier Recovery Cream frosted jar',
      },
    ],
    attributes: [
      {
        id: 1,
        name: 'Size',
        slug: 'pa_size',
        variation: true,
        visible: true,
        options: ['50ml', '100ml'],
      },
    ],
    variations: [
      {
        id: 20201,
        sku: 'KIRA-CRM-02-50',
        price: '24000',
        regular_price: '24000',
        sale_price: '',
        on_sale: false,
        stock_status: 'instock',
        stock_quantity: 12,
        attributes: [{ name: 'Size', option: '50ml' }],
      },
      {
        id: 20202,
        sku: 'KIRA-CRM-02-100',
        price: '39500',
        regular_price: '44000',
        sale_price: '39500',
        on_sale: true,
        stock_status: 'instock',
        stock_quantity: 7,
        attributes: [{ name: 'Size', option: '100ml' }],
      },
    ],
    related_ids: [201, 203, 204],
    isDevFixture: true,
  },
  {
    id: 203,
    name: 'Pure Silk Amino Botanical Cleanser',
    slug: 'pure-silk-amino-botanical-cleanser',
    type: 'simple',
    sku: 'KIRA-CLN-03',
    price: '16500',
    regular_price: '16500',
    sale_price: '',
    on_sale: false,
    stock_status: 'instock',
    stock_quantity: 32,
    manage_stock: true,
    featured: true,
    average_rating: '4.9',
    rating_count: 1,
    total_sales: 96,
    date_created: '2026-11-20T10:00:00',
    short_description:
      'Low-foam, pH 5.5 amino acid gel cleanser infused with chamomile hydrosol and white tea.',
    description:
      '<p>Dissolves daily impurities, mineral sunscreen, and excess sebum while respecting the skin microbiome. Rinses clean without tightness, leaving skin soft and receptive to active treatments.</p>',
    ingredients:
      'Aqua, Sodium Cocoyl Glutamate, Glycerin, Anthemis Nobilis Flower Water, Camellia Sinensis Leaf Extract, Betaine, Allantoin.',
    usage_instructions:
      'Massage one to two pumps onto dampened skin for 45 seconds using slow circular motions. Rinse with lukewarm water.',
    shipping_info: 'Dispatched within 24–48 business hours.',
    categories: [{ id: 103, name: 'Gentle Cleansers', slug: 'gentle-cleansers' }],
    images: [
      {
        id: 2031,
        src: '/src/assets/images/product_botanical_cleanser_1796899660865.jpg',
        alt: 'Pure Silk Amino Botanical Cleanser bottle on travertine',
      },
    ],
    attributes: [],
    variations: [],
    related_ids: [204, 201, 202],
    isDevFixture: true,
  },
  {
    id: 204,
    name: 'Dewdrop Rose & Peptide Essence Mist',
    slug: 'dewdrop-rose-peptide-essence-mist',
    type: 'simple',
    sku: 'KIRA-TON-04',
    price: '18500',
    regular_price: '21000',
    sale_price: '18500',
    on_sale: true,
    stock_status: 'instock',
    stock_quantity: 28,
    manage_stock: true,
    featured: false,
    average_rating: '4.7',
    rating_count: 1,
    total_sales: 74,
    date_created: '2026-12-01T10:00:00',
    short_description:
      'Micro-fine hydrating essence mist combining damask rosewater, copper peptides, and ectoin.',
    description:
      '<p>Bridges cleansing and treatment by flooding thirsty skin with humectants and biomimetic peptides. Calms visible redness and enhances serum penetration.</p>',
    ingredients:
      'Rosa Damascena Flower Water, Aqua, Propanediol, Ectoin, Acetyl Hexapeptide-8, Tremella Fuciformis Sporocarp Extract.',
    usage_instructions:
      'Mist generously over face and neck after cleansing, or throughout the day whenever skin feels dehydrated.',
    shipping_info: 'Dispatched within 24–48 business hours.',
    categories: [{ id: 104, name: 'Toners & Essences', slug: 'toners-essences' }],
    images: [
      {
        id: 2041,
        src: '/src/assets/images/product_silk_toner_1796899660261.jpg',
        alt: 'Dewdrop Rose and Peptide Essence Mist glass spray bottle',
      },
    ],
    attributes: [],
    variations: [],
    related_ids: [201, 202, 203],
    isDevFixture: true,
  },
  {
    id: 205,
    name: 'Overnight Cellular Renewal Bakuchiol Oil-Serum',
    slug: 'overnight-cellular-renewal-bakuchiol-oil-serum',
    type: 'simple',
    sku: 'KIRA-SRM-05',
    price: '31000',
    regular_price: '31000',
    sale_price: '',
    on_sale: false,
    stock_status: 'instock',
    stock_quantity: 14,
    manage_stock: true,
    featured: true,
    average_rating: '5.0',
    rating_count: 1,
    total_sales: 65,
    date_created: '2026-12-05T10:00:00',
    short_description:
      'Plant-derived retinol alternative with 1% pure Bakuchiol, marula oil, and sea buckthorn.',
    description:
      '<p>Encourages overnight cellular turnover and visibly smooths fine texture without retinoid sensitivity. Safe for delicate skin barriers.</p>',
    ingredients:
      'Sclerocarya Birrea Seed Oil, Simmondsia Chinensis Seed Oil, Bakuchiol (1%), Hippophae Rhamnoides Fruit Oil, Bisabolol.',
    usage_instructions:
      'Press 3 drops over moisturizer at night as the final sealing step in your evening ritual.',
    shipping_info: 'Dispatched within 24–48 business hours.',
    categories: [{ id: 101, name: 'Facial Serums', slug: 'facial-serums' }],
    images: [
      {
        id: 2051,
        src: '/src/assets/images/editorial_ritual_story_1796899661249.jpg',
        alt: 'Overnight Cellular Renewal Bakuchiol Oil-Serum',
      },
    ],
    attributes: [],
    variations: [],
    related_ids: [201, 202, 204],
    isDevFixture: true,
  },
  {
    id: 206,
    name: 'Cloud Restorative Night Mask',
    slug: 'cloud-restorative-night-mask',
    type: 'simple',
    sku: 'KIRA-CRM-06',
    price: '26500',
    regular_price: '26500',
    sale_price: '',
    on_sale: false,
    stock_status: 'outofstock',
    stock_quantity: 0,
    manage_stock: true,
    featured: false,
    average_rating: '4.8',
    rating_count: 0,
    total_sales: 52,
    date_created: '2026-09-10T10:00:00',
    short_description:
      'Intensive overnight sleeping balm with madecassoside, peptides, and centella asiatica.',
    description:
      '<p>Formulated to visibly calm stressed complexions overnight and replenish moisture reserves while you sleep.</p>',
    categories: [{ id: 102, name: 'Barrier Creams', slug: 'barrier-creams' }],
    images: [
      {
        id: 2061,
        src: '/src/assets/images/product_barrier_cream_1796899658666.jpg',
        alt: 'Cloud Restorative Night Mask jar',
      },
    ],
    attributes: [],
    variations: [],
    related_ids: [202, 205],
    isDevFixture: true,
  },
];

export const DEV_REVIEWS: ProductReview[] = [
  {
    id: 501,
    product_id: 201,
    product_name: 'Luminous Botanical C+Niacinamide Serum',
    reviewer: 'Development Fixture Review',
    review: 'Sample fixture review shown only in development mode prior to live WooCommerce connection.',
    rating: 5,
    date_created: '2026-11-28T14:20:00',
    verified: true,
    status: 'approved',
  },
];

// In-memory development cart/order/customer stores (strictly unused in production)
export const devCartStore = new Map<string, CartState>();
export const devOrdersStore = new Map<number, OrderRecord>();
export const devCustomerStore = new Map<string, CustomerProfile & { passwordHash: string }>();

let nextDevOrderId = 1042;
export function allocateDevOrderId(): number {
  nextDevOrderId += 1;
  return nextDevOrderId;
}

export function createEmptyDevCart(): CartState {
  return {
    items: [],
    item_count: 0,
    coupons: [],
    shipping_rates: [
      {
        rate_id: 'flat_rate:1',
        name: 'Standard Courier Delivery',
        description: '2–4 business days',
        price: '3500',
        selected: true,
      },
      {
        rate_id: 'flat_rate:2',
        name: 'Express Priority Delivery',
        description: 'Next business day in metro areas',
        price: '6500',
        selected: false,
      },
    ],
    selected_shipping_rate: 'flat_rate:1',
    currency: {
      code: 'NGN',
      symbol: '₦',
      minor_unit: 0,
    },
    totals: {
      subtotal: '0',
      discount_total: '0',
      shipping_total: '0',
      tax_total: '0',
      total: '0',
    },
    source: 'development-fixture',
  };
}
