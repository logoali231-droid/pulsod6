/* Testes leves das regras puras (lib/rules, lib/dice, lib/paineis).
   Rodar com `npm test`: compila os módulos para .test-build (CommonJS)
   e executa as asserções abaixo. Sem dependência nova. */
const assert = require('node:assert');
const rules = require('../.test-build/lib/rules.js');
const dice = require('../.test-build/lib/dice.js');
const paineis = require('../.test-build/lib/paineis.js');

function ficha(parcial = {}) {
  return {
    attrs: { corpo: 2, agilidade: 4, mente: 3, presenca: 3 },
    skills: { luta: 2 },
    advantages: [],
    disadvantages: [],
    vit: 9,
    vitMaxOverride: null,
    fadiga: 0,
    estresse: 0,
    morto: false,
    marca: false,
    weaponEspacos: 1,
    armorEspacos: 1,
    items: [],
    implantes: [],
    elixires: [],
    specializations: [],
    moduleValues: {},
    paineis: paineis.emptyPainel(),
    ...parcial,
  };
}

// Defesa: fórmula corrigida do §12 — 2 + floor(Agi/2); Caído = 0.
assert.strictEqual(rules.defesa(ficha()), 4); // Agi 4
assert.strictEqual(rules.defesa(ficha({ attrs: { corpo: 2, agilidade: 1, mente: 2, presenca: 2 } })), 2);
assert.strictEqual(rules.defesa(ficha({ attrs: { corpo: 2, agilidade: 5, mente: 2, presenca: 2 } })), 4);
assert.strictEqual(rules.defesa(ficha({ vit: 0 })), 0);

// Derivados e XP.
assert.strictEqual(rules.vitMax(ficha()), 9);
assert.strictEqual(rules.iniciativa(ficha()), 7);
assert.strictEqual(rules.vontade(ficha()), 6);
assert.strictEqual(rules.attrXpCost(1), 4);
assert.strictEqual(rules.attrXpCost(2), 6);
assert.strictEqual(rules.attrXpCost(3), 8);
assert.strictEqual(rules.attrXpCost(4), 12);

// Sobrecarga: mochila dá +2; 1 além = −1, 2+ além = −2.
const carregado = ficha({ items: [{ id: 'a', name: 'Mochila', spaces: 1 }, { id: 'b', name: 'Sucata', spaces: 6 }] });
assert.strictEqual(rules.espacosTotal(carregado), 7); // Corpo 2 + 3 + 2
assert.strictEqual(rules.espacosUsados(carregado), 9); // arma 1 + armadura 1 + 1 + 6
assert.strictEqual(rules.sobrecarga(carregado).penalidade, -2);
assert.strictEqual(rules.sobrecarga(ficha()).penalidade, 0);

// Penalidades: Grave −2, Fadiga, Estresse social soma, Foco Arcano ignora Grave.
assert.strictEqual(rules.somaPenalidades(ficha({ vit: 2 })), -2);
assert.strictEqual(rules.somaPenalidades(ficha({ vit: 2, advantages: ['Foco Arcano'] })), 0);
assert.strictEqual(rules.somaPenalidades(ficha({ fadiga: 3 })), -2);
assert.strictEqual(rules.somaPenalidades(ficha({ fadiga: 1 }), { attr: 'corpo' }), -1);
assert.strictEqual(rules.somaPenalidades(ficha({ fadiga: 1 }), { attr: 'mente' }), 0);
assert.strictEqual(rules.somaPenalidades(ficha({ estresse: 2 }), { social: true }), -2);
assert.strictEqual(rules.somaPenalidades(ficha({ estresse: 4 }), { social: true }), -3);
assert.strictEqual(rules.somaPenalidades(ficha({ marca: true }), { social: true }), -1);

// Empilhamento §11.3: mesmo tipo/sinal vale o maior; opostos cancelam.
assert.strictEqual(rules.empilhar([2, 2]), 2);
assert.strictEqual(rules.empilhar([2, -1]), 1);
assert.strictEqual(rules.empilhar([-1, -2]), -2);

// Descanso: curto +1, longo +Corpo/−1 Fadiga, total metade da máxima.
assert.deepStrictEqual(rules.descanso(ficha({ vit: 3 }), 'curto'), { vit: 4, fadiga: 0 });
assert.deepStrictEqual(rules.descanso(ficha({ vit: 3, fadiga: 2 }), 'longo'), { vit: 5, fadiga: 1 });
assert.deepStrictEqual(rules.descanso(ficha({ vit: 3, fadiga: 2 }), 'total'), { vit: 7, fadiga: 0 });

// Dano: sequência §19.1, dano final 0 não derruba, morte instantânea, Morto.
assert.strictEqual(rules.applyDamage(5, 9, 5, 0, false).vit, 0);
assert.strictEqual(rules.applyDamage(5, 9, 5, 0, false).morrendo, false); // Caído
assert.strictEqual(rules.applyDamage(0, 9, 1, 0, false).morrendo, true);
assert.strictEqual(rules.applyDamage(0, 9, 1, 2, false).morrendo, false); // dano final 0
assert.strictEqual(rules.applyDamage(9, 9, 18, 0, false).morto, true);
assert.strictEqual(rules.estado(0, 9, false, true), 'Morto');

// Dados: Regra do Mínimo, teto 12 com conversão, crítica.
assert.deepStrictEqual(dice.poolBreakdown(0), { dados: 1, automaticos: 0, minimo: true });
assert.deepStrictEqual(dice.poolBreakdown(1), { dados: 1, automaticos: 0, minimo: true });
assert.deepStrictEqual(dice.poolBreakdown(16), { dados: 12, automaticos: 2, minimo: false });
for (let i = 0; i < 200; i++) {
  const r = dice.rollPool(1);
  assert.strictEqual(r.faces.length, 1);
  assert.strictEqual(r.successes, r.faces[0] === 6 ? 1 : 0);
  const grande = dice.rollPool(16);
  assert.strictEqual(grande.dadosRolados, 12);
  assert.strictEqual(grande.autoSuccesses, 2);
  assert.strictEqual(grande.successes, grande.rolledSuccesses + 2);
}

// Fórmula com aviso de limite, nunca em silêncio.
const formula = dice.rollFormula('100d6');
assert.strictEqual(formula.terms[0].count, 60);
assert.ok(formula.avisos.length >= 1);

// Base: teto por ativo, não orçamento. Party semeada do legado.
assert.strictEqual(paineis.baseAtivoTeto(3), 4);
assert.strictEqual(paineis.baseAtivoTeto(0), 1);
const legado = ficha({
  npc: false,
  inParty: true,
  moduleValues: { base: 2, sobrevivencia: 3 },
  paineis: { ...paineis.emptyPainel(), comida: 9 },
});
const party = paineis.migrateParty(null, [legado]);
assert.strictEqual(party.base.nivel, 2);
assert.strictEqual(party.estoque, 3);
assert.strictEqual(party.comida, 4); // clamp 0–4 do grupo
const partyNova = paineis.migrateParty(null, []);
assert.strictEqual(partyNova.estoque, 2); // escassez começa com 2

console.log('check-rules: todas as asserções passaram');
