import React from 'react';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Unhandled application error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090B12] text-[#EDF1FA] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-[#10141F] border border-white/[0.08] p-6 text-center space-y-4">
            <h1 className="text-xl font-semibold">Wystąpił nieoczekiwany błąd</h1>
            <p className="text-sm text-[#9BA6C1]">
              Odśwież aplikację, aby wrócić do rozmowy z asystentem.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-medium transition-colors"
            >
              Odśwież aplikację
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
