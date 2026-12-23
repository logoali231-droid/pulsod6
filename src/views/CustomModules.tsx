import { useMemo, useState } from 'react';
import type { CustomModule } from '../types';
import { normalizedCustomKey } from '../lib/customModules';
import { MODULES } from '../data/modules';


interface Props {
  chars: CustomModule[];
  setChars: React.Dispatch<React.SetStateAction<CustomModule[]>>;
  onDelete?: (key: string) => void;
  onClose: () => void;
}

interface Form {
  name: string;
  summary: string;
  rules: string[];
  hasValue: boolean;
  valueLabel: string;
  valueMax: number;
}

const vazio = (): Form => ({
  name: '',
  summary: '',
  rules: [''],
  hasValue: false,
  valueLabel: '',
  valueMax: 5,
});

/** Exemplo no estilo da ficha: Magia e Oculto / Mística. */
const EXEMPLO: Form = {
  name: 'Magia e Oculto',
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

export default function CustomModules({ chars, setChars, onDelete, onClose }: Props) {
  const [form, setForm] = useState<Form>(vazio);
  const [editando, setEditando] = useState<string | null>(null);
  const [erro, setErro] = useState('');

  const kee = useMemo(() => normalizedCustomKey(form.name), [form.name]);
  const nomeJaUsado = chars.some((m) => m.key === kee && m.key !== editando);
  const valido = form.name.trim().length >= 2 && !nomeJaUsado;

  function patch(p: Partial<Form>) {
    setForm((prev) => ({ ...prev, ...p }));
  }

  function salvar(ev: React.FormEvent) {
    ev.preventDefault();
    setErro('');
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
      icon: '🧩',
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
    setForm({
      name: m.name,
      summary: m.summary,
      rules: m.rules.length > 0 ? [...m.rules] : [''],
      hasValue: !!m.value,
      valueLabel: m.value?.label ?? '',
      valueMax: m.value?.max ?? 5,
    });
    document.getElementById('mod-form-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
          <button className="btn sm ghost" onClick={onClose}>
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
            <li>Escreva um <strong>resumo</strong> em uma linha: o que o módulo muda na mesa.</li>
            <li>Escreva as <strong>regras</strong>, uma em cada campo. Use <strong>+ Adicionar regra</strong> para criar mais campos.</li>
            <li>Se o módulo tem um número (nível, pistas, estoque), marque <strong>valor na ficha</strong> e dê o rótulo e o máximo.</li>
            <li>Clique em <strong>Criar módulo</strong>. Ele aparece na criação de ficha e na aba Mesa.</li>
            <li>Ligue o módulo na ficha ou na Mesa. Para remover, clique em <strong>Apagar</strong> na lista de módulos salvos.</li>
          </ol>
          <button
            type="button"
            className="btn sm"
            onClick={() => { setEditando(null); setForm(EXEMPLO); setErro(''); }}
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
              Cada campo vira um item numerado no painel da ficha.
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

          {erro && <div className="hint-box" style={{ color: 'var(--red)', borderColor: 'var(--red)' }}>{erro}</div>}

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
          <h4>Módulos salvos ({chars.length})</h4>
          {chars.length === 0 ? (
            <div className="tiny muted">Nenhum módulo personalizado ainda. Use o formulário acima.</div>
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
                  <div className="row" style={{ gap: 4 }}>
                    <button className="btn sm" onClick={() => editar(m)}>
                      Editar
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