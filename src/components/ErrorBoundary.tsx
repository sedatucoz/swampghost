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

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Beklenmeyen bir hata oluştu.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Swamp Ghost ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center p-6 bg-[var(--color-background)] text-[var(--color-light)]">
          <div className="swamp-panel max-w-md w-full rounded-2xl p-6 text-center">
            <h1 className="font-display text-2xl font-bold text-[var(--color-cream)]">
              Bir Sorun Oluştu
            </h1>
            <p className="mt-2 text-sm text-[var(--color-light)]">
              Oyun verileri yüklenirken beklenmeyen bir hata meydana geldi. Sayfayı yenileyerek devam edebilirsin.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="swamp-btn-primary mt-5 px-6 py-2.5 rounded-xl font-bold text-sm cursor-pointer"
            >
              Yeniden Yükle
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
