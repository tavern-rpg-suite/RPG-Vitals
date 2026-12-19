import { getContext } from '../../../extensions.js';
import { setExtensionPrompt, extension_prompt_roles } from '../../../../script.js';
import { user_avatar } from '../../../personas.js';
import { power_user } from '../../../power-user.js';
import { selected_world_info } from '../../../world-info.js';
import { PROMPT_KEY_SKILL, SKILL_KINDS, SKILL_BAR_MAX, SKILL_GROW_COST, SKILL_BRANCHES_MAX } from './constants.js';
import { SKILL_TREE_DEFAULT, SKILL_CLASS_DEFAULT, SKILL_USE_DEFAULT, SKILL_COMBO_DEFAULT, SKILL_COMBO_OK, SKILL_COMBO_FAIL, SKILL_BRANCH_MORE } from './prompts.js';
import { rt, hooks, playerName, t, genLang, escapeHtml, saveSettings, saveState, syncChat, clampHp } from './state.js';
import { apiKey, callAI } from './api.js';
import { addBuff, gainKillXp } from './vitals.js';

export function skillsOn() { return !!(rt.settings.enabled && rt.settings.skillsEnabled); }
export function skText(v, max) { return (typeof v === 'string' || typeof v === 'number') ? String(v).replace(/\s+/g, ' ').trim().slice(0, max) : ''; }
export function skNum(v, lo, hi, d) { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; }
export function skEmoji(v) { const s = skText(v, 8); return s && !/[<>"'&]/.test(s) ? s : '✦'; }

export function skPersonaKey() {
    let av = '';
    try { av = String(user_avatar || ''); } catch (e) { av = ''; }
    const me = av ? 'av:' + av : 'nm:' + String(playerName()).toLowerCase();
    let world = '';
    try {
        const ctx = getContext();
        if (ctx.groupId) world = 'g:' + ctx.groupId;
        else if (ctx.characterId !== undefined && ctx.characters && ctx.characters[ctx.characterId]) world = 'c:' + (ctx.characters[ctx.characterId].avatar || ctx.characters[ctx.characterId].name);
    } catch (e) { world = ''; }
    return world ? me + '|' + world : me;
}

export function normalizeSkill(x, bi, ti, si) {
    if (!x || typeof x !== 'object') return null;
    if (!x.name && x.skill && typeof x.skill === 'object' && !Array.isArray(x.skill)) x = x.skill;
    const name = skText(x.name, 60) || skText(x.title, 60) || skText(x.skill, 60) || skText(x.label, 60);
    if (!name) return null;
    const c = x.cost && typeof x.cost === 'object' ? x.cost : {};
    const e = x.effect && typeof x.effect === 'object' ? x.effect : {};
    const kind = SKILL_KINDS.includes(String(e.kind || '').toLowerCase()) ? String(e.kind).toLowerCase() : 'damage';
    const sd = x.side && typeof x.side === 'object' ? x.side : {};
    const sideName = skText(sd.name, 50);
    return {
        id: `b${bi}t${ti}s${si}`,
        name, desc: skText(x.desc, 220),
        cost: { mana: skNum(c.mana, 0, 100, 0), hp: skNum(c.hp, 0, 100, 0), fatigue: skNum(c.fatigue, 0, 100, 0), hunger: skNum(c.hunger, 0, 100, 0) },
        effect: { kind, power: skNum(e.power, 1, 5, 1) },
        side: sideName ? { name: sideName, turns: skNum(sd.turns, 1, 20, 2) } : null,
        cooldown: skNum(x.cooldown, 0, 20, 2)
    };
}

export function skFindBranches(v, depth) {
    if (!v || typeof v !== 'object' || depth > 4) return null;
    if (Array.isArray(v)) return v.length && v.every(x => x && typeof x === 'object' && (x.tiers || x.levels || x.skills)) ? v : null;
    if (Array.isArray(v.branches)) return v.branches;
    if (v.branches && typeof v.branches === 'object') return Object.entries(v.branches).map(([k, b]) => Object.assign({ name: k }, b));
    for (const k of Object.keys(v)) { const r = skFindBranches(v[k], depth + 1); if (r) return r; }
    return null;
}

export function skTierPair(tier) {
    if (Array.isArray(tier)) return tier;
    if (!tier || typeof tier !== 'object') return [];
    if (Array.isArray(tier.skills)) return tier.skills;
    if (Array.isArray(tier.options)) return tier.options;
    if (Array.isArray(tier.choices)) return tier.choices;
    return Object.values(tier).filter(x => x && typeof x === 'object' && !Array.isArray(x) && (x.name || x.title || (x.skill && typeof x.skill === 'object')));
}

export function skStopWhy(o) {
    if (!o) return '';
    const u = o.usage || {};
    const tok = u.prompt_tokens ? ' ' + t('sk_tok', { i: u.prompt_tokens, o: u.completion_tokens || 0 }) : '';
    if (o.finish === 'length') return ' — ' + t('sk_stop_len') + tok;
    return tok ? ' —' + tok : '';
}

export function normalizeTree(raw, nBranches) {
    const arr = skFindBranches(raw, 0);
    if (!arr) return null;
    const branches = arr.slice(0, Math.max(1, nBranches || 3)).map((b, bi) => {
        if (!b || typeof b !== 'object') return null;
        let rawTiers = b.tiers || b.levels;
        if (rawTiers && typeof rawTiers === 'object' && !Array.isArray(rawTiers)) rawTiers = Object.values(rawTiers);
        if (!Array.isArray(rawTiers) && Array.isArray(b.skills)) { rawTiers = []; for (let k = 0; k < b.skills.length; k += 2) rawTiers.push(b.skills.slice(k, k + 2)); }
        if (!Array.isArray(rawTiers)) return null;
        const tiers = rawTiers.slice(0, 3).map((tier, ti) => {
            const pair = skTierPair(tier).slice(0, 2).map((s, si) => normalizeSkill(s, bi, ti, si)).filter(Boolean);
            return pair.length === 2 ? pair : null;
        });
        const done = []; for (const x of tiers) { if (!x) break; done.push(x); }
        if (!done.length) return null;
        tiers.length = 0; done.forEach(x => tiers.push(x));
        return { name: skText(b.name, 40) || '—', icon: skEmoji(b.icon), tiers };
    }).filter(Boolean);
    if (!branches.length) return null;
    branches.forEach((b, bi) => b.tiers.forEach((tier, ti) => tier.forEach((s, si) => { s.id = `b${bi}t${ti}s${si}`; })));
    return { branches };
}

export function myTree() {
    const all = rt.settings.skillTrees && typeof rt.settings.skillTrees === 'object' ? rt.settings.skillTrees : (rt.settings.skillTrees = {});
    const t0 = all[skPersonaKey()];
    if (!t0) return null;
    if (!t0.__ok) {
        const n = normalizeTree(t0, 6);
        if (!n) { delete all[skPersonaKey()]; return null; }
        Object.defineProperty(n, '__ok', { value: true, enumerable: false });
        n.name = skText(t0.name, 80); n.at = Number(t0.at) || Date.now(); n.cls = skText(t0.cls, 80);
        all[skPersonaKey()] = n;
        return n;
    }
    return t0;
}

export function skillById(id) {
    const tr = myTree();
    if (!tr) return null;
    for (const b of tr.branches) for (const tier of b.tiers) for (const s of tier) if (s.id === id) return s;
    return null;
}

export function skState() {
    if (!rt.state) return null;
    const s = rt.state.skills && typeof rt.state.skills === 'object' && !Array.isArray(rt.state.skills) ? rt.state.skills : (rt.state.skills = {});
    if (!Array.isArray(s.taken)) s.taken = [];
    if (!Array.isArray(s.bar)) s.bar = [];
    if (!s.cd || typeof s.cd !== 'object' || Array.isArray(s.cd)) s.cd = {};
    if (!Array.isArray(s.pending)) s.pending = [];
    s.taken = s.taken.filter(x => typeof x === 'string' && /^b\dt\ds\d$/.test(x)).slice(0, 18);
    s.bar = s.bar.filter(x => s.taken.includes(x)).slice(0, SKILL_BAR_MAX);
    s.pending = s.pending.filter(x => typeof x === 'string').slice(-4);
    s.bonus = skNum(s.bonus, 0, 999, 0);
    s.comboCd = skNum(s.comboCd, 0, 99, 0);
    Object.keys(s.cd).forEach(k => { if (!/^b\dt\ds\d$/.test(k) || !(Number(s.cd[k]) > 0)) delete s.cd[k]; });
    return s;
}

export function skPoints() {
    const s = skState();
    if (!s) return 0;
    const lvl = rt.settings.levelEnabled ? Math.max(1, Number(rt.state.level) || 1) : 1;
    return Math.max(0, 1 + (lvl - 1) + s.bonus - s.taken.length);
}

export function skStatus(id) {
    const s = skState();
    if (!s) return 'locked';
    if (s.taken.includes(id)) return 'taken';
    const m = /^b(\d)t(\d)s(\d)$/.exec(id);
    if (!m) return 'locked';
    const [, b, t1, k] = m.map(Number);
    if (s.taken.includes(`b${b}t${t1}s${1 - k}`)) return 'sealed';
    if (t1 > 0 && !s.taken.some(x => x === `b${b}t${t1 - 1}s0` || x === `b${b}t${t1 - 1}s1`)) return 'locked';
    return skPoints() > 0 ? 'open' : 'nopoints';
}

export function takeSkill(id) {
    syncChat();
    if (skStatus(id) !== 'open') return false;
    const s = skState();
    s.taken.push(id);
    if (s.bar.length < SKILL_BAR_MAX) s.bar.push(id);
    saveState(); hooks.renderSkillBar?.(); hooks.renderTreeWin?.(id);
    return true;
}

export function skTrialRunning() {
    try { const m = window.RPG && window.RPG.map; return !!(m && typeof m.trialActive === 'function' && m.trialActive()); } catch (e) { return false; }
}

export function skActiveNow() {
    return skillsOn() && (!rt.settings.skillsOnlyTrials || skTrialRunning());
}

export function skCostText(c) {
    const out = [];
    if (c.mana) out.push(`${c.mana} mana`);
    if (c.hp) out.push(`${c.hp} health`);
    if (c.fatigue) out.push(`${c.fatigue} fatigue`);
    if (c.hunger) out.push(`${c.hunger} hunger`);
    return out.length ? out.join(', ') : 'nothing';
}

export function skEff(c) {
    const e = { mana: 0, hp: c.hp || 0, fatigue: 0, hunger: 0 };
    if (rt.settings.manaEnabled) e.mana = c.mana || 0;
    else if (rt.settings.fatigueEnabled) e.fatigue += c.mana || 0;
    if (rt.settings.fatigueEnabled) e.fatigue += c.fatigue || 0;
    if (rt.settings.hungerEnabled) e.hunger = c.hunger || 0;
    e.fatigue = Math.min(100, e.fatigue);
    return e;
}

export function skCostLabel(c0) {
    const c = skEff(c0);
    const out = [];
    if (c.mana) out.push(`🔮${c.mana}`);
    if (c.hp) out.push(`🩸${c.hp}`);
    if (c.fatigue) out.push(`💤${c.fatigue}`);
    if (c.hunger) out.push(`🍖${c.hunger}`);
    return out.join(' ');
}

export function skFill(tpl, vars) {
    let s = String(tpl);
    for (const k in vars) s = s.split('{' + k + '}').join(String(vars[k]));
    return s;
}

export function skPower(sk) {
    return sk.effect.power * 6 + Math.floor((rt.settings.levelEnabled ? rt.state.level : 1) / 2);
}

export function skApplyEffect(sk, mult) {
    const p = Math.round(skPower(sk) * (mult || 1));
    const k = sk.effect.kind;
    if (k === 'damage' && rt.state.enemies.length) {
        const e = rt.state.enemies.reduce((a, b) => (a.hp <= b.hp ? a : b));
        e.hp = Math.max(0, e.hp - p);
        if (e.hp <= 0) { gainKillXp(e); rt.state.enemies = rt.state.enemies.filter(x => x.id !== e.id); return t('sk_fx_down', { name: e.name }); }
        return t('sk_fx_hit', { name: e.name, n: p });
    }
    if (k === 'heal') { rt.state.hp = Math.min(rt.state.maxHp, rt.state.hp + p); return t('sk_fx_heal', { n: p }); }
    if (k === 'shield' || k === 'summon') {
        addBuff({ name: sk.name, effect: sk.desc, kind: 'buff', duration: Math.max(2, sk.effect.power + 1) });
        return t('sk_fx_buff', { name: sk.name });
    }
    return '';
}

export function skPay(c0) {
    const c = skEff(c0);
    if (c.mana && rt.settings.manaEnabled && (Number(rt.state.mana) || 0) < c.mana) return t('sk_no_mana');
    if (c.fatigue && rt.settings.fatigueEnabled && (Number(rt.state.fatigue) || 0) + c.fatigue > 100) return t('sk_too_tired');
    if (c.mana && rt.settings.manaEnabled) rt.state.mana = Math.max(0, rt.state.mana - c.mana);
    if (c.fatigue && rt.settings.fatigueEnabled) rt.state.fatigue = Math.min(100, (rt.state.fatigue || 0) + c.fatigue);
    if (c.hunger && rt.settings.hungerEnabled) rt.state.hunger = Math.max(0, (rt.state.hunger || 0) - c.hunger);
    if (c.hp) { rt.state.hp = rt.state.hp - c.hp; clampHp(); }
    return '';
}

export function skToBox(text) {
    try {
        const box = document.getElementById('send_textarea');
        if (!box) return;
        const cur = String(box.value || '').replace(/\s+$/, '');
        box.value = cur ? cur + '\n' + text : text;
        box.dispatchEvent(new Event('input', { bubbles: true }));
        box.focus();
        try { box.setSelectionRange(box.value.length, box.value.length); } catch (e) { }
    } catch (e) { }
}

export function useSkill(id, opts) {
    syncChat();
    if (!rt.state || !skActiveNow()) { toastr.info(t(rt.settings.skillsOnlyTrials ? 'sk_only_trials' : 'sk_off')); return; }
    const s = skState();
    const sk = skillById(id);
    if (!sk || !s.taken.includes(id)) return;
    if (s.cd[id] > 0) { toastr.info(t('sk_cooldown', { n: s.cd[id] })); return false; }
    const err = skPay(sk.cost);
    if (err) { toastr.warning(err); return false; }
    if (sk.side) addBuff({ name: sk.side.name, effect: '', kind: 'debuff', duration: sk.side.turns });
    const onOther = !!(opts && opts.target);
    const fx = onOther ? t('sk_fx_on', { name: opts.target }) : skApplyEffect(sk, 1);
    if (onOther) { try { window.dispatchEvent(new CustomEvent('rpg:vitals-skill', { detail: { target: opts.target, kind: sk.effect.kind, amount: skPower(sk) } })); } catch (e) { } }
    if (sk.cooldown) s.cd[id] = sk.cooldown;
    s.queued = (Array.isArray(s.queued) ? s.queued : []).concat(id).slice(-4);
    const line = skFill(String(rt.settings.skillUseLine || '').trim() ? rt.settings.skillUseLine : SKILL_USE_DEFAULT, {
        NAME: playerName(), SKILL: sk.name, DESC: sk.desc || sk.name, COST: skCostText(skEff(sk.cost)),
        SIDE: sk.side ? ` Side effect: ${sk.side.name} for ${sk.side.turns} turns.` : ''
    });
    s.pending.push(line);
    saveState(); hooks.renderPanel?.(); hooks.buildInjection?.(); hooks.renderSkillBar?.();
    try { window.dispatchEvent(new CustomEvent('rpg:vitals-enemies', { detail: { skill: true } })); } catch (e) { }
    if (!(opts && opts.quiet)) skToBox(onOther
        ? t('sk_box_on', { name: playerName(), skill: sk.name, target: opts.target, desc: sk.desc || '' }).replace(/:\s*\*$/, '.*')
        : t('sk_box_use', { name: playerName(), skill: sk.name, desc: sk.desc || '' }).replace(/:\s*\*$/, '.*'));
    toastr.success(`${sk.name}${fx ? ' — ' + fx : ''}${opts && opts.quiet ? '' : '. ' + t('sk_next_reply')}`, t('sk_used'));
    return true;
}

export function skPartners() {
    const out = [];
    try {
        const m = window.RPG && window.RPG.map;
        if (m && typeof m.companions === 'function') (m.companions() || []).forEach(n => { if (n && !out.includes(n)) out.push(String(n)); });
    } catch (e) { }
    if (!out.length) {
        const ctx = getContext();
        if (ctx.groupId && Array.isArray(ctx.groups)) {
            const g = ctx.groups.find(x => x && x.id === ctx.groupId);
            (g && g.members || []).forEach(av => { const ch = (ctx.characters || []).find(c => c.avatar === av); if (ch && !out.includes(ch.name)) out.push(ch.name); });
        } else if (ctx.name2) out.push(ctx.name2);
    }
    return out.slice(0, 6);
}

export function skTrust(name) {
    try {
        const b = window.RPG && window.RPG.bonds;
        if (b && typeof b.trust === 'function') { const v = b.trust(name); if (Number.isFinite(v)) return Math.max(0, Math.min(100, v)); }
    } catch (e) { }
    return null;
}

export function useCombo(partner, id) {
    syncChat();
    if (!rt.state || !skActiveNow()) { toastr.info(t(rt.settings.skillsOnlyTrials ? 'sk_only_trials' : 'sk_off')); return; }
    const s = skState();
    const sk = skillById(id);
    if (!sk || !s.taken.includes(id) || !partner) return;
    if (s.comboCd > 0) { toastr.info(t('sk_cooldown', { n: s.comboCd })); return; }
    const err = skPay(sk.cost);
    if (err) { toastr.warning(err); return; }
    const trust = skTrust(partner);
    const chance = trust == null ? 50 : Math.max(10, Math.min(95, trust));
    const roll = Math.floor(Math.random() * 100) + 1;
    const hit = roll <= chance;
    const fx = hit ? skApplyEffect(sk, 2) : '';
    s.comboCd = 5;
    s.comboQueued = true;
    const line = skFill(String(rt.settings.skillComboLine || '').trim() ? rt.settings.skillComboLine : SKILL_COMBO_DEFAULT, {
        NAME: playerName(), PARTNER: partner, SKILL: sk.name, RESULT: hit ? SKILL_COMBO_OK : SKILL_COMBO_FAIL
    });
    s.pending.push(line);
    saveState(); hooks.renderPanel?.(); hooks.buildInjection?.(); hooks.renderSkillBar?.();
    try { window.dispatchEvent(new CustomEvent('rpg:vitals-enemies', { detail: { skill: true } })); } catch (e) { }
    skToBox(t('sk_box_combo', { name: playerName(), partner, skill: sk.name }));
    const msg = t(hit ? 'sk_combo_ok' : 'sk_combo_fail', { name: partner, roll, chance });
    (hit ? toastr.success : toastr.warning)(`${msg}${fx ? ' — ' + fx : ''}`, sk.name);
}

export function skillTick() {
    const s = rt.state && rt.state.skills ? skState() : null;
    if (!s) return;
    Object.keys(s.cd).forEach(k => { s.cd[k] = s.cd[k] - 1; if (s.cd[k] <= 0) delete s.cd[k]; });
    if (s.comboCd > 0) s.comboCd--;
    s.pending = [];
    s.queued = [];
    s.comboQueued = false;
}

export function skillInjection() {
    let text = '';
    const s = skillsOn() && rt.state && rt.state.skills ? skState() : null;
    if (s && s.pending.length) text = '\n' + s.pending.join('\n') + '\n';
    try { setExtensionPrompt(PROMPT_KEY_SKILL, text, 1, skNum(rt.settings.skillDepth, 0, 50, 2), false, extension_prompt_roles.SYSTEM); } catch (e) { }
}

export function skClassBox() {
    const all = rt.settings.skillClasses && typeof rt.settings.skillClasses === 'object' && !Array.isArray(rt.settings.skillClasses) ? rt.settings.skillClasses : (rt.settings.skillClasses = {});
    const k = skPersonaKey();
    const b = all[k] && typeof all[k] === 'object' ? all[k] : (all[k] = {});
    b.list = (Array.isArray(b.list) ? b.list : []).map(x => x && typeof x === 'object' ? { name: skText(x.name, 60), desc: skText(x.desc, 200), icon: x.icon ? skEmoji(x.icon) : '' } : null).filter(x => x && x.name).slice(0, 8);
    b.chosen = b.chosen && typeof b.chosen === 'object' && skText(b.chosen.name, 60) ? { name: skText(b.chosen.name, 60), desc: skText(b.chosen.desc, 200) } : null;
    return b;
}

export function skChosen() { return skClassBox().chosen; }

export async function skWorldLore() {
    const ctx = getContext();
    if (typeof ctx.loadWorldInfo !== 'function') return '';
    const names = new Set();
    const addCh = ch => { const w = ch && ch.data && ch.data.extensions && ch.data.extensions.world; if (w) names.add(String(w)); };
    if (ctx.groupId && Array.isArray(ctx.groups)) {
        const g = ctx.groups.find(x => x && x.id === ctx.groupId);
        (g && g.members || []).forEach(av => addCh((ctx.characters || []).find(c => c.avatar === av)));
    } else if (ctx.characterId !== undefined && ctx.characters) addCh(ctx.characters[ctx.characterId]);
    try { const cw = ctx.chatMetadata && ctx.chatMetadata.world_info; if (cw) names.add(String(cw)); } catch (e) { }
    try { (Array.isArray(selected_world_info) ? selected_world_info : []).forEach(n => n && names.add(String(n))); } catch (e) { }
    const out = [];
    let left = 12000;
    for (const n of names) {
        if (left <= 0) break;
        let data = null;
        try { data = await ctx.loadWorldInfo(n); } catch (e) { data = null; }
        const entries = data && data.entries && typeof data.entries === 'object' ? Object.values(data.entries) : [];
        for (const e of entries) {
            if (!e || e.disable || !String(e.content || '').trim()) continue;
            const title = String(e.comment || (Array.isArray(e.key) ? e.key[0] : '') || '').trim();
            const line = `${title ? title + ': ' : ''}${String(e.content).replace(/\s+/g, ' ').trim()}`.slice(0, 1500);
            out.push(line); left -= line.length;
            if (left <= 0) break;
        }
    }
    return out.length ? `The world (from the lorebook):\n${out.join('\n').slice(0, 12000)}` : '';
}

export function skWorldCard() {
    try {
        const ctx = getContext();
        const pick = ch => ch ? [ch.description, ch.scenario].filter(Boolean).join('\n') : '';
        let text = '';
        if (ctx.groupId && Array.isArray(ctx.groups)) {
            const g = ctx.groups.find(x => x && x.id === ctx.groupId);
            text = (g && g.members || []).map(av => (ctx.characters || []).find(c => c.avatar === av)).filter(Boolean).map(ch => `${ch.name}: ${pick(ch)}`).join('\n\n');
        } else if (ctx.characterId !== undefined && ctx.characters && ctx.characters[ctx.characterId]) text = pick(ctx.characters[ctx.characterId]);
        text = String(text || '').trim();
        return text ? `The world (from the character card):\n${text.slice(0, 12000)}` : '';
    } catch (e) { return ''; }
}

export async function skWorld() {
    const parts = [];
    if (rt.settings.skillScanCard) { const c = skWorldCard(); if (c) parts.push(c); }
    if (rt.settings.skillScanLore) { try { const l = await skWorldLore(); if (l) parts.push(l); } catch (e) { console.warn('[RPG Vitals] lorebook', e); } }
    return parts.join('\n\n');
}

export function skSource() {
    let desc = '';
    try { desc = String((power_user && power_user.persona_description) || '').trim(); } catch (e) { desc = ''; }
    if (desc) return `Who they are:\n${desc.slice(0, 20000)}`;
    try {
        const d = window.RPG && window.RPG.diary;
        const sum = d && d.available && d.isEnabled && d.isEnabled() && d.getSummary ? String(d.getSummary() || '').trim() : '';
        if (sum) return `What the story knows of them:\n${sum.slice(0, 20000)}`;
    } catch (e) { }
    const chat = getContext().chat || [];
    const tail = chat.slice(-6).filter(m => m && !m.is_system).map(m => `${m.name}: ${String(m.mes || '').replace(/\s+/g, ' ').slice(0, 800)}`).join('\n');
    return `Little is written about them; draw on the latest messages:\n${tail || '—'}`;
}

export async function suggestClasses() {
    if (rt.classBusy) return;
    if (!apiKey()) { toastr.error(t('sk_no_key')); return; }
    const key = skPersonaKey();
    rt.classBusy = true; hooks.renderTreeWin?.();
    try {
        const sys = skFill(String(rt.settings.skillClassPrompt || '').trim() ? rt.settings.skillClassPrompt : SKILL_CLASS_DEFAULT, {
            NAME: playerName(), SOURCE: skSource(), WORLD: await skWorld(), N: 6, LANG: `Write the names and descriptions in ${genLang()}.`
        }).replace(/\n{3,}/g, '\n\n');
        let list = null;
        for (let i = 0; i < 2 && !list; i++) {
            const raw = await callAI(sys, i ? 'Suggest the classes. Reply with the JSON object only.' : 'Suggest the classes.', { maxTokens: 1500, lenient: true, once: true });
            const arr = Array.isArray(raw) ? raw : (raw && (raw.classes || raw.class_list));
            if (Array.isArray(arr)) list = arr.map(x => typeof x === 'string' ? { name: skText(x, 60), desc: '', icon: '' } : { name: skText(x && x.name, 60), desc: skText(x && (x.desc || x.description), 200), icon: x && x.icon ? skEmoji(x.icon) : '' }).filter(x => x.name).slice(0, 8);
            if (list && !list.length) list = null;
        }
        if (skPersonaKey() !== key) return;
        if (!list) { toastr.error(t('sk_class_fail')); return; }
        const b = skClassBox(); b.list = list; rt.skClassFresh = true; saveSettings();
    } catch (e) {
        console.warn('[RPG Vitals] classes', e);
        toastr.error(t('sk_class_fail'));
    } finally { rt.classBusy = false; hooks.renderTreeWin?.(); }
}

export async function makeTree() {
    if (rt.treeBusy) return;
    if (!apiKey()) { toastr.error(t('sk_no_key')); return; }
    const key = skPersonaKey();
    rt.treeBusy = true;
    const btn = document.querySelector('#rpg-sk-win .rpg-sk-main[data-make]');
    if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${escapeHtml(t('sk_making'))}`; }
    let why = '';
    try {
        const n = skNum(rt.settings.skillBranches, 2, 6, 2);
        const sys = skFill(String(rt.settings.skillPrompt || '').trim() ? rt.settings.skillPrompt : SKILL_TREE_DEFAULT, {
            NAME: playerName(), SOURCE: skSource(), BRANCHES: n, LANG: `Write the names and descriptions in ${genLang()}.`, WORLD: await skWorld(),
            CLASS: rt.settings.skillClassesOn && skChosen() ? `Class chosen by the player: ${skChosen().name}${skChosen().desc ? ' (' + skChosen().desc + ')' : ''}. Build every branch around this class.` : ''
        }).replace(/\n{3,}/g, '\n\n');
        let tree = null, part = null, partO = null;
        const full = x => x.branches.length >= n && x.branches.every(b => b.tiers.length >= 3);
        const count = x => x ? x.branches.reduce((a, b) => a + b.tiers.length * 2, 0) : 0;
        for (let i = 0; i < 2 && !tree; i++) {
            const o = { maxTokens: 2000 * n, lenient: true, once: true };
            let raw = null;
            try { raw = await callAI(sys, i ? 'Write the skill tree. Reply with the JSON object only.' : 'Write the skill tree.', o); }
            catch (e) {
                why = String(e && e.message || e).slice(0, 120);
                if (/HTTP 4\d\d/.test(why) && i === 0) { try { const o2 = { lenient: true, once: true }; raw = await callAI(sys, 'Write the skill tree.', o2); o.raw = o2.raw; why = ''; } catch (e2) { why = String(e2 && e2.message || e2).slice(0, 120); } }
                if (!raw) break;
            }
            tree = normalizeTree(raw, n);
            if (!tree) { why = (o.raw ? t('sk_fail_shape') : t('sk_fail_empty')) + skStopWhy(o); console.warn('[RPG Vitals] the tree answer could not be read:', { finish: o.finish, usage: o.usage, answer: String(o.raw || '').slice(0, 20000) }); }
            else if (!full(tree)) {
                console.warn('[RPG Vitals] the tree came back unfinished:', { skills: count(tree), of: n * 6, finish: o.finish, usage: o.usage, answer: String(o.raw || '').slice(0, 12000) });
                if (count(tree) > count(part)) { part = tree; partO = o; }
                tree = null;
            }
        }
        let partial = false;
        if (!tree && part) { tree = part; partial = true; toastr.warning(t('sk_part', { n: count(part), all: n * 6, why: skStopWhy(partO) }), '', { timeOut: 12000 }); }
        if (!tree) { toastr.error(`${t('sk_make_fail')}${why ? ' — ' + why : ''}`); return; }
        if (skPersonaKey() !== key) return;
        tree.name = playerName(); tree.at = Date.now(); tree.cls = rt.settings.skillClassesOn && skChosen() ? skChosen().name : '';
        Object.defineProperty(tree, '__ok', { value: true, enumerable: false });
        rt.settings.skillTrees[key] = tree;
        saveSettings();
        syncChat();
        const s = skState(); if (s) { s.taken = []; s.bar = []; s.cd = {}; saveState(); }
        rt.treeChoosing = false;
        if (!partial) toastr.success(t('sk_made'));
    } catch (e) {
        console.warn('[RPG Vitals] tree', e);
        toastr.error(`${t('sk_make_fail')} — ${String(e && e.message || e).slice(0, 120)}`);
    } finally {
        rt.treeBusy = false;
        hooks.renderTreeWin?.(); hooks.renderSkillBar?.();
    }
}

export function skTreeFull(tree, s) {
    return !!(tree && s && tree.branches.every((b, bi) => b.tiers.every((tier, ti) => s.taken.some(id => id.startsWith(`b${bi}t${ti}s`)))));
}

export function canGrowBranch() {
    const tree = myTree(), s = rt.state ? skState() : null;
    return !!(tree && s && tree.branches.length < SKILL_BRANCHES_MAX && skTreeFull(tree, s) && skPoints() >= SKILL_GROW_COST);
}

export async function growBranch() {
    if (rt.treeBusy || !canGrowBranch()) return;
    if (!apiKey()) { toastr.error(t('sk_no_key')); return; }
    const key = skPersonaKey(), tree = myTree();
    rt.treeBusy = true;
    const btn = document.querySelector('#rpg-sk-win [data-grow]');
    if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${escapeHtml(t('sk_growing'))}`; }
    let why = '';
    try {
        const sys = (skFill(String(rt.settings.skillPrompt || '').trim() ? rt.settings.skillPrompt : SKILL_TREE_DEFAULT, {
            NAME: playerName(), SOURCE: skSource(), BRANCHES: 1, LANG: `Write the names and descriptions in ${genLang()}.`, WORLD: await skWorld(),
            CLASS: rt.settings.skillClassesOn && skChosen() ? `Class chosen by the player: ${skChosen().name}${skChosen().desc ? ' (' + skChosen().desc + ')' : ''}. Build every branch around this class.` : ''
        }) + '\n' + SKILL_BRANCH_MORE.replace('{HAVE}', tree.branches.map(b => b.name).join(', '))).replace(/\n{3,}/g, '\n\n');
        let branch = null;
        for (let i = 0; i < 2 && !branch; i++) {
            const o = { maxTokens: 2000, lenient: true, once: true };
            let raw = null;
            try { raw = await callAI(sys, i ? 'Write the new branch. Reply with the JSON object only.' : 'Write the new branch.', o); }
            catch (e) {
                why = String(e && e.message || e).slice(0, 120);
                if (/HTTP 4\d\d/.test(why) && i === 0) { try { const o2 = { lenient: true, once: true }; raw = await callAI(sys, 'Write the new branch.', o2); o.raw = o2.raw; why = ''; } catch (e2) { why = String(e2 && e2.message || e2).slice(0, 120); } }
                if (!raw) break;
            }
            const got = normalizeTree(raw, 1);
            const b = got && got.branches[0];
            const same = x => String(x || '').trim().toLowerCase();
            const dup = b && tree.branches.some(x => same(x.name) === same(b.name));
            if (b && b.tiers.length >= 3 && dup && i === 0) { console.warn('[RPG Vitals] the new branch repeats one the tree has:', b.name); continue; }
            if (b && b.tiers.length >= 3) {
                if (dup) { let k = 2; while (tree.branches.some(x => same(x.name) === same(`${b.name} ${['', '', 'II', 'III', 'IV', 'V', 'VI', 'VII'][k] || k}`))) k++; b.name = `${b.name} ${['', '', 'II', 'III', 'IV', 'V', 'VI', 'VII'][k] || k}`; }
                branch = b;
            }
            else { why = (o.raw ? t('sk_fail_shape') : t('sk_fail_empty')) + skStopWhy(o); console.warn('[RPG Vitals] the new branch could not be read:', { finish: o.finish, usage: o.usage, answer: String(o.raw || '').slice(0, 6000) }); }
        }
        if (!branch) { toastr.error(`${t('sk_grow_fail')}${why ? ' — ' + why : ''}`); return; }
        if (skPersonaKey() !== key || myTree() !== tree) return;
        tree.branches.push(branch);
        // Re-index the newly appended branch so its skill IDs match its actual branch index (not b0...)
        const newBi = tree.branches.length - 1;
        branch.tiers.forEach((tier, ti) => tier.forEach((s, si) => { s.id = `b${newBi}t${ti}s${si}`; }));
        saveSettings();
        toastr.success(branch.name, t('sk_grown'));
    } catch (e) {
        console.warn('[RPG Vitals] branch', e);
        toastr.error(`${t('sk_grow_fail')} — ${String(e && e.message || e).slice(0, 120)}`);
    } finally {
        rt.treeBusy = false;
        hooks.renderTreeWin?.(); hooks.renderSkillBar?.();
        hooks.treeZoom?.(0);
    }
}
