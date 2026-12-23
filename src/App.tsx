/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { CartDrawer } from './components/CartDrawer';
import { FloatingCurrencySwitcher } from './components/FloatingCurrencySwitcher';
import { Footer } from './components/Footer';
import { BackToTopButton } from './components/MotionPrimitives';
import { Navbar } from './components/Navbar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OrderModal } from './components/OrderModal';
import { ProductQuickViewModal } from './components/ProductQuickViewModal';
import { WhatsAppConcierge } from './components/WhatsAppConcierge';
import { StoreProvider, useStore } from './context/StoreContext';
import { trackAnalyticsEvent } from './lib/analytics';
import { HomePage } from './pages/HomePage';

const ShopPage = lazy(() =>
  import('./pages/ShopPage').then((m) => ({ default: m.ShopPage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);

const MyAccountPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.MyAccountPage }))
);
const OrderDetailPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.OrderDetailPage }))
);
const OrderHistoryPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.OrderHistoryPage }))
);
const DownloadsPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.DownloadsPage }))
);
const EditAccountPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.EditAccountPage }))
);
const EditAddressPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.EditAddressPage }))
);
const PaymentMethodsPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.PaymentMethodsPage }))
);
const LostPasswordPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.LostPasswordPage }))
);
const TrackOrderPage = lazy(() =>
  import('./pages/AccountPages').then((m) => ({ default: m.TrackOrderPage }))
);
const LoginPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.RegisterPage }))
);
const AboutPage = lazy(() =>
  import('./pages/BrandPages').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./pages/BrandPages').then((m) => ({ default: m.ContactPage }))
);
const FaqPage = lazy(() =>
  import('./pages/BrandPages').then((m) => ({ default: m.FaqPage }))
);
const PolicyPage = lazy(() =>
  import('./pages/BrandPages').then((m) => ({ default: m.PolicyPage }))
);
const CartPage = lazy(() =>
  import('./pages/CartPage').then((m) => ({ default: m.CartPage }))
);
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const OrderPayPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.OrderPayPage }))
);
const OrderReceivedPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.OrderReceivedPage }))
);
const WishlistPage = lazy(() =>
  import('./pages/WishlistPage').then((m) => ({ default: m.WishlistPage }))
);
const AdminPanelPage = lazy(() =>
  import('./pages/AdminPanelPage').then((m) => ({ default: m.AdminPanelPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-4 animate-pulse">
      <div className="h-7 w-48 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
      <div className="h-4 w-80 bg-[#F4F7FC] dark:bg-[#131C2E] rounded" />
      <div className="h-48 w-full bg-[#F4F7FC] dark:bg-[#131C2E] rounded-xl" />
    </div>
  );
}

function StorefrontRouter() {
  const { currentPath, navigate, toastMessage } = useStore();
  const [pathname, searchString = ''] = currentPath.split('?');
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const searchParams = new URLSearchParams(searchString);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      trackAnalyticsEvent({
        type: 'page_view',
        path: currentPath || '/',
      });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [currentPath]);

  let pageContent: React.ReactNode;

  if (cleanPath === '/') {
    pageContent = <HomePage />;
  } else if (cleanPath === '/shop') {
    pageContent = <ShopPage />;
  } else if (cleanPath === '/search') {
    pageContent = <ShopPage initialSearch={searchParams.get('q') || ''} />;
  } else if (cleanPath.startsWith('/product-category/')) {
    const slug = decodeURIComponent(cleanPath.slice('/product-category/'.length));
    pageContent = <ShopPage categorySlug={slug} />;
  } else if (cleanPath.startsWith('/product/')) {
    const slug = decodeURIComponent(cleanPath.slice('/product/'.length));
    pageContent = <ProductDetailPage slug={slug} />;
  } else if (cleanPath === '/cart') {
    pageContent = <CartPage />;
  } else if (cleanPath === '/checkout') {
    pageContent = <CheckoutPage />;
  } else if (cleanPath === '/checkout/verify') {
    pageContent = <CheckoutPage verifyMode />;
  } else if (cleanPath.startsWith('/checkout/order-pay/')) {
    const orderId = Number(cleanPath.slice('/checkout/order-pay/'.length));
    pageContent = <OrderPayPage orderId={orderId} orderKey={searchParams.get('key') || undefined} />;
  } else if (cleanPath.startsWith('/checkout/order-received/')) {
    const orderId = Number(cleanPath.slice('/checkout/order-received/'.length));
    pageContent = (
      <OrderReceivedPage orderId={orderId} orderKey={searchParams.get('key') || undefined} />
    );
  } else if (cleanPath === '/login') {
    pageContent = <LoginPage />;
  } else if (cleanPath === '/register') {
    pageContent = <RegisterPage />;
  } else if (cleanPath === '/my-account') {
    pageContent = <MyAccountPage />;
  } else if (cleanPath === '/my-account/orders') {
    pageContent = <OrderHistoryPage />;
  } else if (cleanPath.startsWith('/my-account/view-order/')) {
    const orderId = Number(cleanPath.slice('/my-account/view-order/'.length));
    pageContent = <OrderDetailPage orderId={orderId} />;
  } else if (cleanPath.startsWith('/my-account/orders/')) {
    const orderId = Number(cleanPath.slice('/my-account/orders/'.length));
    pageContent = <OrderDetailPage orderId={orderId} />;
  } else if (cleanPath === '/my-account/downloads') {
    pageContent = <DownloadsPage />;
  } else if (cleanPath === '/my-account/edit-account') {
    pageContent = <EditAccountPage />;
  } else if (cleanPath === '/my-account/edit-address') {
    pageContent = <EditAddressPage />;
  } else if (cleanPath === '/my-account/payment-methods') {
    pageContent = <PaymentMethodsPage mode="list" />;
  } else if (cleanPath === '/my-account/add-payment-method') {
    pageContent = <PaymentMethodsPage mode="add" />;
  } else if (cleanPath === '/my-account/delete-payment-method') {
    pageContent = <PaymentMethodsPage mode="delete" />;
  } else if (cleanPath === '/my-account/set-default-payment-method') {
    pageContent = <PaymentMethodsPage mode="default" />;
  } else if (cleanPath === '/my-account/lost-password') {
    pageContent = <LostPasswordPage />;
  } else if (cleanPath === '/wishlist') {
    pageContent = <WishlistPage />;
  } else if (cleanPath === '/track-order') {
    pageContent = <TrackOrderPage />;
  } else if (cleanPath === '/about') {
    pageContent = <AboutPage />;
  } else if (cleanPath === '/contact') {
    pageContent = <ContactPage />;
  } else if (cleanPath === '/faq') {
    pageContent = <FaqPage />;
  } else if (cleanPath === '/shipping-delivery') {
    pageContent = <PolicyPage type="shipping" />;
  } else if (cleanPath === '/returns-refunds') {
    pageContent = <PolicyPage type="returns" />;
  } else if (cleanPath === '/privacy-policy') {
    pageContent = <PolicyPage type="privacy" />;
  } else if (cleanPath === '/terms-and-conditions') {
    pageContent = <PolicyPage type="terms" />;
  } else if (cleanPath === '/integration-setup') {
    pageContent = <AdminPanelPage initialTab="system" />;
  } else if (cleanPath === '/shipping-configuration') {
    pageContent = <AdminPanelPage initialTab="shipping" />;
  } else if (cleanPath === '/payment-configuration') {
    pageContent = <AdminPanelPage initialTab="payments" />;
  } else if (cleanPath === '/analytics-configuration') {
    pageContent = <AdminPanelPage initialTab="analytics" />;
  } else if (cleanPath === '/admin') {
    pageContent = <AdminPanelPage initialTab="overview" />;
  } else {
    pageContent = (
      <div className="max-w-lg mx-auto px-4 py-24 text-center space-y-4">
        <p className="text-xs uppercase tracking-wider text-[#2370F4] dark:text-[#60A5FA]">404</p>
        <h1 className="font-display text-4xl text-[#172337] dark:text-[#F8FAFC]">Page Not Found</h1>
        <p className="text-sm text-[#526075] dark:text-[#94A3B8]">
          The page you requested could not be found. Browse our skincare collection instead.
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-3 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-sm rounded-md"
        >
          Explore Shop
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-[#FFFFFF] dark:bg-[#0B111D] text-[#172337] dark:text-[#F8FAFC]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#172337] dark:focus:bg-[#F8FAFC] focus:text-[#FFFFFF] dark:focus:text-[#0B111D] focus:text-xs focus:font-medium focus:rounded-md"
      >
        Skip to main content
      </a>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 focus:outline-none">
        <Suspense fallback={<RouteLoadingFallback />}>{pageContent}</Suspense>
      </main>
      <Footer />
      <CartDrawer />
      <ProductQuickViewModal />
      <OrderModal />
      <OfflineIndicator />
      <FloatingCurrencySwitcher />
      <BackToTopButton />
      <WhatsAppConcierge />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 right-5 sm:right-6 z-50 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium px-4 py-3 rounded-md shadow-lg max-w-xs"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <StoreProvider>
        <StorefrontRouter />
      </StoreProvider>
    </MotionConfig>
  );
}
