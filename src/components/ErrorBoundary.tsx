import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message:
        error instanceof Error
          ? error.message
          : 'An unexpected storefront display error occurred.',
    };
  }

  componentDidCatch(error: unknown): void {
    console.error('Storefront UI boundary caught error:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#12100E] text-[#1C1917] dark:text-[#F5F1EB] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white dark:bg-[#221E1A] border border-[#E6DFD5] dark:border-[#322C26] rounded-xl p-8 text-center space-y-5">
          <p className="text-xs uppercase tracking-[0.18em] text-[#7C5C3E] dark:text-[#C7A07A]">
            Kira Secret Skincare
          </p>
          <h1 className="font-display text-3xl text-[#1C1917] dark:text-[#F5F1EB]">Something went wrong</h1>
          <p className="text-sm text-[#57534E] dark:text-[#B5ABA0] leading-relaxed">
            {this.state.message || 'We encountered a temporary issue rendering this page.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
              }}
              className="px-5 py-2.5 bg-[#1C1917] dark:bg-[#F5F1EB] text-[#FAF8F5] dark:text-[#12100E] text-xs font-medium rounded-md hover:bg-[#332E2A] dark:hover:bg-[#E6DFD5]"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={() => {
                window.history.pushState({}, '', '/');
                this.setState({ hasError: false, message: '' });
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="px-5 py-2.5 border border-[#E6DFD5] dark:border-[#322C26] text-[#1C1917] dark:text-[#F5F1EB] text-xs font-medium rounded-md hover:border-[#7C5C3E] dark:hover:border-[#C7A07A]"
            >
              Return Home
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-5 py-2.5 border border-[#E6DFD5] dark:border-[#322C26] text-[#57534E] dark:text-[#B5ABA0] text-xs font-medium rounded-md hover:text-[#1C1917] dark:hover:text-[#F5F1EB]"
            >
              Reload Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }
}
