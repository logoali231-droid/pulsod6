import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallPlatform = 'ios' | 'android' | 'desktop' | 'other';

export type InstallOutcome = 'accepted' | 'dismissed' | 'pending' | 'unavailable';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** O app já está rodando como app instalado? */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = window.matchMedia?.('(display-mode: standalone)');
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return Boolean(mq?.matches) || iosStandalone;
}

export function detectPlatform(): InstallPlatform {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return 'ios';
  if (/Macintosh/.test(ua) && 'ontouchend' in document) return 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/Windows|Macintosh|Linux|CrOS/.test(ua)) return 'desktop';
  return 'other';
}

/**
 * Pega o aviso de instalação do navegador para poder disparar a instalação
 * com um toque no nosso próprio botão.
 */
export function useInstallPrompt() {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(() => isStandalone());
  const platform = detectPlatform();

  useEffect(() => {
    function onPrompt(e: Event) {
      e.preventDefault();
      setEvent(e as BeforeInstallPromptEvent);
    }
    function onInstalled() {
      setInstalled(true);
      setEvent(null);
    }
    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onMode = () => setInstalled(isStandalone());

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    mq?.addEventListener?.('change', onMode);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      mq?.removeEventListener?.('change', onMode);
    };
  }, []);

  async function install(): Promise<InstallOutcome> {
    if (!event) return 'unavailable';
    try {
      /* Se o navegador não mostrar a caixa, seguimos para as instruções. */
      const shown = await Promise.race([
        event.prompt().then(() => 'shown' as const),
        wait(1200).then(() => 'silent' as const),
      ]);
      if (shown === 'silent') return 'unavailable';
    } catch {
      setEvent(null);
      return 'unavailable';
    }
    const choice = await Promise.race([event.userChoice, wait(20000).then(() => null)]);
    if (!choice) return 'pending';
    setEvent(null);
    return choice.outcome;
  }

  return { installed, canPrompt: Boolean(event), install, platform };
}
