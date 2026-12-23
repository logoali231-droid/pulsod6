import { useEffect, useState } from 'react';

export function usePersistentState<T>(key: string, initial: T, migrate?: (value: T) => T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return initial;
      const parsed = JSON.parse(raw) as T;
      return migrate ? migrate(parsed) : parsed;
    } catch {
      // JSON corrompido: guarda o original numa chave de resgate antes de
      // qualquer gravação nova sobrescrevê-lo, e avisa a interface.
      try {
        const raw = localStorage.getItem(key);
        if (raw && !localStorage.getItem(`${key}.corrompido`)) {
          localStorage.setItem(`${key}.corrompido`, raw);
        }
        window.dispatchEvent(new CustomEvent('pulso:storage-corrupt', { detail: { key } }));
      } catch {
        /* sem storage/window */
      }
      return initial;
    }
  });

  useEffect(() => {
    let raw = '';
    try {
      raw = JSON.stringify(value);
      localStorage.setItem(key, raw);
    } catch (err) {
      /* storage cheio ou bloqueado: avisa a interface em vez de falhar calado */
      try {
        window.dispatchEvent(new CustomEvent('pulso:storage-full', { detail: { key, error: String(err) } }));
      } catch {
        /* sem window (teste/SSR) */
      }
    }
    // Mesma aba: outras telas que usam a mesma chave acompanham o novo valor.
    if (raw) {
      try {
        window.dispatchEvent(new CustomEvent('pulso:state', { detail: { key, raw } }));
      } catch {
        /* sem window */
      }
    }
  }, [key, value]);

  useEffect(() => {
    function onState(ev: Event) {
      const detail = (ev as CustomEvent<{ key?: string; raw?: string }>).detail;
      if (!detail || detail.key !== key || typeof detail.raw !== 'string') return;
      const novo = detail.raw;
      setValue((prev) => {
        if (JSON.stringify(prev) === novo) return prev;
        try {
          const parsed = JSON.parse(novo) as T;
          return migrate ? migrate(parsed) : parsed;
        } catch {
          return prev;
        }
      });
    }
    window.addEventListener('pulso:state', onState);
    return () => window.removeEventListener('pulso:state', onState);
  }, [key, migrate]);

  // Outra aba mudou o mesmo dado: acompanha em vez de sobrescrever com cópia velha.
  useEffect(() => {
    function onStorage(ev: StorageEvent) {
      if (ev.key !== key || ev.newValue === null) return;
      const novo = ev.newValue;
      setValue((prev) => {
        // Mesmo conteúdo: mantém a referência para não entrar em pingue-pongue entre abas.
        if (JSON.stringify(prev) === novo) return prev;
        try {
          const parsed = JSON.parse(novo) as T;
          return migrate ? migrate(parsed) : parsed;
        } catch {
          return prev;
        }
      });
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key, migrate]);

  return [value, setValue] as const;
}
