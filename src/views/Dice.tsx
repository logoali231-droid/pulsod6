import { useState } from 'react';
import type { Character, PartyState } from '../types';
import { SKILLS, ATTRS, ATTR_NAMES } from '../data/rules';
import { DIFICULDADES, poolBreakdown, rollFormula, rollPool, clamp, uid } from '../lib/dice';
import type { PoolResult } from '../lib/dice';
import { empilhar, penalidades, skillPoolWith, specializationsFor, vontade } from '../lib/rules';
import { mesh } from '../lib/lan';

/**
 * Rolador fiel aos livros (auditoria #31–35, #75–79, #83, #94, #112,
 * #147–148). Penalidades da ficha e modificadores situacionais entram na
 * pilha de forma visível; regras opcionais (sucesso parcial, 6 crítico) vêm
 * do estado da mesa (`party`) — o toggle local é só reserva enquanto o App
 * ainda não passa `party`.
 */

type Mode = 'skill' | 'attr' | 'vontade' | 'magia' | 'poder';
const MOD_TIPOS = ['Dados', 'Dificuldade', 'Defesa', 'Sucessos automáticos', 'Vontade', 'Iniciativa', 'Vitalidade'];

interface Modificador { id: string; nome: string; valor: number; tipo: string }
interface Ajudante { id: string; nome: string; atributo: number }
interface HelperRoll { nome: string; faces: number[]; successes: number; ok: boolean; critFail: boolean; minimo: boolean }
interface TeamResult { helpers: HelperRoll[]; bonus: number; leader: PoolResult; leaderPoolFinal: number }
interface OpposedResult { mine: PoolResult; theirs: PoolResult; defensor: 'eu' | 'npc' }
interface HistoryItem { id: string; label: string; detail: string; ok?: boolean }

interface Props {
  chars: Character[];
  /** Regras opcionais da mesa (lote E passa). Sem ele, reserva local. */
  party?: PartyState;
}

