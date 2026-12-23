import { useEffect, useMemo, useRef, useState } from 'react';
import type { CustomModule } from '../types';
import { isCustomModule } from '../types';
import { normalizedCustomKey, sanitizeCustomModules } from '../lib/customModules';
import { MODULES } from '../data/modules';

interface Props {
  chars: CustomModule[];
  setChars: React.Dispatch<React.SetStateAction<CustomModule[]>>;
  onDelete?: (key: string) => void;
  onClose: () => void;
}

interface Form {
  name: string;
  icon: string;
  summary: string;
  rules: string[];
  hasValue: boolean;
  valueLabel: string;
  valueMax: number;
}

const ICONES = [
  '🧩', '✨', '🔮', '⚗️', '🗺️', '⚔️', '🛡️', '🔥', '❄️', '🌙',
  '☀️', '🧪', '📜', '💀', '🐺', '🚀', '⚙️', '🎭', '🧭', '🌿',
];

const vazio = (): Form => ({
  name: '',
  icon: '🧩',
  summary: '',
  rules: [''],
  hasValue: false,
  valueLabel: '',
  valueMax: 5,
});

/** Exemplo no estilo da ficha: Magia e Oculto / Mística. */
const EXEMPLO: Form = {
  name: 'Magia e Oculto',
  icon: '🔮',
  summary: 'Módulo arcano: rituais gastam Mística e podem sair de controle.',
  rules: [
    'Mística (0–5) é a reserva de dados para rituais.',
    'Ritual: gaste 1 Mística e role Mente + Saber contra a Dif do ritual.',
    'Sucesso: o ritual funciona; 3+ excedentes dão um detalhe extra.',
    'Falha: a Mística não é gasta, mas o narrador marca uma complicação.',
    'Falha crítica: perde 1 Mística e ganha 1 Estresse.',
    'Descanso longo: recupera 1 Mística.',
  ],
  hasValue: true,
  valueLabel: 'Mística',
  valueMax: 5,
};

function chaveCopia(nome: string, atuais: CustomModule[]): string {
  const base = normalizedCustomKey(`${nome} copia`);
  let chave = base;
  let n = 2;
  while (atuais.some((m) => m.key === chave)) {
    chave = `${base}-${n}`;
    n++;
  }
  return chave;
}

