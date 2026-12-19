import { useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { uid, clamp } from '../lib/dice';

export type CronicaTag = 'Sessão' | 'Evento' | 'NPC' | 'Local' | 'Item' | 'Outro';

export interface CronicaEntry {
  id: string;
  sessao: number;
  titulo: string;
  texto: string;
  tag: CronicaTag;
  /** true = entrada sem segredos, que pode ser mostrada aos jogadores. */
  publico: boolean;
  at: number;
}

export const CRONICA_TAGS: CronicaTag[] = ['Sessão', 'Evento', 'NPC', 'Local', 'Item', 'Outro'];

export type LoreTipo = 'Lugar' | 'Facção' | 'NPC' | 'Criatura' | 'Item' | 'Fato';

export const LORE_TIPOS: LoreTipo[] = ['Lugar', 'Facção', 'NPC', 'Criatura', 'Item', 'Fato'];

export interface LoreEntry {
  id: string;
  nome: string;
  tipo: LoreTipo;
  texto: string;
  tags: string[];
  /** Segredo do narrador: não mostrar aos jogadores. */
  segredo: boolean;
  at: number;
}

const num = (v: unknown, padrao: number) => (typeof v === 'number' && Number.isFinite(v) ? v : padrao);
const texto = (v: unknown) => (typeof v === 'string' ? v : '');

/** Lê a crônica salva; formato inesperado lança erro para o store guardar a cópia. */
export function migrateCronica(raw: unknown): CronicaEntry[] {
  if (!Array.isArray(raw)) throw new Error('crônica salva em formato inesperado');
  const out: CronicaEntry[] = [];
  const vistos = new Set<string>();
  for (const item of raw as Record<string, unknown>[]) {
    if (!item || typeof item !== 'object') continue;
    let id = texto(item.id);
    if (!id || vistos.has(id)) id = uid('cro');
    vistos.add(id);
    const tag = CRONICA_TAGS.includes(item.tag as CronicaTag) ? (item.tag as CronicaTag) : 'Sessão';
    out.push({
      id,
      sessao: clamp(Math.floor(num(item.sessao, 1)), 0, 9999),
      titulo: texto(item.titulo).trim() || 'Sem título',
      texto: texto(item.texto),
      tag,
      publico: item.publico === true,
      at: num(item.at, Date.now()),
    });
  }
  return out;
}

/** Lê o lore salvo; formato inesperado lança erro para o store guardar a cópia. */
export function migrateLore(raw: unknown): LoreEntry[] {
  if (!Array.isArray(raw)) throw new Error('lore salvo em formato inesperado');
  const out: LoreEntry[] = [];
  const vistos = new Set<string>();
  for (const item of raw as Record<string, unknown>[]) {
    if (!item || typeof item !== 'object') continue;
    let id = texto(item.id);
    if (!id || vistos.has(id)) id = uid('lore');
    vistos.add(id);
    const tipo = LORE_TIPOS.includes(item.tipo as LoreTipo) ? (item.tipo as LoreTipo) : 'Fato';
    const tags = Array.isArray(item.tags)
      ? (item.tags as unknown[]).map((t) => texto(t).trim()).filter(Boolean)
      : [];
    out.push({
      id,
      nome: texto(item.nome).trim() || 'Sem nome',
      tipo,
      texto: texto(item.texto),
      tags,
      segredo: item.segredo === true,
      at: num(item.at, Date.now()),
    });
  }
  return out;
}

function dataCurta(ts: number): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function carimbo(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function baixarTexto(nome: string, corpo: string) {
  const url = URL.createObjectURL(new Blob([corpo], { type: 'text/markdown' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

export function cronicaParaMd(entries: CronicaEntry[]): string {
  const ordenadas = [...entries].sort((a, b) => a.sessao - b.sessao || a.at - b.at);
  const linhas = ordenadas.map((e) => {
    const meta = `_${e.tag} · ${dataCurta(e.at)}${e.publico ? '' : ' · só narrador'}_`;
    return `## Sessão ${e.sessao} · ${e.titulo}\n${meta}\n\n${e.texto || '(sem texto)'}`;
  });
  return `# Crônica da campanha · Pulso d6\n\n${linhas.join('\n\n') || '(vazia)'}\n`;
}

export function loreParaMd(entries: LoreEntry[]): string {
  const ordenadas = [...entries].sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nome.localeCompare(b.nome));
  const linhas = ordenadas.map((e) => {
    const meta = [`_${e.tipo}_`, e.segredo ? '_segredo do narrador_' : '', e.tags.length ? `tags: ${e.tags.join(', ')}` : '']
      .filter(Boolean)
      .join(' · ');
    return `## ${e.nome}\n${meta}\n\n${e.texto || '(sem texto)'}`;
  });
  return `# Lore do mundo · Pulso d6\n\n${linhas.join('\n\n') || '(vazio)'}\n`;
}

interface FormCronica {
  sessao: string;
  titulo: string;
  texto: string;
  tag: CronicaTag;
  publico: boolean;
}

function CronicaPanel({
  entries,
  setEntries,
  nextSessao,
}: {
  entries: CronicaEntry[];
  setEntries: Dispatch<SetStateAction<CronicaEntry[]>>;
  nextSessao: number;
}) {
  const [form, setForm] = useState<FormCronica | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<'Todas' | CronicaTag>('Todas');

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return entries
      .filter((e) => filtro === 'Todas' || e.tag === filtro)
      .filter((e) => !q || `${e.titulo} ${e.texto} ${e.tag} ${e.sessao}`.toLowerCase().includes(q))
      .sort((a, b) => b.sessao - a.sessao || b.at - a.at);
  }, [entries, busca, filtro]);

  function abrirNova() {
    setEditId(null);
    setForm({ sessao: String(nextSessao), titulo: '', texto: '', tag: 'Sessão', publico: true });
  }

  function abrirEdicao(e: CronicaEntry) {
    setEditId(e.id);
    setForm({ sessao: String(e.sessao), titulo: e.titulo, texto: e.texto, tag: e.tag, publico: e.publico });
  }

  function salvar() {
    if (!form || !form.titulo.trim()) return;
    const base = {
      sessao: clamp(Math.floor(Number(form.sessao) || 0), 0, 9999),
      titulo: form.titulo.trim(),
      texto: form.texto.trim(),
      tag: form.tag,
      publico: form.publico,
    };
    if (editId) {
      setEntries((prev) => prev.map((e) => (e.id === editId ? { ...e, ...base } : e)));
    } else {
      setEntries((prev) => [{ id: uid('cro'), at: Date.now(), ...base }, ...prev]);
    }
    setForm(null);
    setEditId(null);
  }

  function remover(e: CronicaEntry) {
    if (!confirm(`Apagar a entrada “${e.titulo}” (Sessão ${e.sessao}) da crônica?`)) return;
    setEntries((prev) => prev.filter((x) => x.id !== e.id));
  }

  return (
    <div className="panel">
      <div className="row between">
        <h3 style={{ marginBottom: 0 }}>Crônica da campanha</h3>
        <div className="row" style={{ gap: 6 }}>
          <span className="tiny muted">{entries.length} entrada(s)</span>
          <button
            className="btn sm"
            disabled={!entries.length}
            onClick={() => baixarTexto(`pulso-d6-cronica-${carimbo()}.md`, cronicaParaMd(entries))}
          >
            ⬇️ .md
          </button>
          <button className="btn sm primary" onClick={abrirNova}>
            ➕ Nova
          </button>
        </div>
      </div>
      <div className="tiny muted" style={{ margin: '6px 0 10px' }}>
        A história da mesa: o que aconteceu em cada sessão. Fica neste aparelho e entra no backup (Exportar tudo em JSON).
      </div>

      <div className="row" style={{ gap: 6 }}>
        <input
          className="input grow"
          style={{ minWidth: 160 }}
          placeholder="Buscar na crônica…"
          value={busca}
          onChange={(ev) => setBusca(ev.target.value)}
        />
        {(['Todas', ...CRONICA_TAGS] as const).map((t) => (
          <button
            key={t}
            className={`chip ${filtro === t ? 'active' : ''}`}
            style={{ padding: '5px 10px', fontSize: 13 }}
            onClick={() => setFiltro(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {form && (
        <div className="chron-form">
          <div className="tiny muted" style={{ marginBottom: 8 }}>
            {editId ? 'Editar entrada' : 'Nova entrada da crônica'}
          </div>
          <div className="grid g3" style={{ gap: 8 }}>
            <label className="field" style={{ marginBottom: 8 }}>
              <span>Sessão</span>
              <input
                className="input"
                type="number"
                min={0}
                max={9999}
                value={form.sessao}
                onChange={(ev) => setForm({ ...form, sessao: ev.target.value })}
              />
            </label>
            <label className="field" style={{ marginBottom: 8 }}>
              <span>Tipo</span>
              <select
                className="select"
                value={form.tag}
                onChange={(ev) => setForm({ ...form, tag: ev.target.value as CronicaTag })}
              >
                {CRONICA_TAGS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="field" style={{ marginBottom: 8 }}>
              <span>Título</span>
              <input
                className="input"
                value={form.titulo}
                placeholder="Ex.: O pacto com a guilda"
                onChange={(ev) => setForm({ ...form, titulo: ev.target.value })}
              />
            </label>
          </div>
          <label className="field" style={{ marginBottom: 8 }}>
            <span>O que aconteceu</span>
            <textarea
              className="textarea"
              rows={4}
              value={form.texto}
              placeholder="Fatos, decisões, NPCs, pistas, consequências…"
              onChange={(ev) => setForm({ ...form, texto: ev.target.value })}
            />
          </label>
          <div className="row between">
            <label className="row small" style={{ gap: 6 }}>
              <input
                type="checkbox"
                checked={form.publico}
                onChange={(ev) => setForm({ ...form, publico: ev.target.checked })}
              />
              Sem segredos: pode mostrar aos jogadores
            </label>
            <div className="row" style={{ gap: 6 }}>
              <button
                className="btn sm ghost"
                onClick={() => {
                  setForm(null);
                  setEditId(null);
                }}
              >
                Cancelar
              </button>
              <button className="btn sm primary" disabled={!form.titulo.trim()} onClick={salvar}>
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {lista.length === 0 ? (
        <div className="empty" style={{ marginTop: 12 }}>
          {entries.length === 0
            ? 'Nenhuma entrada ainda. Registre o que aconteceu em cada sessão: o que o grupo fez, quem apareceu e o que mudou no mundo.'
            : 'Nada encontrado com esse filtro.'}
        </div>
      ) : (
        <div className="chron-list">
          {lista.map((e) => (
            <div key={e.id} className="chron-entry">
              <div className="chron-head">
                <span className="badge-count">Sessão {e.sessao}</span>
                <span className="chip" style={{ padding: '3px 10px', fontSize: 12.5 }}>
                  {e.tag}
                </span>
                {!e.publico && <span className="tag">🔒 só narrador</span>}
                <span className="tiny muted" style={{ marginLeft: 'auto' }}>
                  {dataCurta(e.at)}
                </span>
              </div>
              <h4 style={{ margin: '8px 0 0', fontSize: 16 }}>{e.titulo}</h4>
              {e.texto && <p className="chron-text">{e.texto}</p>}
              <div className="row chron-actions" style={{ marginTop: 10, gap: 6 }}>
                <button className="btn sm" onClick={() => abrirEdicao(e)}>
                  ✏️ Editar
                </button>
                <button className="btn sm danger" onClick={() => remover(e)}>
                  Apagar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface FormLore {
  nome: string;
  tipo: LoreTipo;
  texto: string;
  tags: string;
  segredo: boolean;
}

function LorePanel({
  entries,
  setEntries,
}: {
  entries: LoreEntry[];
  setEntries: Dispatch<SetStateAction<LoreEntry[]>>;
}) {
  const [form, setForm] = useState<FormLore | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<'Todos' | LoreTipo>('Todos');

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return entries
      .filter((e) => filtro === 'Todos' || e.tipo === filtro)
      .filter((e) => !q || `${e.nome} ${e.texto} ${e.tipo} ${e.tags.join(' ')}`.toLowerCase().includes(q))
      .sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nome.localeCompare(b.nome));
  }, [entries, busca, filtro]);

  function abrirNova() {
    setEditId(null);
    setForm({ nome: '', tipo: 'Lugar', texto: '', tags: '', segredo: false });
  }

  function abrirEdicao(e: LoreEntry) {
    setEditId(e.id);
    setForm({ nome: e.nome, tipo: e.tipo, texto: e.texto, tags: e.tags.join(', '), segredo: e.segredo });
  }

  function salvar() {
    if (!form || !form.nome.trim()) return;
    const base = {
      nome: form.nome.trim(),
      tipo: form.tipo,
      texto: form.texto.trim(),
      tags: form.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      segredo: form.segredo,
    };
    if (editId) {
      setEntries((prev) => prev.map((e) => (e.id === editId ? { ...e, ...base } : e)));
    } else {
      setEntries((prev) => [{ id: uid('lore'), at: Date.now(), ...base }, ...prev]);
    }
    setForm(null);
    setEditId(null);
  }

  function remover(e: LoreEntry) {
    if (!confirm(`Apagar “${e.nome}” do lore do mundo?`)) return;
    setEntries((prev) => prev.filter((x) => x.id !== e.id));
  }

  return (
    <div className="panel">
      <div className="row between">
        <h3 style={{ marginBottom: 0 }}>Lore do mundo</h3>
        <div className="row" style={{ gap: 6 }}>
          <span className="tiny muted">{entries.length} entrada(s)</span>
          <button
            className="btn sm"
            disabled={!entries.length}
            onClick={() => baixarTexto(`pulso-d6-lore-${carimbo()}.md`, loreParaMd(entries))}
          >
            ⬇️ .md
          </button>
          <button className="btn sm primary" onClick={abrirNova}>
            ➕ Nova
          </button>
        </div>
      </div>
      <div className="tiny muted" style={{ margin: '6px 0 10px' }}>
        Lugares, facções, NPCs, criaturas e fatos do cenário. Use os tipos para achar rápido no meio da sessão.
      </div>

      <div className="row" style={{ gap: 6 }}>
        <input
          className="input grow"
          style={{ minWidth: 160 }}
          placeholder="Buscar no lore…"
          value={busca}
          onChange={(ev) => setBusca(ev.target.value)}
        />
        {(['Todos', ...LORE_TIPOS] as const).map((t) => (
          <button
            key={t}
            className={`chip ${filtro === t ? 'active' : ''}`}
            style={{ padding: '5px 10px', fontSize: 13 }}
            onClick={() => setFiltro(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {form && (
        <div className="chron-form">
          <div className="tiny muted" style={{ marginBottom: 8 }}>
            {editId ? 'Editar entrada do lore' : 'Nova entrada do lore'}
          </div>
          <div className="grid g3" style={{ gap: 8 }}>
            <label className="field" style={{ marginBottom: 8 }}>
              <span>Nome</span>
              <input
                className="input"
                value={form.nome}
                placeholder="Ex.: Porto Cinza"
                onChange={(ev) => setForm({ ...form, nome: ev.target.value })}
              />
            </label>
            <label className="field" style={{ marginBottom: 8 }}>
              <span>Tipo</span>
              <select
                className="select"
                value={form.tipo}
                onChange={(ev) => setForm({ ...form, tipo: ev.target.value as LoreTipo })}
              >
                {LORE_TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="field" style={{ marginBottom: 8 }}>
              <span>Tags (vírgula)</span>
              <input
                className="input"
                value={form.tags}
                placeholder="Ex.: guilda, comércio"
                onChange={(ev) => setForm({ ...form, tags: ev.target.value })}
              />
            </label>
          </div>
          <label className="field" style={{ marginBottom: 8 }}>
            <span>Descrição</span>
            <textarea
              className="textarea"
              rows={4}
              value={form.texto}
              placeholder="O que os jogadores sabem, quem manda, o que está escondido…"
              onChange={(ev) => setForm({ ...form, texto: ev.target.value })}
            />
          </label>
          <div className="row between">
            <label className="row small" style={{ gap: 6 }}>
              <input
                type="checkbox"
                checked={form.segredo}
                onChange={(ev) => setForm({ ...form, segredo: ev.target.checked })}
              />
              🔒 Segredo do narrador
            </label>
            <div className="row" style={{ gap: 6 }}>
              <button
                className="btn sm ghost"
                onClick={() => {
                  setForm(null);
                  setEditId(null);
                }}
              >
                Cancelar
              </button>
              <button className="btn sm primary" disabled={!form.nome.trim()} onClick={salvar}>
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {lista.length === 0 ? (
        <div className="empty" style={{ marginTop: 12 }}>
          {entries.length === 0
            ? 'Nenhuma entrada ainda. Anote os lugares, facções e NPCs da campanha para consultar na mesa.'
            : 'Nada encontrado com esse filtro.'}
        </div>
      ) : (
        <div className="chron-list">
          {lista.map((e) => (
            <div key={e.id} className="chron-entry">
              <div className="chron-head">
                <span className="badge-count">{e.tipo}</span>
                {e.segredo && <span className="tag">🔒 segredo do narrador</span>}
                <span className="tiny muted" style={{ marginLeft: 'auto' }}>
                  {dataCurta(e.at)}
                </span>
              </div>
              <h4 style={{ margin: '8px 0 0', fontSize: 16 }}>{e.nome}</h4>
              {e.texto && <p className="chron-text">{e.texto}</p>}
              {e.tags.length > 0 && (
                <div className="row" style={{ marginTop: 8, gap: 6 }}>
                  {e.tags.map((t) => (
                    <span key={t} className="chip" style={{ padding: '3px 10px', fontSize: 12.5 }}>
                      {t}
                    </span>
                  ))}
                </div>
              )}
              <div className="row chron-actions" style={{ marginTop: 10, gap: 6 }}>
                <button className="btn sm" onClick={() => abrirEdicao(e)}>
                  ✏️ Editar
                </button>
                <button className="btn sm danger" onClick={() => remover(e)}>
                  Apagar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface ChronicleProps {
  cronica: CronicaEntry[];
  setCronica: Dispatch<SetStateAction<CronicaEntry[]>>;
  lore: LoreEntry[];
  setLore: Dispatch<SetStateAction<LoreEntry[]>>;
  nextSessao: number;
}

export default function Chronicle({ cronica, setCronica, lore, setLore, nextSessao }: ChronicleProps) {
  return (
    <>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <CronicaPanel entries={cronica} setEntries={setCronica} nextSessao={nextSessao} />
        <LorePanel entries={lore} setEntries={setLore} />
      </div>
      <div className="panel guia-narrador" style={{ marginTop: 16 }}>
        <details>
          <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>Guia rápido do narrador</summary>
          <ul className="chron-guide" style={{ marginTop: 10 }}>
            <li>
              Teste: monte a pilha (atributo + perícia + modificadores). Cada dado 4–6 vale 1 sucesso. Compare os sucessos
              com a Dificuldade: 1 Rotina, 2 Média, 3 Difícil, 4 Muito Difícil, 5+ Heroico.
            </li>
            <li>Pilha 1 ou menos (Regra do Mínimo): role 1 dado e só o 6 conta.</li>
            <li>Falha crítica: zero sucessos nos dados e dois ou mais 1s. O teste falha e algo piora.</li>
            <li>Acima de 12 dados: role 12 e cada 2 dados extras viram 1 sucesso automático.</li>
            <li>
              Relógios (0–6): marque 1 a cada ação dos jogadores ou a cada Período em viagem; na falha crítica marque 2. No 6,
              o evento acontece.
            </li>
            <li>
              Fim de sessão: marque os gatilhos (até 3 XP) e use “Fim de sessão”. A crônica ganha uma entrada automática da
              sessão.
            </li>
            <li>
              Antes de fechar a mesa: “Exportar tudo em JSON” guarda fichas, estado da mesa, crônica e lore neste arquivo.
            </li>
          </ul>
        </details>
      </div>
    </>
  );
}
