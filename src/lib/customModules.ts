import { usePersistentState } from './store';
import type { CustomModule } from '../types';
import { isCustomModule, type CustomModuleValue } from '../types';

export const CUSTOM_MODULES_KEY = 'pulso.customModules.v1';

/**
 * Módulos homebrew salvos no navegador. A validação na leitura evita que um
 * backup antigo ou uma chave corrompida abra a ficha com um módulo quebrado.
 */
export function sanitizeCustomModules(raw: unknown): CustomModule[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomModule[] = [];
  const vistos = new Set<string>();
  for (const item of raw) {
    if (!isCustomModule(item)) continue;
    if (vistos.has(item.key)) continue;
    vistos.add(item.key);
    out.push({
      key: item.key,
      name: item.name.slice(0, 120),
      icon: typeof item.icon === 'string' ? item.icon : '🧩',
      summary: item.summary.slice(0, 200),
      rules: item.rules.slice(0, 60).map((r) => r.slice(0, 1200)),
      value:
        item.value && typeof item.value.max === 'number' && item.value.max > 0
          ? {
              label: String(item.value.label).slice(0, 80),
              max: Math.min(100, Math.max(1, Math.floor(item.value.max))),
              hint:
                typeof item.value.hint === 'function'
                  ? item.value.hint
                  : undefined,
            } as unknown as CustomModuleValue
          : undefined,
    });
  }
  return out;
}

/** Chave única para o módulo, a partir do nome digitado pelo mestre. */
export function normalizedCustomKey(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `custom:${slug || 'modulo'}`;
}

/** Número do módulo oficial; módulo homebrew usa o selo "HB". */
export function moduleBadge(m: object): string {
  return 'n' in m && m.n ? String((m as { n?: string | number }).n) : 'HB';
}

export function useCustomModules() {
  return usePersistentState<CustomModule[]>(CUSTOM_MODULES_KEY, [], sanitizeCustomModules);
}