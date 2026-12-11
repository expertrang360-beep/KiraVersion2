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
      <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#0B111D] text-[#172337] dark:text-[#F8FAFC] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white dark:bg-[#172337] border border-[#E2E8F0] dark:border-[#25344D] rounded-xl p-8 text-center space-y-5">
          <p className="text-xs uppercase tracking-[0.18em] text-[#2370F4] dark:text-[#60A5FA]">
            Kira Secret Skincare
          </p>
          <h1 className="font-display text-3xl text-[#172337] dark:text-[#F8FAFC]">Something went wrong</h1>
          <p className="text-sm text-[#526075] dark:text-[#94A3B8] leading-relaxed">
            {this.state.message || 'We encountered a temporary issue rendering this page.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
              }}
              className="px-5 py-2.5 bg-[#172337] dark:bg-[#F8FAFC] text-[#FFFFFF] dark:text-[#0B111D] text-xs font-medium rounded-md hover:bg-[#22324F] dark:hover:bg-[#E2E8F0]"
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
              className="px-5 py-2.5 border border-[#E2E8F0] dark:border-[#25344D] text-[#172337] dark:text-[#F8FAFC] text-xs font-medium rounded-md hover:border-[#2370F4] dark:hover:border-[#60A5FA]"
            >
              Return Home
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-5 py-2.5 border border-[#E2E8F0] dark:border-[#25344D] text-[#526075] dark:text-[#94A3B8] text-xs font-medium rounded-md hover:text-[#172337] dark:hover:text-[#F8FAFC]"
            >
              Reload Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }
}
