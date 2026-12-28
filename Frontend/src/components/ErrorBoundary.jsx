import { Component } from 'react';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Error boundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-dark-100 flex items-center justify-center px-4 relative overflow-hidden">
          <div className="w-96 h-96 bg-red-500/10 rounded-full blur-[140px] pointer-events-none absolute -top-20 -left-20" />
          <div className="w-96 h-96 bg-primary/10 rounded-full blur-[140px] pointer-events-none absolute -bottom-20 -right-20" />
          <div className="relative max-w-md w-full bg-[#141728]/80 backdrop-blur-xl border border-white/[0.12] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] p-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center mx-auto mb-5">
              <ExclamationTriangleIcon className="w-8 h-8 text-red-400" />
            </div>
            <h1 className="text-2xl font-display font-bold tracking-tight text-white mb-2">
              Oops! Something went wrong
            </h1>
            <p className="text-sm text-gray-400 mb-6">
              We're sorry for the inconvenience. Please try refreshing the page.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="btn-primary w-full"
            >
              Refresh Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
