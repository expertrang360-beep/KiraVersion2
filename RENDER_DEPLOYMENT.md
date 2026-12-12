# Kira Secret Skincare — Render Production Deployment Guide

This guide outlines how to deploy the Kira Secret Skincare headless WooCommerce application to **Render** as a high-performance Node.js Web Service.

---

## Architecture Overview
- **Render Web Service (Full-Stack Node.js)**: Runs the Express server, handling secure WooCommerce REST API communication, Store API caching, cart state, checkout processing, and Nomba payment verification.
- **Client SPA**: Built using Vite and React, served directly by Express in production with SPA fallback (`*`) and asset caching.
- **Source of Truth**: Existing WordPress/WooCommerce installation (`https://wp.kirasecretskincare1.com`).

---

## Step-by-Step Deployment on Render

### 1. Create a New Web Service on Render
1. Log in to your [Render Dashboard](https://dashboard.render.com).
2. Click **New +** and select **Web Service**.
3. Connect your GitHub repository containing the Kira Secret Skincare project.

### 2. Configure Service Settings
Render will automatically detect the `render.yaml` blueprint, or you can configure the settings manually:
- **Name**: `kira-secret-skincare-store`
- **Environment**: `Node`
- **Region**: Oregon (or your preferred region)
- **Branch**: `main` (or your deployment branch)
- **Build Command**: `npm install && npm run build`
- **Start Command**: `npm run start`
- **Health Check Path**: `/api/health`

### 3. Set Environment Variables
In your Render Web Service settings under **Environment**, add the following production variables:

| Variable Name | Description | Example Value |
| --- | --- | --- |
| `NODE_ENV` | Production mode flag | `production` |
| `PORT` | Server listening port | `3000` |
| `WOOCOMMERCE_STORE_URL` | WordPress store base URL | `https://wp.kirasecretskincare1.com` |
| `WOOCOMMERCE_CONSUMER_KEY` | WooCommerce REST API key | `ck_...` |
| `WOOCOMMERCE_CONSUMER_SECRET` | WooCommerce REST API secret | `cs_...` |
| `ADMIN_PASSCODE` | Secure passcode for `/admin` panel | `YourSecureAdminPasscode` |
| `NOMBA_CLIENT_ID` | Nomba payment client ID (optional) | `...` |
| `NOMBA_SECRET_KEY` | Nomba secret key (optional) | `...` |
| `NOMBA_ACCOUNT_ID` | Nomba account ID (optional) | `...` |

### 4. WordPress Backend Subdomain Setup (`wp.kirasecretskincare1.com`)
When moving the main domain (`kirasecretskincare1.com`) to Render while keeping WordPress/WooCommerce on `wp.kirasecretskincare1.com`:
1. In your WordPress hosting (`wp-config.php`, above `/* That's all, stop editing! */`), set:
   ```php
   define( 'WP_HOME', 'https://wp.kirasecretskincare1.com' );
   define( 'WP_SITEURL', 'https://wp.kirasecretskincare1.com' );
   ```
   *(Or update `siteurl` and `home` in your WordPress `wp_options` database table to `https://wp.kirasecretskincare1.com`.)*
2. Clear WP-Optimize / LiteSpeed cache on the WordPress server and check `.htaccess` for any domain-level redirects back to `kirasecretskincare1.com`.
3. Test `https://wp.kirasecretskincare1.com/wp-admin/` in a private/incognito window (browsers cache old `301` redirects).

---

## Verification & Testing
Once deployed:
1. **Health Check**: Visit `https://your-service-url.onrender.com/api/health` to confirm connectivity.
2. **Homepage & Catalog**: Verify products and categories load smoothly with automated fallback resilience.
3. **Admin Panel**: Navigate to `/admin` and enter your `ADMIN_PASSCODE` to manage orders, shipping, and payment methods.
