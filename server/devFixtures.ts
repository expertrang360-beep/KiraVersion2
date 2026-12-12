import type {
  CartState,
  CustomerProfile,
  OrderRecord,
  Product,
  ProductCategory,
  ProductReview,
} from "../src/types/commerce";

export const DEV_CATEGORIES: ProductCategory[] = [
  {
    "id": 152,
    "name": "Accessories/KIRASECRET",
    "slug": "accessories",
    "description": "Accessories",
    "count": 267,
    "image": {
      "id": 13038,
      "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/Customers_reviews/2026/01/comment_idScreenshot_1.png",
      "alt": "Accessories/KIRASECRET"
    }
  },
  {
    "id": 289,
    "name": "Concentrate/Serums/Oils",
    "slug": "concentrate-serums",
    "description": "Concentrate/serums",
    "count": 160,
    "image": {
      "id": 12730,
      "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2025/09/1000377743.jpg",
      "alt": "Concentrate/Serums/Oils"
    }
  },
  {
    "id": 162,
    "name": "Soaps",
    "slug": "soaps",
    "description": "",
    "count": 87,
    "image": {
      "id": 12672,
      "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2025/09/1000298864.jpg",
      "alt": "Soaps"
    }
  },
  {
    "id": 190,
    "name": "Tubes",
    "slug": "tubes",
    "description": "",
    "count": 72,
    "image": {
      "id": 13107,
      "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2025/09/1000586012.jpg",
      "alt": "Tubes"
    }
  },
  {
    "id": 182,
    "name": "Organic powders",
    "slug": "organic-powders",
    "description": "",
    "count": 66,
    "image": null
  },
  {
    "id": 160,
    "name": "Lotions/Cream",
    "slug": "lotions-cream",
    "description": "",
    "count": 63,
    "image": {
      "id": 12670,
      "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2025/09/1000298861.png",
      "alt": "Lotions/Cream"
    }
  },
  {
    "id": 191,
    "name": "Supplements",
    "slug": "supplements",
    "description": "",
    "count": 60,
    "image": null
  },
  {
    "id": 310,
    "name": "ORGANIC OILS; Fragrance, preservatives.",
    "slug": "oils-2",
    "description": "Oils",
    "count": 49,
    "image": null
  },
  {
    "id": 171,
    "name": "Face cream",
    "slug": "face-cream",
    "description": "",
    "count": 45,
    "image": null
  },
  {
    "id": 288,
    "name": "Cleansers/Toner",
    "slug": "cleansers",
    "description": "Cleansers",
    "count": 25,
    "image": {
      "id": 12735,
      "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2025/09/1000377814.jpg",
      "alt": "Cleansers/Toner"
    }
  },
  {
    "id": 164,
    "name": "SHOWER GEL/BODY WASH",
    "slug": "shower-gel-body-wash",
    "description": "",
    "count": 23,
    "image": null
  },
  {
    "id": 193,
    "name": "Scrubs",
    "slug": "scrubs",
    "description": "",
    "count": 18,
    "image": null
  },
  {
    "id": 194,
    "name": "Containers",
    "slug": "containers",
    "description": "Containers",
    "count": 17,
    "image": null
  },
  {
    "id": 187,
    "name": "Acids",
    "slug": "acids",
    "description": "Acids",
    "count": 12,
    "image": {
      "id": 12747,
      "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2025/09/1000389919.jpg",
      "alt": "Acids"
    }
  },
  {
    "id": 318,
    "name": "SHOWER GEL/BODY WASH",
    "slug": "shower-gel",
    "description": "Shower Gel",
    "count": 7,
    "image": null
  },
  {
    "id": 185,
    "name": "Butters",
    "slug": "butters",
    "description": "Butters",
    "count": 5,
    "image": {
      "id": 12733,
      "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2025/09/1000377768.jpg",
      "alt": "Butters"
    }
  },
  {
    "id": 195,
    "name": "Extracts",
    "slug": "extracts",
    "description": "Extracts",
    "count": 2,
    "image": null
  },
  {
    "id": 189,
    "name": "MILK",
    "slug": "milk",
    "description": "",
    "count": 2,
    "image": null
  }
];

