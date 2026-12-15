import { useEffect } from 'react';
import { usePersistentState } from './store';

export const THEMES = [
  { key: 'Cyberpunk', name: 'Cyberpunk', hint: 'neon, aço e azul frio' },
  { key: 'Fantasia', name: 'Fantasia', hint: 'dourado, pedra e verde' },
  { key: 'Terror', name: 'Terror', hint: 'sangue e cinza' },
  { key: 'Pós-Apocalíptico', name: 'Pós-Apocalíptico', hint: 'ferrugem e areia' },
];

export function applyTheme(key: string) {
  const alvo = THEMES.some((t) => t.key === key) ? key : 'Cyberpunk';
  document.documentElement.dataset.theme = alvo;
  // a barra do sistema acompanha a cor de fundo do tema
  const fundo = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && fundo) meta.setAttribute('content', fundo);
}

export function useTheme() {
  const [theme, setTheme] = usePersistentState<string>('pulso.theme', 'Cyberpunk');
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);
  return [theme, setTheme] as const;
}
