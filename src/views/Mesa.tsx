import { useRef, useState } from 'react';
import type { Character } from '../types';
import { usePersistentState } from '../lib/store';
import { useTheme, THEMES } from '../lib/theme';
import { clamp } from '../lib/dice';
import { isModuleOn, moduleValue } from '../data/modules';
import { vitMax } from '../lib/rules';
import { MARKET, acessoTexto, rollLoot } from '../data/market';

interface Props {
  chars: Character[];
  setChars: React.Dispatch<React.SetStateAction<Character[]>>;
}

function diasDesde(ts: number | null): string {
  if (!ts) return 'nunca';
  const dias = Math.floor((Date.now() - ts) / 86400000);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'há 1 dia';
  return `há ${dias} dias`;
}

export default function Mesa({ chars, setChars }: Props) {
  const [theme, setTheme] = useTheme();
  const [lastBackup, setLastBackup] = usePersistentState<number | null>('pulso.lastBackup', null);
  const [ultimaSessao, setUltimaSessao] = useState<number | null>(() => {
    const raw = localStorage.getItem('pulso.lastSeen');
    return raw ? Number(raw) : null;
  });
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [aviso, setAviso] = useState('');
  const [riqueza, setRiqueza] = useState(2);
  const [loot, setLoot] = useState<{ d6: number; titulo: string; detalhe: string } | null>(null);

  const party = chars.filter((c) => c.inParty);
  const backupVelho = !lastBackup || Date.now() - lastBackup > 7 * 86400000;

  function exportAll() {
    const data: Record<string, unknown> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('pulso.')) continue;
      try {
        data[key] = JSON.parse(localStorage.getItem(key) ?? 'null');
      } catch {
        /* chave estranha: ignora */
      }
    }
    const corpo = JSON.stringify({ app: 'Pulso d6', version: 1, exportadoEm: new Date().toISOString(), data }, null, 2);
    const url = URL.createObjectURL(new Blob([corpo], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulso-d6-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setLastBackup(Date.now());
    setAviso('Backup baixado. Guarde o arquivo fora do navegador.');
  }

  async function importAll(file: File) {
    try {
      const parsed = JSON.parse(await file.text()) as { data?: Record<string, unknown> };
      const data = parsed.data;
      if (!data || typeof data !== 'object') throw new Error('formato');
      const chaves = Object.keys(data).filter((k) => k.startsWith('pulso.'));
      if (!chaves.length) throw new Error('sem dados');
      if (!confirm(`Importar ${chaves.length} bloco(s) de dados e substituir o que está salvo agora?`)) return;
      for (const k of chaves) localStorage.setItem(k, JSON.stringify(data[k]));
      location.reload();
    } catch {
      setAviso('Arquivo inválido. Use um backup exportado por este app.');
    }
  }

  function periodo(tipo: 'dia' | 'longo' | 'total' | 'lacos') {
    setChars((prev) =>
      prev.map((c) => {
        if (tipo === 'dia') {
          if (!isModuleOn(c, 'culinaria')) return c;
          if (c.paineis.comida > 0) return { ...c, paineis: { ...c.paineis, comida: c.paineis.comida - 1 } };
          return { ...c, fadiga: clamp(c.fadiga + 1, 0, 3) };
        }
        if (tipo === 'longo') {
          return { ...c, fadiga: clamp(c.fadiga - 1, 0, 3), vit: clamp(c.vit + c.attrs.corpo, 0, vitMax(c)) };
        }
        if (tipo === 'total') {
          return { ...c, vit: vitMax(c), fadiga: 0, estabilizado: false, morrendo: false, inconsciente: false };
        }
        return { ...c, sessions: c.sessions + 1, lacos: c.lacos.map((l) => ({ ...l, value: clamp(l.value + 1, 0, 3) })) };
      })
    );
    const nomes = { dia: 'Novo dia', longo: 'Descanso longo', total: 'Descanso total', lacos: 'Fim de sessão' }[tipo];
    setAviso(`${nomes} aplicado em ${party.length} personagem(ns) do grupo.`);
  }

  return (
    <>
      <div className="view-head">
        <div>
          <h2>Mesa: dados e ajustes</h2>
          <p>
            Backup de tudo, ficha em PDF, mercado e tesouro, o relógio de Períodos e o tema do cenário.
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
          <div className="row">
            <button className="btn primary" onClick={exportAll}>
              ⬇️ Exportar tudo em JSON
            </button>
            <button className="btn" onClick={() => fileRef.current?.click()}>
              ⬆️ Importar backup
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
          <div className="tiny muted" style={{ marginTop: 10 }}>
            Última sessão aberta {diasDesde(ultimaSessao)}. Ficha em PDF: abra a ficha e use “🖨️ PDF”
            (escolha “Salvar como PDF”).
          </div>
        </div>

        <div className="panel">
          <h3>Tema do cenário</h3>
          <div className="row" style={{ gap: 8 }}>
            {THEMES.map((t) => (
              <button
                key={t.key}
                className={`chip ${theme === t.key ? 'active' : ''}`}
                onClick={() => setTheme(t.key)}
              >
                {t.name}
              </button>
            ))}
          </div>
          <div className="tiny muted" style={{ marginTop: 10 }}>
            {THEMES.find((t) => t.key === theme)?.hint}. O tema muda a paleta do app, não as regras.
          </div>
        </div>
      </div>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="panel">
          <div className="row between">
            <h3 style={{ marginBottom: 0 }}>Períodos e descanso</h3>
            <span className="tiny muted">{party.length} no grupo</span>
          </div>
          <div className="tiny muted" style={{ margin: '6px 0 12px' }}>
            Aplica no grupo: comida gasta reserva, descanso cura Vitalidade e remove Fadiga.
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => periodo('dia')}>
              ☀️ Novo dia
            </button>
            <button className="btn sm" onClick={() => periodo('longo')}>
              🌙 Descanso longo
            </button>
            <button className="btn sm" onClick={() => periodo('total')}>
              💤 Descanso total
            </button>
            <button className="btn sm" onClick={() => periodo('lacos')}>
              🤝 Fim de sessão
            </button>
          </div>
          <ul className="small muted" style={{ margin: '12px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
            <li>Novo dia: gasta 1 de comida de quem tem o módulo Culinária. Sem reserva, +1 Fadiga.</li>
            <li>Descanso longo: −1 Fadiga e +Corpo de Vitalidade.</li>
            <li>Descanso total: Vitalidade cheia e Fadiga 0.</li>
            <li>Fim de sessão: +1 em cada Laço (até 3) e +1 sessão na ficha.</li>
          </ul>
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
            Acesso ≤ Riqueza é automático. Acesso = Riqueza + 1 pede teste de Presença + Saber (Dif 2).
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
                <span className={`chip ${m.acesso <= riqueza ? 'active' : ''}`}>Acesso {m.acesso}</span>
                <span className="tiny muted">{acessoTexto(riqueza, m)}</span>
              </div>
            ))}
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn sm primary" onClick={() => setLoot(rollLoot(riqueza))}>
              🎲 Sortear tesouro
            </button>
          </div>
          {loot && (
            <div className="hint-box" style={{ marginTop: 10 }}>
              <strong>
                1d6 = {loot.d6} → {loot.titulo}
              </strong>
              <div className="tiny muted" style={{ marginTop: 4 }}>
                {loot.detalhe}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="panel">
        <h3>Base, Domínio e Veículos</h3>
        <div className="tiny muted" style={{ marginBottom: 10 }}>
          Esses módulos guardam mais que um número. Abra a ficha, ligue o módulo e o painel aparece lá.
        </div>
        <div className="grid g3">
          {party.map((c) => (
            <div key={c.id} className="stat">
              <div className="k">{c.name}</div>
              <div className="v" style={{ fontSize: 15 }}>
                {isModuleOn(c, 'base') && <div>🏠 Base nível {moduleValue(c, 'base')}</div>}
                {isModuleOn(c, 'dominio') && <div>👑 Poder {moduleValue(c, 'dominio')}</div>}
                {isModuleOn(c, 'veiculos') && (
                  <div>
                    🚀 {c.paineis.veiculo.nome || 'Veículo'} · Int {c.paineis.veiculo.integridade} · Blind{' '}
                    {c.paineis.veiculo.blindagem}
                  </div>
                )}
                {!isModuleOn(c, 'base') && !isModuleOn(c, 'dominio') && !isModuleOn(c, 'veiculos') && (
                  <span className="tiny muted">sem módulo de estrutura</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
