import React from 'react';

interface Props {
  children: React.ReactNode;
  onResetHome?: () => void;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): State {
    let msg = 'Something went wrong while loading this view.';
    if (error instanceof Error) {
      try {
        const parsed = JSON.parse(error.message);
        if (parsed && typeof parsed.error === 'string') {
          msg = parsed.error.includes('permission')
            ? 'You do not have permission to perform this action or your session changed.'
            : parsed.error;
        } else {
          msg = error.message;
        }
      } catch {
        msg = error.message;
      }
    }
    return { hasError: true, message: msg };
  }

  componentDidCatch(error: unknown) {
    console.error('Rwanda in ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white text-[#202B33] flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-gray-200 rounded-xl p-6 space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#ED087A]">Rwanda in</p>
            <h1 className="text-xl font-bold text-[#202B33]">Unable to load this screen</h1>
            <p className="text-sm text-gray-600 leading-relaxed">{this.state.message}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  this.props.onResetHome?.();
                }}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#202B33] text-white text-sm font-semibold hover:opacity-90 transition-opacity"
              >
                Return to Home
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-[#202B33] hover:bg-gray-50 transition-colors"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