export default function Dice({ chars, party }: Props) {
  const [charId, setCharId] = useState('');
  const [mode, setMode] = useState<Mode>('skill');
  const [attrKey, setAttrKey] = useState('corpo');
  const [skillKey, setSkillKey] = useState('luta');
  const [pool, setPool] = useState(4);
  const [difficulty, setDifficulty] = useState(2);
  const [critSixLocal, setCritSixLocal] = useState(false);
  const [parcialLocal, setParcialLocal] = useState(false);
  const [autoSuccesses, setAutoSuccesses] = useState(0);
  const [result, setResult] = useState<PoolResult | null>(null);
  const [resultMeta, setResultMeta] = useState<{ dificuldade: number; conjuracao: boolean; distancia: boolean; improvisada: boolean } | null>(null);
  const [formula, setFormula] = useState('2d6+3');
  const [formulaResult, setFormulaResult] = useState<string | null>(null);
  const [formulaAvisos, setFormulaAvisos] = useState<string[]>([]);
  const [formulaError, setFormulaError] = useState('');
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [specOn, setSpecOn] = useState(false);
  const [versusMode, setVersusMode] = useState<'oposto' | 'equipe' | 'prolongado'>('oposto');
  const [oppMine, setOppMine] = useState(5);
  const [oppTheirs, setOppTheirs] = useState(4);
  const [defensor, setDefensor] = useState<'eu' | 'npc'>('npc');
  const [opposed, setOpposed] = useState<OpposedResult | null>(null);
  const [leaderPool, setLeaderPool] = useState(5);
  const [ajudantes, setAjudantes] = useState<Ajudante[]>([{ id: uid('aj'), nome: 'Ajudante 1', atributo: 3 }]);
  const [team, setTeam] = useState<TeamResult | null>(null);
  const [modificadores, setModificadores] = useState<Modificador[]>([]);
  const [armaDistancia, setArmaDistancia] = useState(false);
  const [armaImprovisada, setArmaImprovisada] = useState(false);
  const [prolTotal, setProlTotal] = useState(6);
  const [prolLimite, setProlLimite] = useState(3);
  const [prolAcumulado, setProlAcumulado] = useState(0);
  const [prolTentativas, setProlTentativas] = useState(0);
  const [prolModo, setProlModo] = useState<'solo' | 'mutiraoA' | 'mutiraoB'>('solo');
  const [prolLog, setProlLog] = useState<string[]>([]);

  const critSix = party ? !!party.criticoSeis : critSixLocal;
  const sucessoParcial = party ? !!party.sucessoParcial : parcialLocal;
  const char = chars.find((c) => c.id === charId) ?? null;
  const specs = char ? specializationsFor(char, skillKey) : [];
  const skill = SKILLS.find((s) => s.key === skillKey);

  function governingAttr(): string | undefined {
    if (!char) return undefined;
    if (mode === 'attr') return attrKey;
    if (mode === 'skill') return skill?.attr;
    if (mode === 'magia') return 'mente';
    if (mode === 'poder') return char.poderAttr ?? 'mente';
    return undefined;
  }
  function isSocial(): boolean {
    if (!char) return false;
    if (mode === 'attr') return attrKey === 'presenca';
    if (mode === 'skill') return skill?.attr === 'presenca';
    return false;
  }
  function basePool(): number {
    if (!char) return pool;
    if (mode === 'attr') return char.attrs[attrKey as keyof Character['attrs']] ?? 1;
    if (mode === 'vontade') return vontade(char);
    if (mode === 'magia') return (char.attrs.mente ?? 1) + (char.moduleValues?.magia ?? 0);
    if (mode === 'poder') return (char.attrs[char.poderAttr ?? 'mente'] ?? 1) + (char.moduleValues?.poderes ?? 0);
    return skillPoolWith(char, skillKey, specOn && specs.some((s) => s.name.trim().length > 0));
  }
  function modeLabel(): string {
    if (!char) return `Pilha manual ${pool}`;
    if (mode === 'attr') return `${char.name} · ${ATTR_NAMES[attrKey]}`;
    if (mode === 'vontade') return `${char.name} · Vontade (Pre+Men)`;
    if (mode === 'magia') return `${char.name} · Conjuração (Mente+Mística)`;
    if (mode === 'poder') return `${char.name} · Poder (${ATTR_NAMES[char.poderAttr ?? 'mente']}+Foco)`;
    return `${char.name} · ${skill?.name ?? skillKey}`;
  }

  const pens = char ? penalidades(char, { attr: governingAttr(), social: isSocial() }) : [];
  const penSum = pens.reduce((a, p) => a + p.valor, 0);
  const modDadosTotal = empilhar(modificadores.filter((m) => m.tipo === 'Dados').map((m) => m.valor));
  const dificuldadeFinal = Math.max(1, difficulty + empilhar(modificadores.filter((m) => m.tipo === 'Dificuldade').map((m) => m.valor)));
  const finalPool = basePool() + penSum + modDadosTotal;
  const breakdown = poolBreakdown(finalPool);

  function push(label: string, detail: string, ok?: boolean) {
    const id = `${Date.now()}_${Math.random()}`;
    setHistory((h) => [{ id, label, detail, ok }, ...h].slice(0, 25));
    mesh.send({ type: 'roll', id, author: char?.name ?? 'A mesa', label, detail, ok: ok ?? true, at: Date.now() });
  }
  function verdictText(res: PoolResult, dif: number): string {
    if (res.critFail) return 'Falha crítica (zero sucessos nos dados + dois 1s)';
    if (res.successes >= dif) return `Sucesso — ${res.successes - dif} excedente(s)`;
    if (sucessoParcial && res.successes === dif - 1)
      return 'Sucesso parcial: falha por 1 = sucesso com complicação (não vale em combate direto nem resistências)';
    return 'Falha';
  }
  function roll() {
    const res = rollPool(finalPool, { critSix, autoSuccesses: clamp(autoSuccesses, 0, 10) });
    setResult(res);
    setResultMeta({
      dificuldade: dificuldadeFinal,
      conjuracao: !!char && mode === 'magia',
      distancia: armaDistancia || (!!char && mode === 'skill' && skillKey === 'atirar'),
      improvisada: armaImprovisada,
    });
    const extras: string[] = [];
    if (res.minimo) extras.push('Regra do Mínimo: 1 dado, só o 6 conta');
    if (res.autoSuccesses > 0) extras.push(`${res.autoSuccesses} automático(s)`);
    if (res.critFail && res.autoSuccesses > 0) extras.push('automáticos não apagam a crítica');
    push(modeLabel(), `${res.faces.join(' ')} → ${res.successes} sucesso(s) contra ${dificuldadeFinal}. ${verdictText(res, dificuldadeFinal)}${extras.length ? ` (${extras.join('; ')})` : ''}`, res.successes >= dificuldadeFinal);
  }
  function rollOpposed() {
    const mine = rollPool(oppMine, { critSix });
    const theirs = rollPool(oppTheirs, { critSix });
    setOpposed({ mine, theirs, defensor });
    const empate = mine.successes === theirs.successes;
    const euVenco = mine.successes > theirs.successes || (empate && defensor === 'eu');
    push('Teste oposto', `${mine.successes} × ${theirs.successes}. ${empate ? `Empate: defensor (${defensor === 'eu' ? 'você' : 'NPC'}) vence.` : euVenco ? 'Você vence.' : 'O NPC vence.'}`, euVenco);
  }
  function rollHelpers(): HelperRoll[] {
    return ajudantes.map((a) => {
      const r = rollPool(a.atributo, { critSix });
      return { nome: a.nome || 'Ajudante', faces: r.faces, successes: r.successes, ok: r.successes >= 2, critFail: r.critFail, minimo: r.minimo };
    });
  }
  function rollTeam() {
    const helpers = rollHelpers();
    const bonus = Math.min(2, helpers.filter((h) => h.ok).length);
    const leaderPoolFinal = leaderPool + bonus;
    const leader = rollPool(leaderPoolFinal, { critSix });
    setTeam({ helpers, bonus, leader, leaderPoolFinal });
    const criticos = helpers.filter((h) => h.critFail).map((h) => h.nome);
    push('Trabalho em equipe', `${helpers.filter((h) => h.ok).length} ajudante(s) passaram → +${bonus} (teto +2). Líder: ${leader.successes} contra ${dificuldadeFinal}.${criticos.length ? ` Crítica de ajudante: ${criticos.join(', ')} — preço narrativo.` : ''}`, leader.successes >= dificuldadeFinal);
  }
  function prolReset() { setProlAcumulado(0); setProlTentativas(0); setProlLog([]); }
  function rollProlongado() {
    if (prolTentativas >= prolLimite || prolAcumulado >= prolTotal) return;
    const tentativa = prolTentativas + 1;
    let ganho = 0;
    let nota = '';
    if (prolModo === 'mutiraoB') {
      const rolls: { nome: string; r: PoolResult }[] = [
        { nome: 'Líder', r: rollPool(finalPool, { critSix }) },
        ...ajudantes.map((a) => ({ nome: a.nome || 'Ajudante', r: rollPool(a.atributo, { critSix }) })),
      ];
      ganho = rolls.reduce((s, x) => s + x.r.successes, 0);
      const zeros = rolls.filter((x) => x.r.rolledSuccesses === 0).map((x) => x.nome);
      const criticos = rolls.filter((x) => x.r.critFail).length;
      nota = rolls.map((x) => `${x.nome} ${x.r.faces.join(' ')}=${x.r.successes}`).join(' · ') + '.';
      if (zeros.length) nota += ` Zero de ${zeros.join(', ')} trava a linha (tentativa gasta).`;
      if (criticos) { ganho -= criticos; nota += ` ${criticos} falha(s) crítica(s): −${criticos} do acumulado.`; }
    } else {
      let bonus = 0;
      if (prolModo === 'mutiraoA') {
        const helpers = rollHelpers();
        bonus = Math.min(2, helpers.filter((h) => h.ok).length);
        const criticos = helpers.filter((h) => h.critFail).map((h) => h.nome);
        nota = `Ajudantes: ${helpers.map((h) => `${h.nome} ${h.faces.join(' ')}=${h.successes}${h.ok ? ' (+1)' : ''}`).join(' · ')}. Bônus +${bonus} (teto +2).`;
        if (criticos.length) nota += ` Crítica de ${criticos.join(', ')}: narrador cobra preço (−1 acumulado ou −1 dado na próxima).`;
      }
      const r = rollPool(finalPool + bonus, { critSix });
      ganho = r.successes;
      nota = `${nota ? nota + ' ' : ''}Líder ${r.faces.join(' ')} = ${r.successes} sucesso(s)${r.minimo ? ' (Regra do Mínimo)' : ''}.`;
      if (r.rolledSuccesses === 0 && !r.critFail) nota += ' Zero sucessos: tentativa perdida.';
      if (r.critFail) { ganho -= 1; nota += ' Falha crítica: perde 1 sucesso acumulado.'; }
    }
    const novoAcumulado = Math.max(0, prolAcumulado + ganho);
    setProlAcumulado(novoAcumulado);
    setProlTentativas(tentativa);
    const fim = novoAcumulado >= prolTotal ? ' Concluído!' : tentativa >= prolLimite ? ` Limite de rolagens atingido — falhou por ${prolTotal - novoAcumulado}.` : '';
    const linha = `Tentativa ${tentativa}/${prolLimite}: ${nota} Acumulado ${novoAcumulado}/${prolTotal}.${fim}`;
    setProlLog((l) => [linha, ...l]);
    push('Teste prolongado', linha, novoAcumulado >= prolTotal);
  }
  const prolFim = prolAcumulado >= prolTotal || prolTentativas >= prolLimite;
  const num = (v: string, min: number, max: number) => clamp(Math.floor(Number(v) || 0), min, max);

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Rolador de dados</h2>
          <p>
            Pilha de d6 do Pulso d6: cada 4–6 é um sucesso. Pilha final ≤ 1 cai na Regra do Mínimo
            (1 dado, só o 6 conta); acima de 12, cada 2 extras viram 1 sucesso automático. Falha
            crítica: zero sucessos nos dados e dois 1s — automáticos não apagam a crítica.
            {critSix ? ' Regra opcional ativa: 6 vale 2 sucessos.' : ''}
            {sucessoParcial ? ' Sucesso parcial ativo.' : ''}
          </p>
        </div>
      </div>
      <div className="grid g2">
        <div>
          <div className="panel">
            <h3>Teste de pilha</h3>
            <label className="field">
              <span>Personagem (opcional)</span>
              <select className="select" value={charId} onChange={(ev) => setCharId(ev.target.value)}>
                <option value="">Sem personagem (pilha manual)</option>
                {chars.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}{c.morto ? ' (Morto)' : ''}</option>
                ))}
              </select>
            </label>
            {char ? (
              <>
                <div className="seg" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
                  <button className={mode === 'skill' ? 'active' : ''} onClick={() => setMode('skill')}>Atributo + perícia</button>
                  <button className={mode === 'attr' ? 'active' : ''} onClick={() => setMode('attr')}>Atributo puro</button>
                  <button className={mode === 'vontade' ? 'active' : ''} onClick={() => setMode('vontade')}>Vontade</button>
                  <button className={mode === 'magia' ? 'active' : ''} onClick={() => setMode('magia')}>Conjuração</button>
                  <button className={mode === 'poder' ? 'active' : ''} onClick={() => setMode('poder')}>Poder (Foco)</button>
                </div>
                {mode === 'attr' && (
                  <label className="field"><span>Atributo</span>
                    <select className="select" value={attrKey} onChange={(ev) => setAttrKey(ev.target.value)}>
                      {ATTRS.map((a) => <option key={a.key} value={a.key}>{a.name} ({char.attrs[a.key as keyof Character['attrs']]})</option>)}
                    </select>
                  </label>
                )}
                {mode === 'skill' && (
                  <label className="field"><span>Perícia</span>
                    <select className="select" value={skillKey} onChange={(ev) => setSkillKey(ev.target.value)}>
                      {SKILLS.map((s) => <option key={s.key} value={s.key}>{s.name} ({ATTR_NAMES[s.attr]} {char.attrs[s.attr]} + {char.skills[s.key] ?? 0})</option>)}
                    </select>
                  </label>
                )}
                {mode === 'vontade' && <div className="hint-box small">Vontade = Presença {char.attrs.presenca} + Mente {char.attrs.mente} = {vontade(char)}. É pilha de resistência e também o alvo que o outro lado precisa atingir.</div>}
                {mode === 'magia' && <div className="hint-box small">Conjuração = Mente {char.attrs.mente} + Mística {char.moduleValues?.magia ?? 0}. Em combate gasta 1 ação; fora, ritual é teste prolongado. Falha crítica cobra o preço da magia (ver resultado).</div>}
                {mode === 'poder' && <div className="hint-box small">Poder = {ATTR_NAMES[char.poderAttr ?? 'mente']} {char.attrs[char.poderAttr ?? 'mente']} + Foco {char.moduleValues?.poderes ?? 0} (atributo base definido na ficha).</div>}
                {mode === 'skill' && specs.length > 0 && (
                  <label className="row small" style={{ gap: 6, marginTop: 4 }}>
                    <input type="checkbox" checked={specOn} onChange={(ev) => setSpecOn(ev.target.checked)} />
                    Especialização aplicável: {specs.map((s) => s.name || 'sem nome').join(', ')} (+1 dado)
                  </label>
                )}
              </>
            ) : (
              <label className="field">
                <span>Pilha manual (pode passar de 12)</span>
                <div className="stepper">
                  <button onClick={() => setPool(clamp(pool - 1, 0, 24))}>−</button>
                  <span className="val">{pool}</span>
                  <button onClick={() => setPool(clamp(pool + 1, 0, 24))}>+</button>
                </div>
                <div className="tiny muted" style={{ marginTop: 5 }}>≤ 1: Regra do Mínimo. Acima de 12: rola 12 e cada 2 extras = 1 automático.</div>
              </label>
            )}
            <div className="stat" style={{ marginTop: 10 }}>
              <div className="k">Conta da pilha</div>
              <div className="small" style={{ lineHeight: 1.7 }}>
                Base {basePool()}
                {pens.map((p) => <span key={p.label}> · {p.label} {p.valor}</span>)}
                {modDadosTotal !== 0 && <span> · modificadores {modDadosTotal > 0 ? '+' : ''}{modDadosTotal}</span>}
                {' = '}<strong>{finalPool}</strong>
                {breakdown.minimo ? ' → Regra do Mínimo: 1 dado, só o 6 conta' : breakdown.automaticos > 0 ? ` → rola 12 dados + ${breakdown.automaticos} sucesso(s) automático(s)` : ` → rola ${breakdown.dados} dado(s)`}
              </div>
              {char && pens.length === 0 && <div className="tiny muted">Sem penalidades automáticas para esta rolagem.</div>}
            </div>
            <div style={{ marginTop: 10 }}>
              <div className="row between" style={{ flexWrap: 'wrap', gap: 6 }}>
                <span className="small"><strong>Modificadores situacionais</strong> <span className="muted">(§11.3: mesmo tipo e sinal, só o maior; opostos cancelam)</span></span>
                <button className="btn sm ghost" onClick={() => setModificadores((m) => [...m, { id: uid('mod'), nome: '', valor: 1, tipo: 'Dados' }])}>+ Modificador</button>
              </div>
              {modificadores.map((m) => (
                <div className="row" key={m.id} style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                  <input className="input grow" placeholder="nome (ex.: cobertura, Versátil)" value={m.nome} onChange={(ev) => setModificadores((list) => list.map((x) => (x.id === m.id ? { ...x, nome: ev.target.value } : x)))} />
                  <select className="select" style={{ width: 150 }} value={m.tipo} onChange={(ev) => setModificadores((list) => list.map((x) => (x.id === m.id ? { ...x, tipo: ev.target.value } : x)))}>
                    {MOD_TIPOS.map((t) => <option key={t}>{t}</option>)}
                  </select>
                  <input className="input" style={{ width: 70 }} type="number" min={-6} max={6} value={m.valor} onChange={(ev) => setModificadores((list) => list.map((x) => (x.id === m.id ? { ...x, valor: num(ev.target.value, -6, 6) } : x)))} />
                  <button className="btn sm ghost" onClick={() => setModificadores((list) => list.filter((x) => x.id !== m.id))}>✕</button>
                </div>
              ))}
              {modificadores.some((m) => m.tipo !== 'Dados' && m.tipo !== 'Dificuldade') && (
                <div className="tiny muted" style={{ marginTop: 4 }}>Tipos além de Dados/Dificuldade atuam em outro alvo (Defesa, Vontade…) e ficam registrados sem mexer nesta pilha.</div>
              )}
            </div>
            <div className="grid g2" style={{ marginTop: 10 }}>
              <label className="field">
                <span>Dificuldade{dificuldadeFinal !== difficulty ? ` (final ${dificuldadeFinal})` : ''}</span>
                <select className="select" value={difficulty} onChange={(ev) => setDifficulty(Number(ev.target.value))}>
                  {DIFICULDADES.map((d) => <option key={d.nome} value={d.alvo}>{d.nome} ({d.alvo})</option>)}
                </select>
              </label>
              <label className="field">
                <span>Sucessos automáticos (comprados etc.)</span>
                <input className="input" type="number" min={0} max={10} value={autoSuccesses} onChange={(ev) => setAutoSuccesses(num(ev.target.value, 0, 10))} />
              </label>
            </div>
            <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
              <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={armaDistancia} onChange={(ev) => setArmaDistancia(ev.target.checked)} />Ataque à distância (munição)</label>
              <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={armaImprovisada} onChange={(ev) => setArmaImprovisada(ev.target.checked)} />Arma improvisada</label>
            </div>
            {party ? (
              <div className="tiny muted" style={{ margin: '8px 0' }}>Regras opcionais da mesa: 6 crítico {party.criticoSeis ? 'ligado' : 'desligado'} · sucesso parcial {party.sucessoParcial ? 'ligado' : 'desligado'} (muda na Mesa).</div>
            ) : (
              <div className="row" style={{ gap: 14, flexWrap: 'wrap', margin: '8px 0' }}>
                <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={critSixLocal} onChange={(ev) => setCritSixLocal(ev.target.checked)} />Sucesso crítico: 6 vale 2 (opcional)</label>
                <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={parcialLocal} onChange={(ev) => setParcialLocal(ev.target.checked)} />Sucesso parcial (opcional)</label>
              </div>
            )}
            <button className="btn primary" onClick={roll} style={{ width: '100%', justifyContent: 'center' }}>
              🎲 Rolar {breakdown.dados}d6{breakdown.automaticos > 0 ? ` + ${breakdown.automaticos} automático(s)` : ''}{breakdown.minimo ? ' (mínimo)' : ''}
            </button>
          </div>
          {result && resultMeta && (
            <div className="panel">
              <div className="row between" style={{ marginBottom: 10 }}>
                <h3 style={{ marginBottom: 0 }}>Resultado</h3>
                <span className="tiny muted">alvo {resultMeta.dificuldade}</span>
              </div>
              <div className="row" style={{ gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
                {result.faces.map((f, i) => <div key={i} className={`die ${f === 6 ? 'six' : f === 1 ? 'one' : f >= 4 && !result.minimo ? 'hit' : ''}`}>{f}</div>)}
              </div>
              <div className="grid g3" style={{ gap: 8 }}>
                <div className="stat"><div className="k">Sucessos</div><div className="v">{result.successes}</div><div className="tiny muted">{result.rolledSuccesses} dos dados{result.autoSuccesses > 0 ? ` + ${result.autoSuccesses} automático(s)` : ''}</div></div>
                <div className="stat"><div className="k">Excedentes</div><div className="v" style={{ color: result.successes >= resultMeta.dificuldade ? 'var(--green)' : 'var(--muted)' }}>{Math.max(0, result.successes - resultMeta.dificuldade)}</div></div>
                <div className="stat"><div className="k">Veredito</div><div className="v" style={{ fontSize: 14 }}>{result.critFail ? 'Falha crítica' : result.successes >= resultMeta.dificuldade ? 'Sucesso' : sucessoParcial && result.successes === resultMeta.dificuldade - 1 ? 'Sucesso parcial' : 'Falha'}</div></div>
              </div>
              {result.minimo && <p className="small" style={{ marginBottom: 0 }}>Regra do Mínimo: pilha final ≤ 1, rolou 1 dado e só o 6 contava.</p>}
              {result.critFail && (
                <p className="small" style={{ color: 'var(--red)', marginBottom: 0 }}>
                  Falha crítica: complicação séria.
                  {result.autoSuccesses > 0 ? ' Os sucessos automáticos somam no total, mas não apagam a crítica.' : ''}
                  {resultMeta.conjuracao ? ' Preço da magia — escolha um: Fadiga Mística (perde 1d3 de Vitalidade), Eco Distorcido (funciona com efeito colateral) ou +1 Estresse (se Sanidade ativa).' : ''}
                  {resultMeta.improvisada ? ' A arma improvisada quebra.' : ''}
                </p>
              )}
              {resultMeta.distancia && result.rolledSuccesses === 0 && result.ones >= 1 && (
                <p className="small" style={{ color: 'var(--red)', marginBottom: 0 }}>Sem munição: zero sucessos e um 1 em ataque à distância (Módulo 10). Recarregar custa 1 de Estoque — ou troque para corpo a corpo.</p>
              )}
              {!result.critFail && sucessoParcial && result.successes === resultMeta.dificuldade - 1 && (
                <p className="small" style={{ marginBottom: 0 }}>Falha por 1 com sucesso parcial ativo: sucesso com complicação a critério do narrador (não em combate direto nem resistências).</p>
              )}
            </div>
          )}
        </div>
        <div>
          <div className="panel">
            <h3>Fórmula livre</h3>
            <div className="row">
              <input className="input grow" value={formula} onChange={(ev) => setFormula(ev.target.value)} placeholder="2d6+3" />
              <button className="btn" onClick={() => {
                try {
                  const res = rollFormula(formula);
                  setFormulaError('');
                  setFormulaAvisos(res.avisos ?? []);
                  const parts = res.terms.map((t) => t.kind === 'dice' ? `${t.count}d${t.sides}(${t.faces.join(',')})` : `${t.value}`);
                  setFormulaResult(`${parts.join(' + ')} = ${res.total}`);
                  push('Fórmula', `${formula} → ${res.total}${res.avisos?.length ? ` (${res.avisos.join(' ')})` : ''}`, true);
                } catch (err) {
                  setFormulaResult(null); setFormulaAvisos([]);
                  setFormulaError(err instanceof Error ? err.message : 'Fórmula inválida');
                }
              }}>🎲 Rolar</button>
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              {['1d6', '2d6+3', '1d20', '3d6-1', '2d4+1d8+2'].map((f) => <button key={f} className="chip" onClick={() => setFormula(f)}>{f}</button>)}
            </div>
            {formulaResult && <div className="stat" style={{ marginTop: 12 }}><div className="k">Total</div><div className="v">{formulaResult}</div></div>}
            {formulaAvisos.map((a) => <p key={a} className="small" style={{ color: 'var(--red)', marginBottom: 0 }}>⚠️ {a}</p>)}
            {formulaError && <p className="small" style={{ color: 'var(--red)' }}>{formulaError}</p>}
          </div>
          <div className="panel">
            <div className="row between">
              <h3 style={{ marginBottom: 0 }}>Histórico</h3>
              {history.length > 0 && <button className="btn sm ghost" onClick={() => setHistory([])}>Limpar</button>}
            </div>
            <div className="log" style={{ marginTop: 10 }}>
              {history.length === 0 && <div>Nenhuma rolagem ainda.</div>}
              {history.map((h) => (
                <div key={h.id} style={{ borderLeftColor: h.ok ? 'var(--green)' : 'var(--line)' }}>
                  <strong>{h.label}</strong><div>{h.detail}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="panel">
            <h3>Tabela de dificuldade</h3>
            <table className="table"><tbody>
              {DIFICULDADES.map((d) => <tr key={d.nome}><td>{d.nome}</td><td style={{ textAlign: 'right' }}>{d.alvo} sucesso(s)</td></tr>)}
            </tbody></table>
            <div className="tiny muted">Sobre-humano é 6+ no livro: o alvo continua aberto (7, 8…).</div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="row between" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <h3 style={{ marginBottom: 0 }}>Oposto, equipe e prolongado</h3>
          <div className="seg">
            <button className={versusMode === 'oposto' ? 'active' : ''} onClick={() => setVersusMode('oposto')}>Teste oposto</button>
            <button className={versusMode === 'equipe' ? 'active' : ''} onClick={() => setVersusMode('equipe')}>Trabalho em equipe</button>
            <button className={versusMode === 'prolongado' ? 'active' : ''} onClick={() => setVersusMode('prolongado')}>Teste prolongado</button>
          </div>
        </div>
        {versusMode === 'oposto' && (
          <>
            <div className="tiny muted" style={{ marginBottom: 10 }}>Cada lado rola a própria pilha; mais sucessos vence e a diferença é a margem. Empate: o defensor vence (§7). Pilhas ≤ 1 caem na Regra do Mínimo; acima de 12 viram automáticos.</div>
            <div className="grid g3" style={{ gap: 8 }}>
              <label className="field"><span>Sua pilha</span><input className="input" type="number" min={0} max={24} value={oppMine} onChange={(ev) => setOppMine(num(ev.target.value, 0, 24))} /></label>
              <label className="field"><span>Pilha do NPC</span><input className="input" type="number" min={0} max={24} value={oppTheirs} onChange={(ev) => setOppTheirs(num(ev.target.value, 0, 24))} /></label>
              <label className="field"><span>Quem é o defensor (vence empate)</span>
                <select className="select" value={defensor} onChange={(ev) => setDefensor(ev.target.value as 'eu' | 'npc')}>
                  <option value="npc">NPC / outro lado</option>
                  <option value="eu">Você</option>
                </select>
              </label>
            </div>
            <div className="row">
              <button className="btn sm ghost" onClick={() => setOppMine(finalPool)}>Usar a minha pilha ({finalPool})</button>
              <button className="btn primary" onClick={rollOpposed}>🎲 Rolar</button>
            </div>
            {opposed && (
              <div className="grid g2" style={{ gap: 8, marginTop: 10 }}>
                <div className="stat"><div className="k">Você{opposed.defensor === 'eu' ? ' (defensor)' : ''}</div><div className="v">{opposed.mine.successes} <small>sucesso(s)</small></div><div className="tiny muted">{opposed.mine.faces.join(' ')}{opposed.mine.minimo ? ' · mínimo (só 6)' : ''}{opposed.mine.autoSuccesses > 0 ? ` · +${opposed.mine.autoSuccesses} automático(s)` : ''}{opposed.mine.critFail ? ' · FALHA CRÍTICA' : ''}</div></div>
                <div className="stat"><div className="k">NPC{opposed.defensor === 'npc' ? ' (defensor)' : ''}</div><div className="v">{opposed.theirs.successes} <small>sucesso(s)</small></div><div className="tiny muted">{opposed.theirs.faces.join(' ')}{opposed.theirs.minimo ? ' · mínimo (só 6)' : ''}{opposed.theirs.autoSuccesses > 0 ? ` · +${opposed.theirs.autoSuccesses} automático(s)` : ''}{opposed.theirs.critFail ? ' · FALHA CRÍTICA' : ''}</div></div>
                <div className="stat" style={{ gridColumn: '1 / -1' }}><div className="k">Resultado</div><div className="v" style={{ fontSize: 15 }}>
                  {opposed.mine.successes === opposed.theirs.successes ? `Empate: o defensor (${opposed.defensor === 'eu' ? 'você' : 'NPC'}) vence.` : opposed.mine.successes > opposed.theirs.successes ? `Você vence por ${opposed.mine.successes - opposed.theirs.successes}.` : `O NPC vence por ${opposed.theirs.successes - opposed.mine.successes}.`}
                  {(opposed.mine.critFail || opposed.theirs.critFail) && ' Falha crítica em oposição: perde a disputa e o defensor ganha vantagem narrativa.'}
                </div></div>
              </div>
            )}
          </>
        )}
        {(versusMode === 'equipe' || versusMode === 'prolongado') && (
          <div style={{ marginBottom: 10 }}>
            <div className="row between" style={{ flexWrap: 'wrap', gap: 6 }}>
              <span className="small"><strong>Ajudantes</strong> <span className="muted">{versusMode === 'equipe' || prolModo === 'mutiraoA' ? '— ilimitados; cada um rola só o atributo contra Dif 2 e dá +1 ao líder (teto +2)' : prolModo === 'mutiraoB' ? '— no mutirão B cada um rola a pilha completa' : '— usados no mutirão'}</span></span>
              <button className="btn sm ghost" onClick={() => setAjudantes((a) => [...a, { id: uid('aj'), nome: `Ajudante ${a.length + 1}`, atributo: 3 }])}>+ Ajudante</button>
            </div>
            {ajudantes.map((a) => (
              <div className="row" key={a.id} style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                <input className="input grow" value={a.nome} onChange={(ev) => setAjudantes((list) => list.map((x) => (x.id === a.id ? { ...x, nome: ev.target.value } : x)))} />
                <label className="row small" style={{ gap: 4 }}>{versusMode === 'prolongado' && prolModo === 'mutiraoB' ? 'Pilha' : 'Atributo'}
                  <input className="input" style={{ width: 70 }} type="number" min={0} max={24} value={a.atributo} onChange={(ev) => setAjudantes((list) => list.map((x) => (x.id === a.id ? { ...x, atributo: num(ev.target.value, 0, 24) } : x)))} />
                </label>
                <button className="btn sm ghost" onClick={() => setAjudantes((list) => list.filter((x) => x.id !== a.id))}>✕</button>
              </div>
            ))}
            {ajudantes.length === 0 && <div className="tiny muted" style={{ marginTop: 6 }}>Sem ajudantes: o líder rola sozinho.</div>}
          </div>
        )}
        {versusMode === 'equipe' && (
          <>
            <div className="grid g2" style={{ gap: 8 }}>
              <label className="field"><span>Pilha do líder</span><input className="input" type="number" min={0} max={24} value={leaderPool} onChange={(ev) => setLeaderPool(num(ev.target.value, 0, 24))} /></label>
              <div className="field"><span>Alvo</span><div className="small muted" style={{ paddingTop: 8 }}>Dificuldade {dificuldadeFinal} (seletor acima). Falha do ajudante não atrapalha; crítica de ajudante cobra preço narrativo.</div></div>
            </div>
            <div className="row">
              <button className="btn sm ghost" onClick={() => setLeaderPool(finalPool)}>Usar a minha pilha ({finalPool})</button>
              <button className="btn primary" onClick={rollTeam}>🎲 Rolar equipe</button>
            </div>
            {team && (
              <div className="grid" style={{ gap: 8, marginTop: 10 }}>
                {team.helpers.map((h, i) => (
                  <div key={i} className="row between" style={{ flexWrap: 'wrap', gap: 6 }}>
                    <span className="small">{h.nome}</span>
                    <span className="tiny muted">{h.faces.join(' ')} = {h.successes}{h.minimo ? ' (mínimo)' : ''}</span>
                    <span className={`pill ${h.ok && !h.critFail ? 'Ileso' : 'Caído'}`}>{h.critFail ? 'FALHA CRÍTICA — preço narrativo' : h.ok ? '+1 dado' : 'sem ajuda'}</span>
                  </div>
                ))}
                <div className="stat">
                  <div className="k">Líder · pilha {team.leaderPoolFinal} (+{team.bonus} da equipe, teto +2)</div>
                  <div className="v">{team.leader.successes} <small>sucesso(s)</small></div>
                  <div className="tiny muted">{team.leader.faces.join(' ')}{team.leader.minimo ? ' · Regra do Mínimo' : ''}{team.leader.autoSuccesses > 0 ? ` · +${team.leader.autoSuccesses} automático(s)` : ''} · alvo {dificuldadeFinal} · {verdictText(team.leader, dificuldadeFinal)}</div>
                </div>
              </div>
            )}
          </>
        )}
        {versusMode === 'prolongado' && (
          <>
            <div className="tiny muted" style={{ marginBottom: 10 }}>Teste prolongado: acumule sucessos até a Dificuldade Total dentro do Limite de Rolagens. Zero sucessos = tentativa perdida; falha crítica perde 1 sucesso acumulado. A pilha do líder é a conta do painel acima ({finalPool}).</div>
            <div className="seg" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
              <button className={prolModo === 'solo' ? 'active' : ''} onClick={() => setProlModo('solo')}>Solo</button>
              <button className={prolModo === 'mutiraoA' ? 'active' : ''} onClick={() => setProlModo('mutiraoA')}>Mutirão A · líder focado</button>
              <button className={prolModo === 'mutiraoB' ? 'active' : ''} onClick={() => setProlModo('mutiraoB')}>Mutirão B · linha de montagem</button>
            </div>
            <div className="tiny muted" style={{ marginBottom: 10 }}>
              {prolModo === 'mutiraoA' && 'Opção A: a cada rodada os ajudantes rolam o atributo contra Dif 2 e somam até +2 à pilha do líder; ajudante que falha não gasta a tentativa do grupo.'}
              {prolModo === 'mutiraoB' && 'Opção B: todos rolam a pilha completa e os sucessos somam; zero de alguém trava a linha e gasta a tentativa; falha crítica subtrai 1 do acumulado.'}
              {prolModo === 'solo' && 'Uma pessoa, várias rolagens: cada rolagem consome 1 do limite.'}
            </div>
            <div className="grid g3" style={{ gap: 8 }}>
              <label className="field"><span>Dificuldade total</span><input className="input" type="number" min={1} max={30} value={prolTotal} onChange={(ev) => setProlTotal(num(ev.target.value, 1, 30))} /></label>
              <label className="field"><span>Limite de rolagens</span><input className="input" type="number" min={1} max={20} value={prolLimite} onChange={(ev) => setProlLimite(num(ev.target.value, 1, 20))} /></label>
              <div className="field"><span>Progresso</span>
                <div className="stat"><div className="v" style={{ fontSize: 18 }}>{prolAcumulado}/{prolTotal}</div>
                <div className="tiny muted">tentativas {prolTentativas}/{prolLimite}{prolAcumulado >= prolTotal ? ' · concluído' : prolTentativas >= prolLimite ? ' · tempo acabou' : ''}</div></div>
              </div>
            </div>
            <div className="bar" style={{ margin: '4px 0 10px' }}><div style={{ width: `${clamp((prolAcumulado / Math.max(1, prolTotal)) * 100, 0, 100)}%`, background: 'var(--green)' }} /></div>
            <div className="row">
              <button className="btn primary" onClick={rollProlongado} disabled={prolFim}>🎲 Rolar tentativa {Math.min(prolTentativas + 1, prolLimite)}/{prolLimite}</button>
              <button className="btn sm ghost" onClick={prolReset}>Reiniciar rastreador</button>
            </div>
            {prolLog.length > 0 && <div className="log" style={{ marginTop: 10 }}>{prolLog.map((linha, i) => <div key={i}>{linha}</div>)}</div>}
          </>
        )}
      </div>
    </>
  );
}
