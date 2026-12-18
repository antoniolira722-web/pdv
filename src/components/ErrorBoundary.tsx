import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Ocorreu um erro inesperado.'
    };
  }

  componentDidCatch(error: Error) {
    console.error('Erro capturado pelo ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMsg = 'Ocorreu um erro inesperado ao processar a operação.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error?.includes('Missing or insufficient permissions')) {
          friendlyMsg = 'Sem permissão para realizar esta operação no banco de dados. Verifique seu perfil de acesso.';
        } else if (parsed?.error) {
          friendlyMsg = parsed.error;
        }
      } catch {
        if (this.state.message) friendlyMsg = this.state.message;
      }

      return (
        <div className="min-h-screen bg-[#fcfbf9] dark:bg-[#15120c] text-[#1c1810] dark:text-[#f3eee3] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-[#1e1910] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-8 shadow-xl text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold font-['Archivo']">Algo deu errado</h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 break-words">{friendlyMsg}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#e89b24] hover:bg-[#d4891b] text-[#1c1810] font-bold rounded-xl text-sm shadow"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Recarregar sistema</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
