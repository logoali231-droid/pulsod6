import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Evita tela em branco: mostra o erro e deixa recarregar ou limpar os dados salvos. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro na tela:', error, info);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="panel" role="alert">
        <h3>Algo quebrou nesta tela</h3>
        <p className="small muted">
          Um erro interrompeu a exibição. Recarregue para tentar de novo. Se o erro voltar, o dado salvo
          neste aparelho pode estar corrompido: limpar os dados apaga fichas, estado da mesa, combates, encontros,
          compêndio e cópias de resgate salvos aqui.
        </p>
        <pre className="tiny muted" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {error.message || String(error)}
        </pre>
        <div className="row">
          <button className="btn primary" onClick={() => this.setState({ error: null })}>
            Tentar de novo
          </button>
          <button className="btn" onClick={() => location.reload()}>
            Recarregar
          </button>
          <button
            className="btn danger"
            onClick={() => {
              if (!confirm('Apagar todos os dados salvos neste aparelho e recarregar?')) return;
              try {
                Object.keys(localStorage)
                  .filter((k) => k.startsWith('pulso.'))
                  .forEach((k) => localStorage.removeItem(k));
              } catch {
                /* storage bloqueado */
              }
              location.reload();
            }}
          >
            Limpar dados salvos
          </button>
        </div>
      </div>
    );
  }
}
