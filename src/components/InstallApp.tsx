import { useEffect, useState } from 'react';
import { useInstallPrompt } from '../lib/install';
import type { InstallPlatform } from '../lib/install';

const STEPS: Record<InstallPlatform, { title: string; lines: string[] }> = {
  ios: {
    title: 'No iPhone ou iPad',
    lines: [
      'Abra o app no Safari.',
      'Toque no botão Compartilhar (o quadrado com a seta para cima).',
      'Role a lista e toque em “Adicionar à Tela de Início”.',
      'Confirme em “Adicionar”. O ícone do Pulso d6 aparece na tela inicial.',
    ],
  },
  android: {
    title: 'No Android',
    lines: [
      'Abra o app no Chrome.',
      'Toque nos três pontinhos (⋮) no canto da tela.',
      'Toque em “Instalar app” ou “Adicionar à tela inicial”.',
      'Confirme. O ícone do Pulso d6 aparece na tela inicial.',
    ],
  },
  desktop: {
    title: 'No computador',
    lines: [
      'Abra o app no Chrome ou no Edge.',
      'Clique no ícone de instalar na barra de endereço (um monitorzinho com uma seta).',
      'Ou abra o menu do navegador e clique em “Instalar Pulso d6”.',
      'Confirme. O app abre em uma janela própria.',
    ],
  },
  other: {
    title: 'Neste navegador',
    lines: [
      'Abra o menu do navegador.',
      'Procure “Instalar app” ou “Adicionar à tela inicial”.',
      'Confirme. O ícone do Pulso d6 aparece junto com os outros apps.',
      'Se não aparecer, use o Chrome, o Edge ou o Safari.',
    ],
  },
};

const BANNER_HIDDEN_KEY = 'pulso.install-banner-hidden.v1';

export default function InstallApp() {
  const { installed, canPrompt, install, platform } = useInstallPrompt();
  const [help, setHelp] = useState(false);

  useEffect(() => {
    if (!help) return;
    function onKey(ev: KeyboardEvent) {
      if (ev.key === 'Escape') setHelp(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [help]);
  const [hidden, setHiddenState] = useState(() => {
    try {
      return localStorage.getItem(BANNER_HIDDEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [msg, setMsg] = useState('');

  function setHidden(value: boolean) {
    setHiddenState(value);
    try {
      if (value) localStorage.setItem(BANNER_HIDDEN_KEY, '1');
      else localStorage.removeItem(BANNER_HIDDEN_KEY);
    } catch {
      /* storage bloqueado: some só nesta sessão */
    }
  }

  if (installed) return null;

  const steps = STEPS[platform];

  async function handleClick() {
    setMsg('');
    if (!canPrompt) {
      setHelp(true);
      return;
    }
    const outcome = await install();
    if (outcome === 'accepted') {
      setMsg('Pronto! O app foi instalado neste aparelho.');
      return;
    }
    if (outcome === 'pending') {
      setMsg('Siga as instruções que apareceram no navegador.');
      return;
    }
    setHelp(true);
  }

  return (
    <>
      {!hidden && (
        <div className="install-banner">
          <img className="install-logo" src="./icon-192.png" alt="" width={42} height={42} />
          <div className="install-text">
            <strong>Leve o Pulso d6 com você</strong>
            <span className="tiny muted">
              Instale em 1 toque: abre sem navegador, funciona offline e guarda as fichas.
            </span>
          </div>
          <div className="install-actions">
            <button className="btn primary install-btn" onClick={handleClick}>
              📥 Baixar o app
            </button>
            <button className="btn ghost sm" onClick={() => setHelp(true)}>
              Como instalar?
            </button>
            <button className="btn ghost sm install-close" onClick={() => setHidden(true)} aria-label="Fechar aviso">
              ✕
            </button>
          </div>
        </div>
      )}

      {msg && <div className="toast">{msg}</div>}

      {hidden && (
        <button className="install-float" onClick={handleClick} title="Instalar o Pulso d6">
          📥 Instalar app
        </button>
      )}

      {help && (
        <div className="modal-backdrop" onClick={() => setHelp(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={steps.title}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row between" style={{ marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 20 }}>{steps.title}</h3>
              <button className="btn sm ghost" onClick={() => setHelp(false)}>
                Fechar
              </button>
            </div>
            <p className="small muted" style={{ marginTop: 0 }}>
              O app fica igual a um aplicativo normal: ícone na tela, abre em tela cheia e funciona
              sem internet. As fichas continuam salvas neste aparelho.
            </p>
            <ol className="steps">
              {steps.lines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
            <div className="row" style={{ marginTop: 16 }}>
              <button
                className="btn primary grow"
                style={{ justifyContent: 'center' }}
                onClick={() => {
                  setHelp(false);
                  void handleClick();
                }}
              >
                📥 Baixar o app
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