export const DEV_PRODUCTS: Product[] = [
  {
    "id": 13427,
    "name": "BASE FACE CREAM ACTIVE 500ml To use as your Face Cream Base is already active just add Ur Face Cream Booster and mix and Package 16.907 oz",
    "slug": "base-face-cream-active-500ml-to-use-as-your-face-cream-base-is-already-active-just-add-ur-face-cream-booster-and-mix-and-package",
    "type": "simple",
    "sku": "",
    "price": "130000",
    "regular_price": "150000",
    "sale_price": "130000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "BASE FACE CREAM ACTIVE 500ml To use as your Face Cream Base is already active just add Ur Face Cream Booster and mix and Package",
    "description": "<p>BASE FACE CREAM ACTIVE 500ml To use as your Face Cream Base is already active</p>",
    "categories": [
      {
        "id": 152,
        "name": "Accessories/KIRASECRET",
        "slug": "accessories"
      },
      {
        "id": 171,
        "name": "Face cream",
        "slug": "face-cream"
      }
    ],
    "images": [
      {
        "id": 13426,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/03/1000717219.png",
        "alt": "BASE FACE CREAM ACTIVE 500ml To use as your Face Cream Base is already active just add Ur Face Cream Booster and mix and Package 16.907 oz"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 13743,
    "name": "BIOCOS DARKSPOT CORRECTING TUBE CREAM with VITAMIN C 60ml",
    "slug": "biocos-darkspot-correcting-tube-cream-with-vitamin-c-60ml",
    "type": "simple",
    "sku": "",
    "price": "13000",
    "regular_price": "14000",
    "sale_price": "13000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "BIOCOS DARKSPOT CORRECTING TUBE CREAM with VITAMIN C 60ml",
    "description": "<p>BIOCOS DARKSPOT CORRECTING TUBE CREAM with VITAMIN C 60ml</p>",
    "categories": [
      {
        "id": 190,
        "name": "Tubes",
        "slug": "tubes"
      }
    ],
    "images": [
      {
        "id": 13742,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/05/1001060817.png",
        "alt": "BIOCOS DARKSPOT CORRECTING TUBE CREAM with VITAMIN C 60ml"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 13500,
    "name": "CARAMEL GLOW BODY BRIGHTENING LOTION 2.5Liter Very NOURISHING, Glowing on the skin 84.535 ounces WHOLESALE",
    "slug": "caramel-glow-body-brightening-lotion-2-5liter-very-nourishing-glowing-on-the-skin",
    "type": "simple",
    "sku": "",
    "price": "200000",
    "regular_price": "230000",
    "sale_price": "200000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "CARAMEL GLOW BODY BRIGHTENING LOTION 2.5Liter Very NOURISHING, Glowing on the skin",
    "description": "<p>CARAMEL GLOW BODY BRIGHTENING LOTION 2.5Liter Very NOURISHING, Glowing on the skin</p>",
    "categories": [
      {
        "id": 152,
        "name": "Accessories/KIRASECRET",
        "slug": "accessories"
      }
    ],
    "images": [
      {
        "id": 13499,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/03/1000833293.png",
        "alt": "CARAMEL GLOW BODY BRIGHTENING LOTION 2.5Liter Very NOURISHING, Glowing on the skin 84.535 ounces WHOLESALE"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 13495,
    "name": "COCO GLUCOSIDE 50ML",
    "slug": "coco-glucoside-50ml",
    "type": "simple",
    "sku": "",
    "price": "4000",
    "regular_price": "5000",
    "sale_price": "4000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "COCO GLUCOSIDE 50ML",
    "description": "<p>COCO GLUCOSIDE 50ML</p>",
    "categories": [
      {
        "id": 187,
        "name": "Acids",
        "slug": "acids"
      }
    ],
    "images": [
      {
        "id": 13494,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/03/1000823299.png",
        "alt": "COCO GLUCOSIDE 50ML"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 13491,
    "name": "ETHANOL 50ml",
    "slug": "ethanol-50ml",
    "type": "simple",
    "sku": "",
    "price": "4000",
    "regular_price": "4500",
    "sale_price": "4000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "ETHANOL 50ml",
    "description": "<p>ETHANOL 50ml</p>",
    "categories": [
      {
        "id": 187,
        "name": "Acids",
        "slug": "acids"
      }
    ],
    "images": [
      {
        "id": 13490,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/03/1000823271.png",
        "alt": "ETHANOL 50ml"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 13103,
    "name": "EZANIC AZELAIC ACID 20% GEL 15gram",
    "slug": "ezanic-azelaic-acid-20-gel-15gram",
    "type": "simple",
    "sku": "",
    "price": "14000",
    "regular_price": "15000",
    "sale_price": "14000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "EZANIC AZELAIC ACID 20% GEL 15gram",
    "description": "<p>EZANIC AZELAIC ACID 20% GEL 15gram</p>",
    "categories": [
      {
        "id": 190,
        "name": "Tubes",
        "slug": "tubes"
      }
    ],
    "images": [
      {
        "id": 13102,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/02/1000577192-1.jpg",
        "alt": "EZANIC AZELAIC ACID 20% GEL 15gram"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 13636,
    "name": "FACIAL CLEANSER WHITENING FACIAL CLEANSER 100ML It Whiten and Clear Blemishes, Discolouration &amp; Darkspot out of your face Fast",
    "slug": "facial-cleanser-whitening-facial-cleanser-100ml-it-whiten-and-clear-blemishes-discolouration-darkspot-out-of-your-face-fast",
    "type": "simple",
    "sku": "",
    "price": "20000",
    "regular_price": "25000",
    "sale_price": "20000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "FACIAL CLEANSER WHITENING FACIAL CLEANSER 100ML It Whiten and Clear Blemishes, Discolouration &amp; Darkspot out of your face Fast",
    "description": "<p>FACIAL CLEANSER WHITENING FACIAL CLEANSER 100ML It Whiten and Clear Blemishes, Discolouration &amp; Darkspot out of your face Fast</p>",
    "categories": [
      {
        "id": 152,
        "name": "Accessories/KIRASECRET",
        "slug": "accessories"
      },
      {
        "id": 288,
        "name": "Cleansers/Toner",
        "slug": "cleansers"
      }
    ],
    "images": [
      {
        "id": 13637,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/04/1000930413.png",
        "alt": "FACIAL CLEANSER WHITENING FACIAL CLEANSER 100ML It Whiten and Clear Blemishes, Discolouration &amp; Darkspot out of your face Fast"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 13791,
    "name": "FLORIS DUO ANTI TACHES GOMMANT SERUM 350g TO CLEAR DARK KNUCKLE HANDS,FEET,ELBOW",
    "slug": "floris-duo-anti-taches-gommant-serum-350g-to-clear-dark-knuckle-handsfeetelbow",
    "type": "simple",
    "sku": "",
    "price": "18000",
    "regular_price": "20000",
    "sale_price": "18000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "Flori’s Duo cleans, gently and radically removes pigmentation and rebellious spots (Achilles tendon, elbow, joints of finders and toes)\nInstructions for use: Clean the rebel areas with cotton soaked in “Flori’s Pieds &amp; Mains Lotion”. After absorption of the lotion by the skin, then apply the “Flori’s serum” by massaging slightly circularly until full penetration on the infected areas. May see results after ten days, the spots on the rebellious areas disappear and the skin becomes smooth, soft, clear and luminous.",
    "description": "<p>FLORIS DUO ANTI TACHES GOMMANT SERUM 350g TO CLEAR DARK KNUCKLE HANDS,FEET,ELBOW</p>",
    "categories": [
      {
        "id": 289,
        "name": "Concentrate/Serums/Oils",
        "slug": "concentrate-serums"
      }
    ],
    "images": [
      {
        "id": 13790,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/06/1001208037.jpg",
        "alt": "FLORIS DUO ANTI TACHES GOMMANT SERUM 350g TO CLEAR DARK KNUCKLE HANDS,FEET,ELBOW"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 14217,
    "name": "HALFCAST STRONG WHITENING BIG SET FAST ACTION 15Shade 1.2kg Super STRONG WHITENING It Whiten the skin Very Fast 40.577 oz",
    "slug": "halfcast-strong-whitening-big-set-fast-action-15shade-1-2kg-super-strong-whitening-it-whiten-the-skin-very-fast-40-577-oz",
    "type": "simple",
    "sku": "",
    "price": "138000",
    "regular_price": "160000",
    "sale_price": "138000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "This is Whitening set it Consist 80g Face cream,400g soap,500ml Lotion it whiten and Glows the skin with Constant useage ,it improve your Skin Texture keeping your Skin Smooth and Moisturised\nThis Set help and Improve the skin\nuse this Set Everyday for 4weeks on your face and Body and Neck for Perfect Result\ndon’t skip aday for better Result\nBest Use twice daily,Avoid Sun and Heat\nHow to use:\nStep 1: Enter the bath room take some part of the Scrub n Scrub your face n Body very well ,Leave d scrub on ur skin for 1min then rinse with water\nStep2: Put little of the Soap inside ur wet sponge and wash your body very well n rinse off with water\nStep 3: Apply your lotion all over ur Body\nStep 4: Apply ur serum on ur face leave to dry up then Apply ur face cream very well\nAvoid Sun and Heat",
    "description": "<p>HALFCAST STRONG WHITENING BIG SET FAST ACTION 15Shade 1.2kg Super STRONG WHITENING It Whiten the skin Very Fast 40.577 oz</p>",
    "categories": [
      {
        "id": 152,
        "name": "Accessories/KIRASECRET",
        "slug": "accessories"
      }
    ],
    "images": [
      {
        "id": 14216,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/09/1001887774.jpg",
        "alt": "HALFCAST STRONG WHITENING BIG SET FAST ACTION 15Shade 1.2kg Super STRONG WHITENING It Whiten the skin Very Fast 40.577 oz"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 14207,
    "name": "HALFCAST STRONG WHITENING BIG SET FAST ACTION 15Shade 1.7kg Super STRONG WHITENING It Whiten the skin Very Fast 57.484 oz",
    "slug": "halfcast-strong-whitening-lotion-fast-action-15shade-1-8kg-super-strong-whitening-it-whiten-the-skin-very-fast-57-484-oz",
    "type": "simple",
    "sku": "",
    "price": "165000",
    "regular_price": "198000",
    "sale_price": "165000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "This is Whitening set it Consist 80g Face cream,400g soap,400g Scrub,500ml Lotion it whiten and Glows the skin with Constant useage ,it improve your Skin Texture keeping your Skin Smooth and Moisturised\nThis Set help and Improve the skin\nuse this Set Everyday for 4weeks on your face and Body and Neck for Perfect Result\ndon’t skip aday for better Result\nBest Use twice daily,Avoid Sun and Heat\nHow to use:\nStep 1: Enter the bath room take some part of the Scrub n Scrub your face n Body very well ,Leave d scrub on ur skin for 1min then rinse with water\nStep2: Put little of the Soap inside ur wet sponge and wash your body very well n rinse off with water\nStep 3: Apply your lotion all over ur Body\nStep 4: Apply ur serum on ur face leave to dry up then Apply ur face cream very well\nAvoid Sun and Heat",
    "description": "<p>HALFCAST STRONG WHITENING BIG SET FAST ACTION 15Shade 1.8kg Super STRONG WHITENING It Whiten the skin Very Fast 57.484 oz</p>",
    "categories": [
      {
        "id": 152,
        "name": "Accessories/KIRASECRET",
        "slug": "accessories"
      }
    ],
    "images": [
      {
        "id": 14206,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/09/1001886615.jpg",
        "alt": "HALFCAST STRONG WHITENING BIG SET FAST ACTION 15Shade 1.7kg Super STRONG WHITENING It Whiten the skin Very Fast 57.484 oz"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 14209,
    "name": "HALFCAST STRONG WHITENING BIG SET FAST ACTION 15Shade 1.9kg Super STRONG WHITENING It Whiten the skin Very Fast 64.247 oz",
    "slug": "halfcast-strong-whitening-lotion-fast-action-15shade-1-9kg-super-strong-whitening-it-whiten-the-skin-very-fast-64-247-oz",
    "type": "simple",
    "sku": "",
    "price": "179000",
    "regular_price": "210000",
    "sale_price": "179000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "This is a Whitening set it Consist 80g Face cream,400g soap,400g Scrub,50ml Face Serum,500ml Lotion it whiten and Glows the skin with Constant useage ,it improve your Skin Texture keeping your Skin Smooth and Moisturised\nThis Set help and Improve the skin\nuse this Set Everyday for 4weeks on your face and Body and Neck for Perfect Result\ndon’t skip aday for better Result\nBest Use twice daily,Avoid Sun and Heat\nHow to use:\nStep 1: Enter the bath room take some part of the Scrub n Scrub your face n Body very well ,Leave d scrub on ur skin for 1min then rinse with water\nStep2: Put little of the Soap inside ur wet sponge and wash your body very well n rinse off with water\nStep 3: Apply your lotion all over ur Body\nStep 4: Apply ur serum on ur face leave to dry up then Apply ur face cream very well\nAvoid Sun and Heat",
    "description": "<p>HALFCAST STRONG WHITENING BIG SET FAST ACTION 15Shade 1.9kg Super STRONG WHITENING It Whiten the skin Very Fast 64.247 oz</p>",
    "categories": [
      {
        "id": 152,
        "name": "Accessories/KIRASECRET",
        "slug": "accessories"
      }
    ],
    "images": [
      {
        "id": 14208,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/09/1001886686.jpg",
        "alt": "HALFCAST STRONG WHITENING BIG SET FAST ACTION 15Shade 1.9kg Super STRONG WHITENING It Whiten the skin Very Fast 64.247 oz"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 14211,
    "name": "HALFCAST STRONG WHITENING BIG SET FAST ACTION 15Shade 2kg Super STRONG WHITENING It Whiten the skin Very Fast 67.628 oz",
    "slug": "halfcast-strong-whitening-big-set-fast-action-15shade-2-2kg-super-strong-whitening-it-whiten-the-skin-very-fast-74-391-oz",
    "type": "simple",
    "sku": "",
    "price": "178000",
    "regular_price": "220000",
    "sale_price": "178000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "This is a Whitening set it Consist 80g Face cream,400g soap,400g Scrub,200ml  Facial wash Soap,500ml Lotion it whiten and Glows the skin with Constant useage ,it improve your Skin Texture keeping your Skin Smooth and Moisturised\nThis Set help and Improve the skin\nuse this Set Everyday for 4weeks on your face and Body and Neck for Perfect Result\ndon’t skip aday for better Result\nBest Use twice daily,Avoid Sun and Heat\nHow to use:\nStep 1: Enter the bath room take some part of the Scrub n Scrub your face n Body very well ,Leave d scrub on ur skin for 1min then rinse with water\nStep2: Put little of the Soap inside ur wet sponge and wash your body very well n rinse off with water,then add ur facial wash soap n wash ur face very well and wait 1 min n rinse off with water\nStep 3: Apply your lotion all over ur Body\nStep 4: Apply ur serum on ur face leave to dry up then Apply ur face cream very well\nAvoid Sun and Heat",
    "description": "<p>HALFCAST STRONG WHITENING BIG SET FAST ACTION 15Shade 2kg Super STRONG WHITENING It Whiten the skin Very Fast 67.628 oz</p>",
    "categories": [
      {
        "id": 152,
        "name": "Accessories/KIRASECRET",
        "slug": "accessories"
      }
    ],
    "images": [
      {
        "id": 14210,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/09/1001886750.jpg",
        "alt": "HALFCAST STRONG WHITENING BIG SET FAST ACTION 15Shade 2kg Super STRONG WHITENING It Whiten the skin Very Fast 67.628 oz"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 14291,
    "name": "RDL BABY FACE HYDROQUINONE 4% TRETINOIN CLEANSER SOLUTION 3 For Melasma,ANTI Acne,Dark spotRDL BABY FACE HYDROQUINONE 4% TRETINOIN CLEANSER SOLUTION 3 For Melasma,ANTI Acne,Dark spot",
    "slug": "rdl-baby-face-hydroquinone-4-tretinoin-cleanser-solution-3-for-melasmaanti-acnedark-spotrdl-baby-face-hydroquinone-4-tretinoin-cleanser-solution-3-for-melasmaanti-acnedark-spot",
    "type": "simple",
    "sku": "",
    "price": "10000",
    "regular_price": "11000",
    "sale_price": "10000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "RDL BABY FACE HYDROQUINONE 4% TRETINOIN CLEANSER SOLUTION 3 For Melasma,ANTI Acne,Dark spot",
    "description": "<p>RDL BABY FACE HYDROQUINONE 4% TRETINOIN SOLUTION 3 For Melasma,ANTI Acne,Dark spot</p>",
    "categories": [
      {
        "id": 288,
        "name": "Cleansers/Toner",
        "slug": "cleansers"
      }
    ],
    "images": [
      {
        "id": 14290,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/10/1002110882.jpg",
        "alt": "RDL BABY FACE HYDROQUINONE 4% TRETINOIN CLEANSER SOLUTION 3 For Melasma,ANTI Acne,Dark spotRDL BABY FACE HYDROQUINONE 4% TRETINOIN CLEANSER SOLUTION 3 For Melasma,ANTI Acne,Dark spot"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 14265,
    "name": "HALFCAST STRONG WHITENING BIG SET FAST ACTION 15SHADE It Whiten and Glow up the skin Very Fast 2.4kg 81.154 oz",
    "slug": "halfcast-strong-whitening-big-set-fast-action-15shade-it-whiten-and-glow-up-the-skin-very-fast",
    "type": "simple",
    "sku": "",
    "price": "232000",
    "regular_price": "270000",
    "sale_price": "232000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "This is Whitening set,it whiten and Glows the skin with Constant useage ,it improve your Skin Texture keeping your Skin Smooth and Moisturised\nThis Set help and Improve the skin\nuse this Set Everyday for 4weeks on your face and Body and Neck for Perfect Result\ndon’t skip aday for better Result\nBest Use twice daily,Avoid Sun and Heat\nThis Set Consist of Body Lotion, Body oil,face cream, face Serum ,facial wash ,Scrub ,Body Soap ,\nHow to use:\n1) pour water on your Body first\nthen apply your Face and Body scrub all over your Body and scrub very well,then rinse off with water\n2)Use your face Soap\n3)Use your Body Soap with your Spouge and later rinse off with water\n4)Use your face cream\n5)Use your face serum\n6)Use Your Body oil all over your Body",
    "description": "<p>This is Whitening set,it whiten and Glows the skin with Constant useage ,it improve your Skin Texture keeping your Skin Smooth and Moisturised<br>\nThis Set help and Improve the skin<br>\nuse this Set Everyday for 4weeks on your face and Body and Neck for Perfect Result<br>\ndon’t skip aday for better Result<br>\nBest Use twice daily,Avoid Sun and Heat<br>\nThis Set Consist of Body Lotion, Body oil,face cream, face Serum ,facial wash ,Scrub ,Body Soap ,<br>\nHow to use:<br>\n1) pour water on your Body first<br>\nthen apply your Face and Body scrub all over your Body and scrub very well,then rinse off with water<br>\n2)Use your face Soap<br>\n3)Use your Body Soap with your Spouge and later rinse off with water<br>\n4)Use your face cream<br>\n5)Use your face serum<br>\n6)Use Your Body oil all over your Body</p>",
    "categories": [
      {
        "id": 152,
        "name": "Accessories/KIRASECRET",
        "slug": "accessories"
      }
    ],
    "images": [
      {
        "id": 14264,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/10/1002014214.jpg",
        "alt": "HALFCAST STRONG WHITENING BIG SET FAST ACTION 15SHADE It Whiten and Glow up the skin Very Fast 2.4kg 81.154 oz"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 14249,
    "name": "VEETGOLD GLUTA HYA EXTRA WHITENING SERUM SOAP 200g",
    "slug": "veetgold-gluta-hya-extra-whitening-serum-soap-200g-2",
    "type": "simple",
    "sku": "",
    "price": "6600",
    "regular_price": "7000",
    "sale_price": "6600",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "VEETGOLD GLUTA HYA EXTRA WHITENING SERUM SOAP 200g",
    "description": "<p>VEETGOLD GLUTA HYA EXTRA WHITENING SERUM SOAP 200g</p>",
    "categories": [
      {
        "id": 162,
        "name": "Soaps",
        "slug": "soaps"
      }
    ],
    "images": [
      {
        "id": 14248,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/09/1001966155.jpg",
        "alt": "VEETGOLD GLUTA HYA EXTRA WHITENING SERUM SOAP 200g"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 14215,
    "name": "HALFCAST STRONG WHITENING FULL SET FAST ACTION 15Shade 2.4kg Super STRONG WHITENING It Whiten the skin Very Fast 81.154 oz",
    "slug": "halfcast-strong-whitening-full-set-fast-action-15shade-2-4kg-super-strong-whitening-it-whiten-the-skin-very-fast-81-154-oz",
    "type": "simple",
    "sku": "",
    "price": "230000",
    "regular_price": "280000",
    "sale_price": "230000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "This is Whitening set,it whiten and Glows the skin with Constant useage ,it improve your Skin Texture keeping your Skin Smooth and Moisturised\nThis Set help and Improve the skin\nuse this Set Everyday for 4weeks on your face and Body and Neck for Perfect Result\ndon’t skip aday for better Result\nBest Use twice daily,Avoid Sun and Heat\nThis Set Consist of Body Lotion, Body oil,face cream, face Serum ,facial wash ,Scrub ,Body Soap ,",
    "description": "<p>HALFCAST STRONG WHITENING FULL SET FAST ACTION 15Shade 2.4kg Super STRONG WHITENING It Whiten the skin Very Fast 81.154 oz</p>",
    "categories": [
      {
        "id": 152,
        "name": "Accessories/KIRASECRET",
        "slug": "accessories"
      }
    ],
    "images": [
      {
        "id": 14214,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/09/1001887618.jpg",
        "alt": "HALFCAST STRONG WHITENING FULL SET FAST ACTION 15Shade 2.4kg Super STRONG WHITENING It Whiten the skin Very Fast 81.154 oz"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 14213,
    "name": "HALFCAST STRONG WHITENING FULL SET FAST ACTION 15Shade 2.1kg Super STRONG WHITENING It Whiten the skin Very Fast 71.009 oz",
    "slug": "halfcast-strong-whitening-full-set-fast-action-15shade-2-1kg-super-strong-whitening-it-whiten-the-skin-very-fast-71-009-oz",
    "type": "simple",
    "sku": "",
    "price": "215000",
    "regular_price": "255000",
    "sale_price": "215000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "This is Whitening set it Consist 80g Face cream,400g soap,400g Scrub,50ml Face Serum,500ml Lotion it whiten and Glows the skin with Constant useage ,it improve your Skin Texture keeping your Skin Smooth and Moisturised\nThis Set help and Improve the skin\nuse this Set Everyday for 4weeks on your face and Body and Neck for Perfect Result\ndon’t skip aday for better Result\nBest Use twice daily,Avoid Sun and Heat\nHow to use:\nStep 1: Enter the bath room take some part of the Scrub n Scrub your face n Body very well ,Leave d scrub on ur skin for 1min then rinse with water\nStep2: Put little of the Soap inside ur wet sponge and wash your body very well n rinse off with water\nStep 3: Apply your lotion all over ur Body\nStep 4: Apply ur serum on ur face leave to dry up then Apply ur face cream very well\nAvoid Sun and Heat",
    "description": "<p>HALFCAST STRONG WHITENING FULL SET FAST ACTION 15Shade 2.1kg Super STRONG WHITENING It Whiten the skin Very Fast 71.009 oz</p>",
    "categories": [
      {
        "id": 152,
        "name": "Accessories/KIRASECRET",
        "slug": "accessories"
      }
    ],
    "images": [
      {
        "id": 14212,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/09/1001887612.jpg",
        "alt": "HALFCAST STRONG WHITENING FULL SET FAST ACTION 15Shade 2.1kg Super STRONG WHITENING It Whiten the skin Very Fast 71.009 oz"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 14170,
    "name": "VITAMIN C ORANGE BRIGHTENING FACE BAR SOAP 100gram  3.527 oz",
    "slug": "vitamin-c-orange-brightening-face-bar-soap-100g-3-527-ounces",
    "type": "simple",
    "sku": "",
    "price": "10000",
    "regular_price": "11000",
    "sale_price": "10000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "VITAMIN C ORANGE BRIGHTENING FACE BAR SOAP 100gram  3.527 oz",
    "description": "<p>VITAMIN C ORANGE BRIGHTENING FACE BAR SOAP 100g / 3.527 Ounces,</p>\n<p>it Brighten the face and Clears Darkspot,Blemishes suitable for all skin type</p>\n<p>use When Bathing in the Morning and use When Bathing at Night also</p>",
    "categories": [
      {
        "id": 162,
        "name": "Soaps",
        "slug": "soaps"
      }
    ],
    "images": [
      {
        "id": 14194,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/08/1001873169.jpg",
        "alt": "VITAMIN C ORANGE BRIGHTENING FACE BAR SOAP 100gram  3.527 oz"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 13856,
    "name": "VITA WHITE C FAST ACTION TUBE CREAM 50G PEAU DE REVE PARIS",
    "slug": "vita-white-c-fast-action-tube-cream-50g-peau-de-reve-paris",
    "type": "simple",
    "sku": "",
    "price": "9000",
    "regular_price": "112000",
    "sale_price": "9000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "VITA WHITE C FAST ACTION TUBE CREAM 50G PEAU DE REVE PARIS",
    "description": "<p>VITA WHITE C FAST ACTION TUBE CREAM 50G PEAU DE REVE PARIS</p>",
    "categories": [
      {
        "id": 190,
        "name": "Tubes",
        "slug": "tubes"
      }
    ],
    "images": [
      {
        "id": 13855,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/07/1001486521.jpg",
        "alt": "VITA WHITE C FAST ACTION TUBE CREAM 50G PEAU DE REVE PARIS"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  },
  {
    "id": 13850,
    "name": "LACTIC ACID 50ML",
    "slug": "lactic-acid-50ml-2",
    "type": "simple",
    "sku": "",
    "price": "4000",
    "regular_price": "4500",
    "sale_price": "4000",
    "on_sale": true,
    "stock_status": "instock",
    "stock_quantity": null,
    "manage_stock": false,
    "featured": false,
    "average_rating": "0",
    "rating_count": 0,
    "short_description": "LACTIC ACID 50ML",
    "description": "<p>LACTIC ACID 50ML</p>",
    "categories": [
      {
        "id": 187,
        "name": "Acids",
        "slug": "acids"
      },
      {
        "id": 310,
        "name": "ORGANIC OILS; Fragrance, preservatives.",
        "slug": "oils-2"
      }
    ],
    "images": [
      {
        "id": 13849,
        "src": "https://wp.kirasecretskincare1.com/wp-content/uploads/2026/07/1001474893.jpg",
        "alt": "LACTIC ACID 50ML"
      }
    ],
    "attributes": [],
    "variations": [],
    "related_ids": []
  }
];

export const DEV_REVIEWS: ProductReview[] = [
  {
    id: 501,
    product_id: 13427,
    product_name: "BASE FACE CREAM ACTIVE 500ml",
    reviewer: "Verified Customer",
    review: "Excellent formulation, keeps the skin barrier deeply moisturized and nourished.",
    rating: 5,
    date_created: "2026-11-28T14:20:00",
    verified: true,
    status: "approved",
  },
];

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
        rate_id: "flat_rate:1",
        name: "Standard Courier Delivery",
        description: "2–4 business days",
        price: "3500",
        selected: true,
      },
      {
        rate_id: "flat_rate:2",
        name: "Express Priority Delivery",
        description: "Next business day in metro areas",
        price: "6500",
        selected: false,
      },
    ],
    selected_shipping_rate: "flat_rate:1",
    currency: {
      code: "NGN",
      symbol: "₦",
      minor_unit: 0,
    },
    totals: {
      subtotal: "0",
      discount_total: "0",
      shipping_total: "0",
      tax_total: "0",
      total: "0",
    },
    source: "development-fixture",
  };
}
