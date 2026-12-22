import { useRef, useState } from 'react';
import type { Character, PartyState } from '../types';
import { usePersistentState } from '../lib/store';
import { useTheme, THEMES } from '../lib/theme';
import { clamp, uid } from '../lib/dice';
import { MODULES, isModuleOn, type ModuleDef, type ModuleKey } from '../data/modules';
import type { CustomModule } from '../types';
import { moduleBadge, useCustomModules } from '../lib/customModules';
import { applyDamage, descanso, vitMax } from '../lib/rules';
import { CLOCK_DEFAULT } from '../lib/paineis';
import Chronicle, { migrateCronica, migrateLore, type CronicaEntry, type LoreEntry } from '../components/Chronicle';
import { MARKET, TESOURO_FONTES, acessoTexto, rollLoot } from '../data/market';
import type { LootResultado, TesouroFonte } from '../data/market';

interface Props {
  chars: Character[];
  setChars: React.Dispatch<React.SetStateAction<Character[]>>;
  party: PartyState;
  setParty: React.Dispatch<React.SetStateAction<PartyState>>;
}

const EXPORT_VERSION = 2;

function modosDaMesa(): (ModuleDef | CustomModule)[] {
  const [custom] = useCustomModules();
  return [...MODULES, ...custom];
}

function diasDesde(ts: number | null): string {
  if (!ts) return 'nunca';
  const dias = Math.floor((Date.now() - ts) / 86400000);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'há 1 dia';
  return `há ${dias} dias`;
}