export default function CustomModules({ chars, setChars, onDelete, onClose }: Props) {
  const [form, setForm] = useState<Form>(vazio);
  const [editando, setEditando] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      if (ev.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const kee = useMemo(() => normalizedCustomKey(form.name), [form.name]);
  const nomeJaUsado = chars.some((m) => m.key === kee && m.key !== editando);
  const valido = form.name.trim().length >= 2 && !nomeJaUsado;

  function patch(p: Partial<Form>) {
    setForm((prev) => ({ ...prev, ...p }));
  }

  function moverRegra(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= form.rules.length) return;
    setForm((prev) => {
      const rules = [...prev.rules];
      [rules[i], rules[j]] = [rules[j], rules[i]];
      return { ...prev, rules };
    });
  }

  function salvar(ev: React.FormEvent) {
    ev.preventDefault();
    setErro('');
    setAviso('');
    if (!valido) {
      setErro(
        nomeJaUsado
          ? `Já existe um módulo com o nome “${form.name}”. Use outro nome.`
          : 'Dê ao módulo pelo menos 2 caracteres de nome.'
      );
      return;
    }
    const regras = form.rules.map((r) => r.trim()).filter(Boolean);
    if (regras.length === 0) {
      setErro('Escreva pelo menos uma regra.');
      return;
    }
    const def: CustomModule = {
      key: editando ?? kee,
      name: form.name.trim(),
      icon: form.icon || '🧩',
      summary: form.summary.trim() || 'Módulo criado pela mesa (sem resumo).',
      rules: regras,
      value:
        form.hasValue && form.valueLabel.trim()
          ? {
              label: form.valueLabel.trim(),
              max: Math.max(1, Math.floor(form.valueMax || 1)),
              hint: undefined,
            }
          : undefined,
    };
    setChars((prev) =>
      editando ? prev.map((m) => (m.key === editando ? def : m)) : [def, ...prev]
    );
    setForm(vazio());
    setEditando(null);
  }

  function editar(m: CustomModule) {
    setEditando(m.key);
    setErro('');
    setAviso('');
    setForm({
      name: m.name,
      icon: m.icon || '🧩',
      summary: m.summary,
      rules: m.rules.length > 0 ? [...m.rules] : [''],
      hasValue: !!m.value,
      valueLabel: m.value?.label ?? '',
      valueMax: m.value?.max ?? 5,
    });
    document.getElementById('mod-form-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function duplicar(m: CustomModule) {
    const nome = `${m.name} (cópia)`.slice(0, 100);
    const copia: CustomModule = {
      ...m,
      key: chaveCopia(m.name, chars),
      name: nome,
      rules: [...m.rules],
      value: m.value ? { ...m.value } : undefined,
    };
    setChars((prev) => [copia, ...prev]);
    setAviso(`“${m.name}” foi duplicado. Você já pode editar a cópia.`);
  }

  function apagar(m: CustomModule) {
    if (!confirm(`Apagar “${m.name}”? Ele sai dos módulos disponíveis e das fichas que o ligaram.`)) return;
    setChars((prev) => prev.filter((x) => x.key !== m.key));
    onDelete?.(m.key);
    if (editando === m.key) {
      setEditando(null);
      setForm(vazio());
    }
  }

  function exportarModulos() {
    const corpo = JSON.stringify(
      {
        app: 'Pulso d6',
        tipo: 'modulos',
        version: 1,
        exportadoEm: new Date().toISOString(),
        modulos: chars,
      },
      null,
      2
    );
    const url = URL.createObjectURL(new Blob([corpo], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pulso-d6-modulos.json';
    a.click();
    URL.revokeObjectURL(url);
    setAviso('Arquivo dos módulos personalizados baixado.');
  }

  async function importarModulos(file: File) {
    setErro('');
    setAviso('');
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const lista = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { modulos?: unknown }).modulos)
          ? (parsed as { modulos: unknown[] }).modulos
          : null;
      if (!lista) throw new Error('arquivo não tem uma lista de módulos');
      const validos = sanitizeCustomModules(lista).filter(isCustomModule);
      if (validos.length === 0) throw new Error('nenhum módulo válido no arquivo');
      let adicionados = 0;
      let ignorados = 0;
      setChars((prev) => {
        const chaves = new Set(prev.map((m) => m.key));
        const novos: CustomModule[] = [];
        for (const m of validos) {
          if (chaves.has(m.key)) {
            ignorados++;
            continue;
          }
          chaves.add(m.key);
          novos.push(m);
          adicionados++;
        }
        return novos.length ? [...novos, ...prev] : prev;
      });
      setAviso(
        adicionados > 0
          ? `${adicionados} módulo(s) importado(s).${ignorados ? ` ${ignorados} já existiam e foram ignorados.` : ''}`
          : 'Todos os módulos do arquivo já existiam neste aparelho.'
      );
    } catch (e) {
      setErro(`Não deu para importar: ${(e as Error).message}.`);
    }
  }

  const preview: CustomModule | null =
    form.name.trim().length > 0 || form.summary.trim().length > 0
      ? {
          key: kee,
          name: form.name.trim() || 'Nome do módulo',
          icon: form.icon || '🧩',
          summary: form.summary.trim() || 'Resumo do módulo aparece aqui.',
          rules: form.rules.map((r) => r.trim()).filter(Boolean),
          value:
            form.hasValue && form.valueLabel.trim()
              ? { label: form.valueLabel.trim(), max: Math.max(1, Math.floor(form.valueMax || 1)) }
              : undefined,
        }
      : null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Criar módulo">
      <div className="modal wizard" style={{ width: 'min(760px, 100%)' }}>
        <div className="row between" style={{ marginBottom: 10 }}>
          <div>
            <h3 id="mod-form-title" style={{ marginBottom: 2 }}>{editando ? 'Editar módulo' : 'Criar módulo'}</h3>
            <span className="tiny muted">
              Módulo homebrew salvo neste aparelho (localStorage). Ele aparece na criação de ficha e na aba Mesa.
            </span>
          </div>
          <button className="btn sm ghost" onClick={onClose} aria-label="Fechar criador de módulo">
            ✕
          </button>
        </div>

        <div className="wizard-steps" style={{ marginBottom: 12 }}>
          <button className={editando ? '' : 'active'} onClick={() => { setEditando(null); setForm(vazio()); setErro(''); }}>
            Novo
          </button>
          <button className={editando ? 'active' : ''} onClick={() => { if (chars[0]) editar(chars[0]); }}>
            Editar
          </button>
        </div>

        <div className="cm-guide">
          <div className="cm-kicker">COMO CRIAR UM MÓDULO</div>
          <ol>
            <li>Dê um <strong>nome</strong> curto. Ex.: Clima e Viagem.</li>
            <li>Escolha um <strong>ícone</strong> para o módulo.</li>
            <li>Escreva um <strong>resumo</strong> em uma linha: o que o módulo muda na mesa.</li>
            <li>Escreva as <strong>regras</strong>, uma em cada campo. Use <strong>+ Adicionar regra</strong> e as setas ↑ ↓ para mudar a ordem.</li>
            <li>Se o módulo tem um número (nível, pistas, estoque), marque <strong>valor na ficha</strong> e dê o rótulo e o máximo.</li>
            <li>Clique em <strong>Criar módulo</strong>. Ele aparece na criação de ficha e na aba Mesa.</li>
            <li>Ligue o módulo na ficha ou na Mesa. Use <strong>Duplicar</strong> para copiar um módulo e <strong>Apagar</strong> para remover.</li>
          </ol>
          <button
            type="button"
            className="btn sm"
            onClick={() => { setEditando(null); setForm(EXEMPLO); setErro(''); setAviso(''); }}
          >
            Usar exemplo
          </button>
        </div>

        <form onSubmit={salvar} className="grid" style={{ gap: 12 }}>
          <label className="field">
            <span>Nome do módulo</span>
            <input
              className="input"
              value={form.name}
              placeholder="Ex: Clima e Viagem"
              onChange={(ev) => patch({ name: ev.target.value })}
            />
            <span className="tiny muted">
              Chave interna: <code>{kee}</code>
              {nomeJaUsado && <span style={{ color: 'var(--red)' }}> — já existe outro com essa chave.</span>}
            </span>
          </label>

          <div className="field">
            <span>Ícone</span>
            <div className="cm-icon-picker" role="group" aria-label="Escolha de ícone">
              {ICONES.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  className={`cm-icon-btn ${form.icon === ic ? 'active' : ''}`}
                  aria-pressed={form.icon === ic}
                  aria-label={`Ícone ${ic}`}
                  onClick={() => patch({ icon: ic })}
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>

          <label className="field">
            <span>Resumo (uma linha)</span>
            <input
              className="input"
              value={form.summary}
              placeholder="O que esse módulo muda na mesa?"
              onChange={(ev) => patch({ summary: ev.target.value })}
            />
          </label>

          <div className="field">
            <span className="cm-rules-head">Regras ({form.rules.length})</span>
            <div className="cm-rule-list">
              {form.rules.map((regra, i) => (
                <div className="cm-rule-row" key={i}>
                  <span className="cm-rule-num">{i + 1}</span>
                  <input
                    className="input"
                    value={regra}
                    placeholder={i === 0 ? 'Ex: Pilha = Atributo + valor. Falha custa 1 Fadiga.' : 'Próxima regra'}
                    onChange={(ev) =>
                      patch({ rules: form.rules.map((r, idx) => (idx === i ? ev.target.value : r)) })
                    }
                  />
                  <button
                    type="button"
                    className="btn sm ghost"
                    aria-label={`Mover regra ${i + 1} para cima`}
                    disabled={i === 0}
                    onClick={() => moverRegra(i, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn sm ghost"
                    aria-label={`Mover regra ${i + 1} para baixo`}
                    disabled={i === form.rules.length - 1}
                    onClick={() => moverRegra(i, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn sm ghost"
                    aria-label={`Remover regra ${i + 1}`}
                    disabled={form.rules.length <= 1}
                    onClick={() => patch({ rules: form.rules.filter((_, idx) => idx !== i) })}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="btn sm"
              style={{ marginTop: 8 }}
              onClick={() => patch({ rules: [...form.rules, ''] })}
            >
              + Adicionar regra
            </button>
            <span className="tiny muted" style={{ display: 'block', marginTop: 6 }}>
              Cada campo vira um item numerado no painel da ficha. Use ↑ e ↓ para mudar a ordem.
            </span>
          </div>

          <div className="hint-box" style={{ margin: 0 }}>
            <label className="row small" style={{ gap: 6 }}>
              <input
                type="checkbox"
                checked={form.hasValue}
                onChange={(ev) => patch({ hasValue: ev.target.checked })}
              />
              Este módulo tem um valor na ficha (ex.: nível, pistas, estoque pessoal)
            </label>
          </div>

          {form.hasValue && (
            <div className="grid g2" style={{ gap: 10 }}>
              <label className="field">
                <span>Rótulo do valor</span>
                <input
                  className="input"
                  value={form.valueLabel}
                  placeholder="Ex: Nível"
                  onChange={(ev) => patch({ valueLabel: ev.target.value })}
                />
              </label>
              <label className="field">
                <span>Máximo</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={100}
                  value={form.valueMax}
                  onChange={(ev) => patch({ valueMax: Number(ev.target.value) || 1 })}
                />
              </label>
            </div>
          )}

          {preview && (
            <div className="field">
              <span>Prévia na ficha</span>
              <div className="cm-sheet cm-preview">
                <div className="cm-kicker">MÓDULO PERSONALIZADO</div>
                <div className="cm-val-row">
                  <div className="grow">
                    <div className="cm-title">
                      {preview.value
                        ? `${preview.value.label.toUpperCase()} · ${preview.name.toUpperCase()}`
                        : preview.name.toUpperCase()}
                    </div>
                    <div className="tiny muted">
                      {preview.icon} {preview.summary}
                      {preview.value ? ` · valor 0–${preview.value.max}` : ''}
                    </div>
                  </div>
                </div>
                {preview.rules.length > 0 && (
                  <ol className="cm-rules">
                    {preview.rules.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          )}

          {erro && <div className="hint-box" style={{ color: 'var(--red)', borderColor: 'var(--red)' }}>{erro}</div>}
          {aviso && <div className="hint-box" role="status">{aviso}</div>}

          <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            {editando && (
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => {
                  setEditando(null);
                  setForm(vazio());
                  setErro('');
                }}
              >
                Cancelar edição
              </button>
            )}
            <button type="submit" className="btn primary" disabled={!valido}>
              {editando ? 'Salvar alterações' : 'Criar módulo'}
            </button>
          </div>
        </form>

        <div className="panel" style={{ marginTop: 16 }}>
          <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
            <h4 style={{ margin: 0 }}>Módulos salvos ({chars.length})</h4>
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className="btn sm"
                onClick={exportarModulos}
                disabled={chars.length === 0}
                title="Baixar um arquivo com todos os módulos personalizados"
              >
                Exportar módulos
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => fileRef.current?.click()}
                title="Carregar módulos de um arquivo exportado"
              >
                Importar módulos
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                onChange={(ev) => {
                  const f = ev.target.files?.[0];
                  if (f) void importarModulos(f);
                  ev.target.value = '';
                }}
              />
            </div>
          </div>
          {chars.length === 0 ? (
            <div className="tiny muted" style={{ marginTop: 8 }}>
              Nenhum módulo personalizado ainda. Use o formulário acima.
            </div>
          ) : (
            <div className="grid" style={{ gap: 6, marginTop: 8 }}>
              {chars.map((m) => (
                <div key={m.key} className="sub-row" style={{ alignItems: 'flex-start' }}>
                  <div className="grow">
                    <div className="small">
                      {m.icon} <strong>{m.name}</strong>{' '}
                      <span className="tiny muted">
                        ({m.rules.length} regra(s){m.value ? ` · valor ${m.value.label} 0–${m.value.max}` : ''})
                      </span>
                    </div>
                    <div className="tiny muted">{m.summary}</div>
                  </div>
                  <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                    <button className="btn sm" onClick={() => editar(m)}>
                      Editar
                    </button>
                    <button className="btn sm" onClick={() => duplicar(m)}>
                      Duplicar
                    </button>
                    <button className="btn sm ghost" onClick={() => apagar(m)}>
                      Apagar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="tiny muted" style={{ marginTop: 8 }}>
            Oficiais para referência: {MODULES.map((m) => m.name).join(' · ')}
          </div>
        </div>

        <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
          <button className="btn sm" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
