import { useMemo, useState } from 'react';
import type { CompendiumEntry } from '../types';
import { uid } from '../lib/dice';
import { DEFAULT_ENTRIES } from '../data/compendium';
import * as compendiumData from '../data/compendium';
import * as rulesData from '../data/rules';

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

type Origem = 'Todos' | 'Padrão' | 'Homebrew';

interface RolagemGerador {
  titulo: string;
  dados: number[];
  resultado: string;
}

const d6 = () => 1 + Math.floor(Math.random() * 6);

/** Texto legível de um valor de tabela exportado pelo lote B. */
function textoDaTabela(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'string') return valor;
  if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor);
  if (Array.isArray(valor)) return valor.map(textoDaTabela).filter(Boolean).join(' · ');
  if (typeof valor === 'object') {
    return Object.entries(valor as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${textoDaTabela(v)}`)
      .join(' · ');
  }
  return String(valor);
}

/**
 * Procura uma tabela/gerador exportado pelo lote B (data/compendium ou
 * data/rules) por padrão de nome. Aceita função que rola/consulta, lista
 * indexada pelo dado (1–6) ou mapa por face. Sem export, devolve '' e o
 * botão vira só rolagem + busca na entrada correspondente do compêndio —
 * nenhuma regra é inventada aqui.
 */
interface GeradoresLivro {
  rolarInterludio?: (dado: number) => unknown;
  gerarEncontroModulo8?: (dados: [number, number, number]) => unknown;
  gerarInimigoCore3d6?: (dados: [number, number, number]) => unknown;
}

function consultarGeradorConhecido(titulo: string, dados: number[]): string {
  const g = rulesData as unknown as GeradoresLivro;
  try {
    if (/Interlúdio/.test(titulo) && g.rolarInterludio) {
      const r = g.rolarInterludio(dados[0]) as { clima?: string; pergunta?: string; efeito?: string };
      return [r.clima, r.pergunta, r.efeito].filter(Boolean).join(' — ') || textoDaTabela(r);
    }
    if (/Módulo 8/.test(titulo) && g.gerarEncontroModulo8) {
      const r = g.gerarEncontroModulo8(dados as [number, number, number]) as {
        tipo?: string;
        ameaca?: string;
        complicacao?: string;
      };
      return [r.tipo, r.ameaca, r.complicacao && `complicação: ${r.complicacao}`]
        .filter(Boolean)
        .join(' · ') || textoDaTabela(r);
    }
    if (/core/.test(titulo) && g.gerarInimigoCore3d6) {
      const r = g.gerarInimigoCore3d6(dados as [number, number, number]) as {
        archetype?: string;
        subtipo?: string;
        trick?: string;
      };
      return [r.archetype, r.subtipo, r.trick].filter(Boolean).join(' · ') || textoDaTabela(r);
    }
  } catch {
    /* cai para a consulta genérica */
  }
  return '';
}

function consultarTabela(padrao: RegExp, dados: number[]): string {
  const fontes = [compendiumData, rulesData] as unknown as Record<string, unknown>[];
  for (const fonte of fontes) {
    for (const [nome, valor] of Object.entries(fonte)) {
      if (!padrao.test(nome)) continue;
      try {
        if (typeof valor === 'function') {
          const fn = valor as (...args: unknown[]) => unknown;
          // Tenta com os dados rolados; se a função não os usa, o resultado é o dela.
          const saida = fn(...dados);
          const texto = textoDaTabela(saida);
          if (texto) return texto;
          continue;
        }
        if (Array.isArray(valor)) {
          // Lista de listas: uma por dado (gerador 3d6). Lista simples: face do 1d6.
          if (valor.length && valor.every((v) => Array.isArray(v))) {
            const partes = dados.map((d, i) => {
              const lista = valor[i] as unknown[] | undefined;
              return lista ? textoDaTabela(lista[d - 1]) : '';
            });
            const texto = partes.filter(Boolean).join(' · ');
            if (texto) return texto;
          } else if (dados.length === 1) {
            const texto = textoDaTabela(valor[dados[0] - 1]);
            if (texto) return texto;
          }
          continue;
        }
        if (valor && typeof valor === 'object' && dados.length === 1) {
          const mapa = valor as Record<string, unknown>;
          const texto = textoDaTabela(mapa[String(dados[0])] ?? mapa[dados[0] - 1]);
          if (texto) return texto;
        }
      } catch {
        /* export em formato inesperado: segue para a busca no compêndio */
      }
    }
  }
  return '';
}

export default function Compendium({ entries, setEntries }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('Todos');
  const [origem, setOrigem] = useState<Origem>('Todos');
  const [editing, setEditing] = useState<CompendiumEntry | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [rolagem, setRolagem] = useState<RolagemGerador | null>(null);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return entries.filter((e) => {
      const inCat = category === 'Todos' || e.category === category;
      const inOrigem =
        origem === 'Todos' || (origem === 'Homebrew' ? e.custom : !e.custom);
      const inQuery = !q || `${e.name} ${e.text} ${e.tags.join(' ')}`.toLowerCase().includes(q);
      return inCat && inOrigem && inQuery;
    });
  }, [entries, query, category, origem]);

  const customCount = entries.filter((e) => e.custom).length;
  // Padrões desatualizados em relação ao livro (o merge da abertura já
  // atualiza; isto cobre trocas dentro da sessão, ex.: importação).
  const padroesDesatualizados = useMemo(() => {
    const porId = new Map(entries.map((e) => [e.id, e]));
    return DEFAULT_ENTRIES.some((padrao) => {
      const atual = porId.get(padrao.id);
      return !atual || (!atual.custom && (atual.text !== padrao.text || atual.name !== padrao.name));
    });
  }, [entries]);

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

  function duplicar(entry: CompendiumEntry) {
    setEditing({ ...entry, id: uid('home'), name: `${entry.name} (minha versão)`, custom: true });
    setShowForm(true);
  }

  function remove(entry: CompendiumEntry) {
    if (!confirm(`Apagar “${entry.name}”?`)) return;
    setEntries((prev) => prev.filter((x) => x.id !== entry.id));
  }

  /** Restaura os padrões do livro, preservando todo o homebrew (#144). */
  function restaurarPadroes() {
    if (
      !confirm(
        'Restaurar as entradas padrão do livro? As padrão voltam ao texto atual; seu homebrew é preservado.'
      )
    )
      return;
    setEntries((prev) => {
      const custom = prev.filter((e) => e.custom);
      const idsCustom = new Set(custom.map((e) => e.id));
      return [...custom, ...DEFAULT_ENTRIES.filter((e) => !idsCustom.has(e.id))];
    });
  }

  function rolarGerador(titulo: string, quantidade: number, padrao: RegExp, busca: string) {
    const dados = Array.from({ length: quantidade }, d6);
    const resultado = consultarGeradorConhecido(titulo, dados) || consultarTabela(padrao, dados);
    setRolagem({ titulo, dados, resultado });
    if (!resultado) {
      // Sem tabela exportada: mostra os dados e abre a entrada do compêndio.
      setCategory('Todos');
      setOrigem('Todos');
      setQuery(busca);
    }
  }

  const counts = CATEGORIES.map((c) => ({ c, n: entries.filter((e) => e.category === c).length }));

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Compêndio e homebrew</h2>
          <p>
            Consulta rápida das regras, magias, implantes, itens e inimigos. Entradas{' '}
            <strong>padrão do livro</strong> se atualizam sozinhas a cada abertura; o seu{' '}
            <strong>homebrew</strong> fica salvo neste aparelho e entra nas buscas.
          </p>
        </div>
        <div className="row">
          <button className="btn ghost" onClick={restaurarPadroes}>
            Restaurar padrões
          </button>
          <button className="btn primary" onClick={startNew}>
            + Criar homebrew
          </button>
        </div>
      </div>

      {padroesDesatualizados && (
        <div className="hint-box" role="status">
          Há entradas padrão novas ou corrigidas nos livros que ainda não estão aqui.{' '}
          <button className="btn sm" onClick={restaurarPadroes}>
            Restaurar padrões agora
          </button>{' '}
          (seu homebrew é preservado).
        </div>
      )}

      <div className="panel">
        <h3>Geradores do livro</h3>
        <p className="small muted">
          Interlúdio (Módulo 8): 1d6 define o clima do intervalo. Encontro rápido (Módulo 8) e
          inimigo em 30s (core): 3d6 cruzados nas tabelas do livro.
        </p>
        <div className="row">
          <button
            className="btn"
            onClick={() => rolarGerador('Interlúdio (1d6)', 1, /interlud/i, 'interlúdio')}
          >
            🎲 Interlúdio 1d6
          </button>
          <button
            className="btn"
            onClick={() =>
              rolarGerador('Encontro rápido — Módulo 8 (3d6)', 3, /(encontro|gerador).*3d6|3d6.*(encontro|gerador)/i, 'gerador')
            }
          >
            🎲 Encontro 3d6 (Módulo 8)
          </button>
          <button
            className="btn"
            onClick={() =>
              rolarGerador('Gerador de inimigo — core (3d6)', 3, /(inimigo|antagonista).*3d6|3d6.*(inimigo|antagonista)/i, 'gerador de inimigo')
            }
          >
            🎲 Inimigo 3d6 (core)
          </button>
        </div>
        {rolagem && (
          <div className="hint-box" role="status">
            <strong>{rolagem.titulo}:</strong> {rolagem.dados.join(' · ')}
            {rolagem.resultado ? (
              <> — {rolagem.resultado}</>
            ) : (
              <> — cruze os dados na tabela da entrada abaixo.</>
            )}
          </div>
        )}
      </div>

      <input
        className="input"
        placeholder="Buscar magia, item, truque, regra…"
        value={query}
        onChange={(ev) => setQuery(ev.target.value)}
        style={{ marginBottom: 10 }}
      />

      <div className="row" style={{ marginBottom: 8 }}>
        {(['Todos', 'Padrão', 'Homebrew'] as Origem[]).map((o) => (
          <button key={o} className={`chip ${origem === o ? 'active' : ''}`} onClick={() => setOrigem(o)}>
            {o === 'Todos'
              ? `Todas (${entries.length})`
              : o === 'Padrão'
                ? `Padrão do livro (${entries.length - customCount})`
                : `Homebrew (${customCount})`}
          </button>
        ))}
      </div>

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
            <button className="btn primary" onClick={() => save({ ...editing, custom: true })} disabled={!editing.name.trim()}>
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
                <span className="badge-count" style={{ marginLeft: 6 }}>
                  {entry.custom ? 'homebrew' : 'padrão do livro'}
                </span>
              </h4>
              <div className="row" style={{ gap: 4 }}>
                {entry.custom ? (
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
                ) : (
                  <button className="btn sm ghost" onClick={() => duplicar(entry)}>
                    Duplicar como homebrew
                  </button>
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