function carimbo(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function baixar(nome: string, corpo: string) {
  const url = URL.createObjectURL(new Blob([corpo], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

function coletarTudo(): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith('pulso.') || key.endsWith('.corrompido')) continue;
    try {
      data[key] = JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
      /* chave estranha: ignora */
    }
  }
  return data;
}

/** Valida um backup antes de tocar em qualquer coisa (#142/#149). */
function validarBackup(parsed: unknown): { data: Record<string, unknown>; resumo: string } {
  if (!parsed || typeof parsed !== 'object') throw new Error('arquivo não é um objeto JSON');
  const p = parsed as { app?: unknown; version?: unknown; data?: unknown; exportadoEm?: unknown };
  if (p.app !== 'Pulso d6') throw new Error('não é um backup do Pulso d6');
  const version = typeof p.version === 'number' ? p.version : 1;
  if (version > EXPORT_VERSION)
    throw new Error(`backup da versão ${version}, mais nova que a do app (${EXPORT_VERSION}); atualize o app antes`);
  if (!p.data || typeof p.data !== 'object' || Array.isArray(p.data)) throw new Error('backup sem bloco de dados');
  const data = p.data as Record<string, unknown>;
  const chaves = Object.keys(data).filter((k) => k.startsWith('pulso.'));
  if (!chaves.length) throw new Error('backup sem nenhuma chave pulso.*');
  const fichas = data['pulso.characters.v1'];
  if (fichas !== undefined) {
    if (!Array.isArray(fichas)) throw new Error('lista de fichas inválida');
    for (const f of fichas as Record<string, unknown>[]) {
      if (!f || typeof f !== 'object' || typeof f.id !== 'string' || typeof f.name !== 'string' || !f.attrs)
        throw new Error('ficha inválida dentro do backup');
    }
  }
  const party = data['pulso.party.v1'];
  if (party !== undefined && (typeof party !== 'object' || party === null || Array.isArray(party)))
    throw new Error('estado da mesa inválido');
  const resumo =
    `versão ${version}` +
    (typeof p.exportadoEm === 'string' ? `, exportado em ${new Date(p.exportadoEm).toLocaleString('pt-BR')}` : '') +
    ` · ${chaves.length} bloco(s)` +
    (Array.isArray(fichas) ? ` · ${(fichas as unknown[]).length} ficha(s): ${(fichas as { name: string }[]).map((f) => f.name).join(', ')}` : '');
  return { data, resumo };
}

export default function Mesa({ chars, setChars, party, setParty }: Props) {
  const [theme, setTheme] = useTheme();
  const [lastBackup, setLastBackup] = usePersistentState<number | null>('pulso.lastBackup', null);
  const [ultimaSessao] = useState<number | null>(() => {
    const raw = localStorage.getItem('pulso.lastSeen');
    return raw ? Number(raw) : null;
  });
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [aviso, setAviso] = useState('');
  const [riqueza, setRiqueza] = useState(2);
  const [loot, setLoot] = useState<LootResultado | null>(null);
  const [fonteTesouro, setFonteTesouro] = useState<TesouroFonte>('bandidos');
  const [fichaExport, setFichaExport] = useState('');
  const [gatilhos, setGatilhos] = useState([false, false, false]);
  const [cronica, setCronica] = usePersistentState<CronicaEntry[]>('pulso.cronica.v1', [], migrateCronica);
  const [lore, setLore] = usePersistentState<LoreEntry[]>('pulso.lore.v1', [], migrateLore);

  const grupo = chars.filter((c) => c.inParty && !c.npc);
  const backupVelho = !lastBackup || Date.now() - lastBackup > 7 * 86400000;
  const sobrevivenciaMesa = party.modules?.sobrevivencia === true;
  const culinariaMesa = party.modules?.culinaria === true || grupo.some((c) => isModuleOn(c, 'culinaria'));

  function exportAll() {
    const corpo = JSON.stringify(
      { app: 'Pulso d6', version: EXPORT_VERSION, exportadoEm: new Date().toISOString(), data: coletarTudo() },
      null,
      2
    );
    baixar(`pulso-d6-backup-${carimbo()}.json`, corpo);
    setLastBackup(Date.now());
    setAviso('Backup baixado. Guarde o arquivo fora do navegador.');
  }

  function exportOne() {
    const c = chars.find((x) => x.id === (fichaExport || chars[0]?.id));
    if (!c) return;
    const corpo = JSON.stringify(
      { app: 'Pulso d6', version: EXPORT_VERSION, tipo: 'ficha', exportadoEm: new Date().toISOString(), ficha: c },
      null,
      2
    );
    baixar(`pulso-d6-ficha-${c.name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}-${carimbo()}.json`, corpo);
    setAviso(`Ficha de ${c.name} exportada.`);
  }

  async function importAll(file: File) {
    try {
      const parsed = JSON.parse(await file.text()) as { tipo?: unknown; ficha?: unknown };
      // Ficha única: entra ao lado das atuais, sem apagar nada.
      if (parsed.tipo === 'ficha') {
        const f = parsed.ficha as Character | undefined;
        if (!f || typeof f.id !== 'string' || typeof f.name !== 'string' || !f.attrs)
          throw new Error('ficha inválida');
        const existe = chars.some((c) => c.id === f.id);
        if (!confirm(`Importar a ficha “${f.name}”? ${existe ? 'Já existe uma ficha com esse id: ela será substituída.' : 'Ela entra ao lado das fichas atuais.'}`))
          return;
        setChars((prev) => (existe ? prev.map((c) => (c.id === f.id ? f : c)) : [...prev, f]));
        setAviso(`Ficha “${f.name}” importada.`);
        return;
      }
      const { data, resumo } = validarBackup(parsed);
      const chaves = Object.keys(data).filter((k) => k.startsWith('pulso.'));
      if (
        !confirm(
          `Importar este backup e SUBSTITUIR os dados atuais?\n\n${resumo}\n\nUm backup do estado atual será baixado antes, por segurança.`
        )
      )
        return;
      // Backup prévio automático do estado atual (#141–145).
      baixar(
        `pulso-d6-antes-do-import-${carimbo()}.json`,
        JSON.stringify({ app: 'Pulso d6', version: EXPORT_VERSION, exportadoEm: new Date().toISOString(), data: coletarTudo() }, null, 2)
      );
      for (const k of chaves) localStorage.setItem(k, JSON.stringify(data[k]));
      location.reload();
    } catch (err) {
      setAviso(`Import recusado: ${err instanceof Error ? err.message : 'arquivo inválido'}. Nada foi alterado.`);
    }
  }

  const noGrupo = (c: Character) => c.inParty && !c.npc;

  function descansar(tipo: 'curto' | 'longo' | 'total') {
    const notas: string[] = [];
    setChars((prev) =>
      prev.map((c) => {
        if (!noGrupo(c) || c.morto) return c;
        let atual = c;
        // Doente perde 1d3 Vit no descanso longo (#111).
        if (tipo === 'longo' && c.doente) {
          const dano = 1 + Math.floor(Math.random() * 3);
          const d = applyDamage(c.vit, vitMax(c), dano, 0, c.morrendo);
          atual = { ...c, vit: d.vit, morrendo: d.morrendo, morto: d.morto };
          notas.push(`${c.name} doente: −${dano} Vit`);
        }
        const r = descanso(atual, tipo);
        // Na escassez, Fadiga só sai com Descanso Seguro (gasta Estoque) (#60).
        const fadiga = sobrevivenciaMesa && tipo !== 'curto' ? atual.fadiga : r.fadiga;
        return {
          ...atual,
          vit: r.vit,
          fadiga,
          morrendo: r.vit > 0 ? false : atual.morrendo,
          // Descanso longo com os aliados recupera 1 ponto de cada Laço (#51).
          lacos:
            tipo === 'longo'
              ? atual.lacos.map((l) => ({ ...l, points: clamp((l.points ?? l.value) + 1, 0, l.value) }))
              : atual.lacos,
        };
      })
    );
    const nomes = { curto: 'Descanso curto (+1 Vit)', longo: 'Descanso longo (+Corpo Vit, −1 Fadiga, +1 ponto por Laço)', total: 'Descanso total (metade da Vit máxima, Fadiga 0)' };
    setAviso(
      `${nomes[tipo]} aplicado em ${grupo.length} personagem(ns) do grupo (NPCs e quem está fora da sessão não descansam).` +
        (sobrevivenciaMesa && tipo !== 'curto' ? ' Sobrevivência ligada: a Fadiga NÃO saiu — use Descanso Seguro.' : '') +
        (notas.length ? ` ${notas.join(' · ')}` : '')
    );
  }

  function descansoSeguro() {
    if (party.estoque <= 0) {
      setAviso('Sem Estoque: descanso não remove Fadiga na escassez.');
      return;
    }
    setParty((p) => ({ ...p, estoque: clamp(p.estoque - 1, 0, 4) }));
    setChars((prev) => prev.map((c) => (noGrupo(c) && !c.morto ? { ...c, fadiga: clamp(c.fadiga - 1, 0, 3) } : c)));
    setAviso(`Descanso Seguro: −1 Estoque do grupo, −1 Fadiga em ${grupo.length} personagem(ns) (local protegido).`);
  }

  function novoDia() {
    if (sobrevivenciaMesa) {
      if (party.estoque > 0) {
        setParty((p) => ({ ...p, estoque: clamp(p.estoque - 1, 0, 4) }));
        setAviso(`Novo dia: o grupo consumiu 1 de Estoque (restam ${party.estoque - 1}).`);
      } else {
        setChars((prev) => prev.map((c) => (noGrupo(c) && !c.morto ? { ...c, fadiga: clamp(c.fadiga + 1, 0, 3) } : c)));
        setAviso('Novo dia sem Estoque: +1 Fadiga para todo o grupo.');
      }
      return;
    }
    if (culinariaMesa) {
      if (party.comida > 0) {
        setParty((p) => ({ ...p, comida: clamp(p.comida - 1, 0, 4) }));
        setAviso(`Novo dia: o grupo consumiu 1 da Reserva de comida (restam ${party.comida - 1}).`);
      } else {
        setChars((prev) => prev.map((c) => (noGrupo(c) && !c.morto ? { ...c, fadiga: clamp(c.fadiga + 1, 0, 3) } : c)));
        setAviso('Novo dia sem Reserva: fome, +1 Fadiga para todo o grupo.');
      }
      return;
    }
    setAviso('Novo dia: nem Sobrevivência nem Culinária ligados na mesa — nada a consumir.');
  }

  function fimDeSessao() {
    const xp = gatilhos.filter(Boolean).length;
    const numero = Math.max(0, ...grupo.map((c) => c.sessions), ...cronica.map((e) => e.sessao)) + 1;
    const marcados = [
      'compareceu à sessão inteira',
      'avançou o objetivo/trama',
      'boa interpretação ou usou uma Desvantagem',
    ].filter((_, i) => gatilhos[i]);
    const entrada: CronicaEntry = {
      id: uid('cro'),
      sessao: numero,
      titulo: `Sessão ${numero} concluída`,
      texto: [
        `Sessão encerrada com ${grupo.length} personagem(ns) no grupo.`,
        `Gatilhos: ${marcados.length ? marcados.join('; ') : 'nenhum'}.`,
        `XP: +${xp} por personagem.`,
        'Laços: 1 ponto recuperado por Laço.',
        `Mesa: comida ${party.comida}/4 · Estoque ${party.estoque}/4 · Base nível ${party.base.nivel} · Domínio Poder ${party.dominio.poder}.`,
        'Acrescente aqui os fatos, NPCs e pistas que apareceram na mesa.',
      ].join('\n'),
      tag: 'Sessão',
      publico: true,
      at: Date.now(),
    };
    setChars((prev) =>
      prev.map((c) =>
        noGrupo(c)
          ? {
              ...c,
              sessions: c.sessions + 1,
              xp: c.xp + xp,
              // Nível de Laço NÃO sobe por sessão: volta 1 ponto gasto de cada Laço (#50).
              lacos: c.lacos.map((l) => ({ ...l, points: clamp((l.points ?? l.value) + 1, 0, l.value) })),
            }
          : c
      )
    );
    setCronica((prev) => [entrada, ...prev]);
    setGatilhos([false, false, false]);
    setAviso(
      `Fim de sessão: +1 sessão e 1 ponto recuperado por Laço em ${grupo.length} personagem(ns)` +
        (xp ? `, +${xp} XP pelos gatilhos marcados` : '') +
        `. Nível de Laço só sobe por eventos na ficção. Crônica: entrada da Sessão ${numero} criada.`
    );
  }

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Mesa: dados e ajustes</h2>
          <p>
            Backup de tudo, módulos da mesa, crônica e lore do narrador, o relógio de Períodos e o tema do cenário.
            Nada sai deste aparelho sem você mandar.
          </p>
        </div>
      </div>

      {aviso && (
        <div className="hint-box" style={{ marginBottom: 14 }}>
          {aviso}
        </div>
      )}

      <div className="grid g2">
        <div className="panel">
          <div className="row between">
            <h3 style={{ marginBottom: 0 }}>Backup</h3>
            <span className={`badge-count ${backupVelho ? 'over' : ''}`}>último backup {diasDesde(lastBackup)}</span>
          </div>
          <div className="tiny muted" style={{ margin: '6px 0 12px' }}>
            Tudo vive no localStorage deste navegador. Limpar os dados do site apaga a campanha.
            {backupVelho && ' Baixe um backup: faz mais de uma semana.'}
          </div>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="btn primary" onClick={exportAll}>
              ⬇️ Exportar tudo em JSON
            </button>
            <button className="btn" onClick={() => fileRef.current?.click()}>
              ⬆️ Importar
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                if (f) void importAll(f);
                ev.target.value = '';
              }}
            />
          </div>
          <div className="row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
            <select className="select" style={{ width: 170 }} value={fichaExport || chars[0]?.id || ''} onChange={(ev) => setFichaExport(ev.target.value)}>
              {chars.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <button className="btn sm" disabled={!chars.length} onClick={exportOne}>
              ⬇️ Exportar uma ficha
            </button>
          </div>
          <div className="tiny muted" style={{ marginTop: 10 }}>
            Importar valida versão e formato, mostra o resumo do que muda e baixa um backup do estado atual antes de substituir.
            Última sessão aberta {diasDesde(ultimaSessao)}. Ficha em PDF: abra a ficha e use “🖨️ PDF”.
          </div>
        </div>

        <div className="panel">
          <h3>Tema do cenário</h3>
          <div className="row" style={{ gap: 8 }}>
            {THEMES.map((t) => (
              <button key={t.key} className={`chip ${theme === t.key ? 'active' : ''}`} onClick={() => setTheme(t.key)}>
                {t.name}
              </button>
            ))}
          </div>
          <div className="tiny muted" style={{ marginTop: 10 }}>
            {THEMES.find((t) => t.key === theme)?.hint}. O tema muda a paleta do app, não as regras — quem liga regra é o pacote de módulos abaixo e na ficha.
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="row between">
          <h3 style={{ marginBottom: 0 }}>Módulos da mesa</h3>
          <span className="tiny muted">escolha de cenário: vale para todos (a ficha pode ligar os dela também)</span>
        </div>
        <div className="row" style={{ gap: 5, marginTop: 10, flexWrap: 'wrap' }}>
          {modosDaMesa().map((m) => {
            const km = m.key as ModuleKey;
            const on = party.modules?.[km] === true;
            return (
              <button
                key={m.key}
                className={`chip ${on ? 'active' : ''}`}
                onClick={() =>
                  setParty((p) => {
                    const next = !on;
                    const nomeRelogio = CLOCK_DEFAULT[km];
                    const relogios =
                      next && nomeRelogio && !p.relogios.some((r) => r.module === m.key)
                        ? [...p.relogios, { id: uid('clk'), module: km, name: nomeRelogio, value: 0 }]
                        : p.relogios;
                    return { ...p, relogios, modules: { ...p.modules, [km]: next } };
                  })
                }
              >
                {m.icon} {moduleBadge(m)}. {m.name}
              </button>
            );
          })}
        </div>
        <div className="row" style={{ gap: 16, marginTop: 12, flexWrap: 'wrap' }}>
          <label className="row small" style={{ gap: 5 }}>
            <input
              type="checkbox"
              checked={party.sucessoParcial}
              onChange={(ev) => setParty((p) => ({ ...p, sucessoParcial: ev.target.checked }))}
            />
            Sucesso parcial (regra opcional)
          </label>
          <label className="row small" style={{ gap: 5 }}>
            <input
              type="checkbox"
              checked={party.criticoSeis}
              onChange={(ev) => setParty((p) => ({ ...p, criticoSeis: ev.target.checked }))}
            />
            Crítico no 6 (6 = 2 sucessos)
          </label>
        </div>
        <div className="tiny muted" style={{ marginTop: 8 }}>
          Estado do grupo: Reserva de comida {party.comida}/4 · Estoque {party.estoque}/4 ·{' '}
          {party.relogios.length} relógio(s) · Base nível {party.base.nivel} · Domínio Poder {party.dominio.poder} ·{' '}
          Veículo {party.veiculo.nome || 'sem nome'} (Int {party.veiculo.integridade}/{party.veiculo.integridadeMax ?? 5})
        </div>
      </div>

      <Chronicle
        cronica={cronica}
        setCronica={setCronica}
        lore={lore}
        setLore={setLore}
        nextSessao={Math.max(0, ...grupo.map((c) => c.sessions), ...cronica.map((e) => e.sessao)) + 1}
      />

      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="panel">
          <div className="row between">
            <h3 style={{ marginBottom: 0 }}>Períodos e descanso</h3>
            <span className="tiny muted">{grupo.length} no grupo</span>
          </div>
          <div className="tiny muted" style={{ margin: '6px 0 12px' }}>
            Aplica só em quem está no grupo (não NPC). Reserva/Estoque são do grupo: consomem 1×, não 1× por ficha.
          </div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button className="btn sm" onClick={novoDia}>
              ☀️ Novo dia
            </button>
            <button className="btn sm" onClick={() => descansar('curto')}>
              ⏸️ Descanso curto
            </button>
            <button className="btn sm" onClick={() => descansar('longo')}>
              🌙 Descanso longo
            </button>
            <button className="btn sm" onClick={() => descansar('total')}>
              💤 Descanso total
            </button>
            {sobrevivenciaMesa && (
              <button className="btn sm" onClick={descansoSeguro}>
                🏕️ Descanso Seguro (−1 Estoque)
              </button>
            )}
          </div>
          <ul className="small muted" style={{ margin: '12px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
            <li>Novo dia: consome 1 de Estoque (Sobrevivência) ou 1 da Reserva (Culinária) do grupo. Zerado: +1 Fadiga em todos.</li>
            <li>Descanso curto (1 cena): +1 Vitalidade.</li>
            <li>Descanso longo: +Corpo de Vitalidade, −1 Fadiga, +1 ponto por Laço. Doente perde 1d3 Vit.</li>
            <li>Descanso total (1 dia): metade da Vitalidade máxima, Fadiga 0.</li>
            {sobrevivenciaMesa && <li>Na escassez, Fadiga só sai no Descanso Seguro (−1 Estoque + local protegido).</li>}
          </ul>

          <div className="tiny muted" style={{ margin: '14px 0 6px' }}>
            Fim de sessão · XP por gatilhos (máx. 3/sessão, vale para o grupo)
          </div>
          <div className="check-list">
            {['Compareceu a sessão inteira', 'Avançou o objetivo/trama', 'Boa interpretação ou usou uma Desvantagem'].map((label, i) => (
              <label key={label} className="row small" style={{ gap: 5 }}>
                <input
                  type="checkbox"
                  checked={gatilhos[i]}
                  onChange={(ev) => setGatilhos(gatilhos.map((g, idx) => (idx === i ? ev.target.checked : g)))}
                />
                {label} (+1 XP)
              </label>
            ))}
          </div>
          <button className="btn sm" style={{ marginTop: 8 }} onClick={fimDeSessao}>
            🤝 Fim de sessão
          </button>
          <div className="tiny muted" style={{ marginTop: 6 }}>
            Recupera 1 ponto gasto de cada Laço e conta a sessão. O nível do Laço não sobe sozinho.
          </div>
        </div>

        <div className="panel">
          <div className="row between">
            <h3 style={{ marginBottom: 0 }}>Mercado e tesouro</h3>
            <div className="row" style={{ gap: 4 }}>
              <span className="tiny muted">Riqueza</span>
              <select className="select" style={{ width: 70 }} value={riqueza} onChange={(ev) => setRiqueza(Number(ev.target.value))}>
                {[0, 1, 2, 3, 4].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="tiny muted" style={{ margin: '6px 0 10px' }}>
            Acesso ≤ Riqueza − 2: automático · Riqueza − 1 ou Riqueza: automático 1× por Período ·
            Riqueza + 1: teste Presença + Saber (Dif 2). Comprar de verdade é na ficha (mercado do personagem).
          </div>
          <div className="market">
            {MARKET.map((m) => (
              <div key={m.name} className="market-row">
                <div className="grow">
                  <div className="small">{m.name}</div>
                  <div className="tiny muted">
                    {m.note} · {m.spaces} espaço(s)
                  </div>
                </div>
                <span className={`chip ${m.acesso !== null && m.acesso <= riqueza ? 'active' : ''}`}>{m.acesso !== null ? `Acesso ${m.acesso}` : 'sem Acesso'}</span>
                <span className="tiny muted">{acessoTexto(riqueza, m)}</span>
              </div>
            ))}
          </div>
          <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <select className="select" style={{ width: 190 }} value={fonteTesouro} onChange={(ev) => setFonteTesouro(ev.target.value as TesouroFonte)}>
              {TESOURO_FONTES.map((f) => (
                <option key={f.fonte} value={f.fonte}>{f.rotulo} (temp. {f.riquezaTemp})</option>
              ))}
            </select>
            <button className="btn sm primary" onClick={() => setLoot(rollLoot(fonteTesouro))}>
              🎲 Tesouro da fonte
            </button>
          </div>
          {loot && (
            <div className="hint-box" style={{ marginTop: 10 }}>
              <strong>{loot.titulo}</strong>
              <div className="tiny muted" style={{ marginTop: 4 }}>
                {loot.detalhe}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
