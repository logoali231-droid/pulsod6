import { useMemo, useState } from 'react';
import type { CompendiumEntry } from '../types';
import { uid } from '../lib/dice';

const CATEGORIES: CompendiumEntry['category'][] = [
  'Magia',
  'Implante',
  'Arma',
  'Armadura',
  'Item',
  'Inimigo',
  'Truque',
  'Regra',
];

interface Props {
  entries: CompendiumEntry[];
  setEntries: React.Dispatch<React.SetStateAction<CompendiumEntry[]>>;
}

export default function Compendium({ entries, setEntries }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('Todos');
  const [editing, setEditing] = useState<CompendiumEntry | null>(null);
  const [showForm, setShowForm] = useState(false);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return entries.filter((e) => {
      const inCat = category === 'Todos' || e.category === category;
      const inQuery = !q || `${e.name} ${e.text} ${e.tags.join(' ')}`.toLowerCase().includes(q);
      return inCat && inQuery;
    });
  }, [entries, query, category]);

  function save(entry: CompendiumEntry) {
    setEntries((prev) => {
      const exists = prev.some((x) => x.id === entry.id);
      return exists ? prev.map((x) => (x.id === entry.id ? entry : x)) : [entry, ...prev];
    });
    setEditing(null);
    setShowForm(false);
  }

  function startNew() {
    setEditing({
      id: uid('home'),
      name: '',
      category: 'Magia',
      tags: [],
      text: '',
      custom: true,
    });
    setShowForm(true);
  }

  function remove(entry: CompendiumEntry) {
    if (!confirm(`Apagar “${entry.name}”?`)) return;
    setEntries((prev) => prev.filter((x) => x.id !== entry.id));
  }

  const counts = CATEGORIES.map((c) => ({ c, n: entries.filter((e) => e.category === c).length }));

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Compêndio e homebrew</h2>
          <p>
            Consulta rápida das regras, magias, implantes, itens e inimigos. Crie o seu próprio
            conteúdo: ele fica salvo neste aparelho e entra nas buscas.
          </p>
        </div>
        <button className="btn primary" onClick={startNew}>
          + Criar homebrew
        </button>
      </div>

      <input
        className="input"
        placeholder="Buscar magia, item, truque, regra…"
        value={query}
        onChange={(ev) => setQuery(ev.target.value)}
        style={{ marginBottom: 10 }}
      />

      <div className="row" style={{ marginBottom: 14 }}>
        <button className={`chip ${category === 'Todos' ? 'active' : ''}`} onClick={() => setCategory('Todos')}>
          Todos ({entries.length})
        </button>
        {counts.map(({ c, n }) => (
          <button key={c} className={`chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>
            {c}s ({n})
          </button>
        ))}
      </div>

      {showForm && editing && (
        <div className="panel" style={{ borderColor: 'var(--accent)' }}>
          <h3>{entries.some((x) => x.id === editing.id) ? 'Editar entrada' : 'Nova entrada homebrew'}</h3>
          <div className="grid g2">
            <label className="field">
              <span>Nome</span>
              <input
                className="input"
                value={editing.name}
                onChange={(ev) => setEditing({ ...editing, name: ev.target.value })}
                placeholder="Ex: Lâmina de Sal"
              />
            </label>
            <label className="field">
              <span>Categoria</span>
              <select
                className="select"
                value={editing.category}
                onChange={(ev) => setEditing({ ...editing, category: ev.target.value as CompendiumEntry['category'] })}
              >
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            <span>Texto / efeito</span>
            <textarea
              className="textarea"
              value={editing.text}
              onChange={(ev) => setEditing({ ...editing, text: ev.target.value })}
              placeholder="Ex: 3 sucessos · Dano 3 contra criaturas do vazio."
            />
          </label>
          <label className="field">
            <span>Etiquetas (separe com vírgula)</span>
            <input
              className="input"
              value={editing.tags.join(', ')}
              onChange={(ev) =>
                setEditing({
                  ...editing,
                  tags: ev.target.value
                    .split(',')
                    .map((t) => t.trim())
                    .filter(Boolean),
                })
              }
              placeholder="dano, área, acesso 3"
            />
          </label>
          <div className="row">
            <button className="btn primary" onClick={() => save(editing)} disabled={!editing.name.trim()}>
              Salvar
            </button>
            <button
              className="btn ghost"
              onClick={() => {
                setEditing(null);
                setShowForm(false);
              }}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      <div className="grid g2" style={{ marginTop: 14 }}>
        {filtered.length === 0 && <div className="empty">Nada encontrado. Tente outro termo.</div>}
        {filtered.map((entry) => (
          <article key={entry.id} className="entry">
            <div className="row between">
              <h4>
                {entry.name}
                {entry.custom && <span className="badge-count" style={{ marginLeft: 6 }}>homebrew</span>}
              </h4>
              <div className="row" style={{ gap: 4 }}>
                {entry.custom && (
                  <>
                    <button
                      className="btn sm ghost"
                      onClick={() => {
                        setEditing(entry);
                        setShowForm(true);
                      }}
                    >
                      Editar
                    </button>
                    <button className="btn sm danger" onClick={() => remove(entry)}>
                      ✕
                    </button>
                  </>
                )}
              </div>
            </div>
            <p>{entry.text}</p>
            <div className="tags">
              <span className="chip" style={{ fontSize: 12 }}>
                {entry.category}
              </span>
              {entry.tags.map((t) => (
                <span key={t} className="tag" style={{ fontSize: 12 }}>
                  {t}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
