import { getContext } from '../../../extensions.js';
import { setExtensionPrompt, extension_prompt_roles } from '../../../../script.js';
import { PROMPT_KEY, PROMPT_KEY_STARVE, PROMPT_KEY_COMBAT, PROMPT_KEY_SKILL, EAT_RE, CARE_RE, XP_PER_REPLY_MAX } from './constants.js';
import { buildWhoseHurtSys, buildSelfCareSys, buildAnalyzeSys, buildCombatSys } from './prompts.js';
import {
    rt, hooks, escapeHtml, t, genLang, saveState, syncChat, ownsChat,
    bareState, mesKey, moveTo, dropKept, keepVariantResult
} from './state.js';
import { apiKey, callAI } from './api.js';
import {
    feed, setHunger, addXp, gainKillXp, addMana, addFatigue, heal, damage,
    similarEff, addBuff, removeBuff, combatScanOn, addEnemy, groupedEnemies, tickBuffs
} from './vitals.js';
import { playerCycleInfo, cycleTick, syncBabyEffect, endPlayerPregnancy } from './cycle.js';
import { skillInjection } from './skills.js';

export function mentionsEating(text) { return EAT_RE.test(String(text || '')); }
export function mentionsCare(text) { return CARE_RE.test(String(text || '')); }

export async function whoseHurt(text, who, others) {
    try {
        const sys = buildWhoseHurtSys(who, others);
        const r = await callAI(sys, String(text || '').slice(0, 1200), { rawText: true });
        const a = String((r && (r.answer ?? r.who ?? r.result)) ?? r ?? '').toLowerCase();
        if (/\bother\b/.test(a)) return 'other';
        if (/\bnone\b/.test(a)) return 'other';
        if (/\bplayer\b/.test(a)) return 'player';
        return 'player';
    } catch (e) {
        console.warn('[RPG Vitals] whose-hurt check failed, keeping the damage:', e);
        return 'player';
    }
}

export async function analyzeMessage(messageId, opts) {
    opts = opts || {};
    if (!rt.settings.enabled || !rt.settings.autoDetect || !apiKey() || !rt.state) return;
    const myChat = rt.currentChatId;
    const msg = getContext().chat[messageId];
    if (!msg || msg.is_system || !msg.mes) return;
    if (msg.is_user && !opts.selfReport) return;
    if (opts.selfReport) {
        const eats = rt.settings.hungerEnabled && mentionsEating(msg.mes);
        const cares = mentionsCare(msg.mes);
        if (!eats && !cares) return;
        if (rt.vitalsBusy !== false && rt.vitalsBusy === rt.turnEpoch) return;
        const myEpoch = rt.turnEpoch; rt.vitalsBusy = myEpoch;
        try {
            const whoS = getContext().name1 || 'the player';
            const sysS = buildSelfCareSys({
                whoS,
                hp: rt.state.hp,
                maxHp: rt.state.maxHp,
                hungerEnabled: !!rt.settings.hungerEnabled,
                manaEnabled: !!rt.settings.manaEnabled,
                fatigueEnabled: !!rt.settings.fatigueEnabled,
                lang: genLang()
            });
            const resS = await callAI(sysS, String(msg.mes).slice(0, 1500));
            if (!ownsChat(myChat) || myEpoch !== rt.turnEpoch) return;
            if (!resS) return;
            const notesS = [];
            const hd = parseInt(resS.hp_delta);
            if (hd > 0) { heal(Math.min(hd, 40)); notesS.push(`${t('hp')} +${Math.min(hd, 40)}`); }
            const sd = parseInt(resS.satiety_delta);
            if (rt.settings.hungerEnabled && sd > 0) { feed(sd); notesS.push(`${t('lbl_satiety')} +${sd}`); }
            const md = parseInt(resS.mana_delta);
            if (rt.settings.manaEnabled && md > 0) { addMana(md); notesS.push(`${t('lbl_mana')} +${md}`); }
            const fd = parseInt(resS.fatigue_delta);
            if (rt.settings.fatigueEnabled && fd < 0) { addFatigue(fd); notesS.push(`${t('lbl_fatigue')} ${fd}`); }
            for (const e of (Array.isArray(resS.add_effects) ? resS.add_effects : [])) if (e && e.name) { addBuff(e); notesS.push('+' + escapeHtml(e.name)); }
            if (notesS.length) toastr.info(t('auto_changed') + ' ' + notesS.join(', '));
        } catch (e) { /* silent */ } finally { if (rt.vitalsBusy === myEpoch) rt.vitalsBusy = false; }
        return;
    }
    if (rt.vitalsBusy !== false && rt.vitalsBusy === rt.turnEpoch) return;
    const myEpoch = rt.turnEpoch; rt.vitalsBusy = myEpoch;
    try {
        const effList = rt.state.buffs.map(b => b.name).join(', ') || 'none';
        const hungerInfo = rt.settings.hungerEnabled ? `, hunger ${rt.state.hunger}/100` : '';
        const manaInfo = rt.settings.manaEnabled ? `, mana ${rt.state.mana}/100` : '';
        const fatigueInfo = rt.settings.fatigueEnabled ? `, fatigue ${rt.state.fatigue}/100` : '';
        const lvlInfo = rt.settings.levelEnabled ? `, level ${rt.state.level}` : '';
        const who = getContext().name1 || 'the player';
        const partner = getContext().name2 || '';
        const askIntimacy = !!rt.settings.intimacyEnabled;
        const pregNow = (() => { try { const ci = playerCycleInfo(); return !!(ci && ci.preg); } catch (e) { return false; } })();

        const others = (() => {
            try {
                const ctx = getContext();
                const names = new Set();
                if (partner) names.add(partner);
                (ctx.chat || []).slice(-12).forEach(m => {
                    if (m && !m.is_user && !m.is_system && m.name && m.name !== who) names.add(m.name);
                });
                return [...names].slice(0, 8);
            } catch (e) { return partner ? [partner] : []; }
        })();

        const sys = buildAnalyzeSys({
            who, partner, others,
            hp: rt.state.hp, maxHp: rt.state.maxHp,
            hungerInfo, manaInfo, fatigueInfo, lvlInfo, effList,
            hungerEnabled: !!rt.settings.hungerEnabled,
            manaEnabled: !!rt.settings.manaEnabled,
            fatigueEnabled: !!rt.settings.fatigueEnabled,
            levelEnabled: !!rt.settings.levelEnabled,
            pregNow, askIntimacy, lang: genLang()
        });
        const res = await callAI(sys, String(msg.mes).slice(0, 2000));
        if (!ownsChat(myChat) || myEpoch !== rt.turnEpoch) return;
        if (!res) return;
        const notes = [];
        if (typeof res.hp_delta === 'number' && res.hp_delta !== 0) {
            let hpd = res.hp_delta;
            if (hpd < 0 && combatScanOn() && opts && opts.combatDmg > 0) hpd = 0;
            if (hpd < 0 && others.length) {
                const verdict = await whoseHurt(msg.mes, who, others);
                if (!ownsChat(myChat) || myEpoch !== rt.turnEpoch) return;
                if (verdict === 'other') {
                    console.log('[RPG Vitals] damage ignored: it belonged to ' + others.join('/'));
                    hpd = 0;
                }
            }
            if (hpd > 0) { heal(hpd); notes.push(`HP +${hpd}`); }
            else if (hpd < 0) { damage(-hpd); notes.push(`HP ${hpd}`); }
        }
        if (rt.settings.hungerEnabled && typeof res.satiety_delta === 'number' && res.satiety_delta !== 0) { setHunger(rt.state.hunger + res.satiety_delta); notes.push(`${t('lbl_satiety')} ${res.satiety_delta > 0 ? '+' : ''}${res.satiety_delta}`); }
        if (rt.settings.manaEnabled && typeof res.mana_delta === 'number' && res.mana_delta !== 0) { addMana(res.mana_delta); notes.push(`${t('mana_word')} ${res.mana_delta > 0 ? '+' : ''}${res.mana_delta}`); }
        if (rt.settings.fatigueEnabled && typeof res.fatigue_delta === 'number' && res.fatigue_delta !== 0) { addFatigue(res.fatigue_delta); notes.push(`${t('fatigue_word')} ${res.fatigue_delta > 0 ? '+' : ''}${res.fatigue_delta}`); }
        if (rt.settings.levelEnabled && typeof res.xp_delta === 'number' && res.xp_delta > 0) { const xp = Math.min(XP_PER_REPLY_MAX, Math.round(res.xp_delta)); addXp(xp); notes.push(`${t('xp')} +${xp}`); }
        const intim = askIntimacy ? String(res.intimacy || 'none').toLowerCase() : 'none';
        const intimNotes = [];
        for (const e of (Array.isArray(res.add_effects) ? res.add_effects : [])) {
            if (!e || !e.name) continue;
            const fromIntim = e.src === 'intimacy';
            if (fromIntim && (!askIntimacy || intim === 'none')) continue;
            if (fromIntim && rt.state.buffs.some(b => b.name.toLowerCase() === String(e.name).toLowerCase())) continue;
            addBuff(e);
            (fromIntim ? intimNotes : notes).push((e.kind === 'debuff' ? '−' : '+') + escapeHtml(e.name));
        }
        for (const nm of (Array.isArray(res.remove_effects) ? res.remove_effects : [])) {
            const b = rt.state.buffs.find(x => x.name === nm) || (rt.settings.stackEffects ? rt.state.buffs.find(x => !x.tag && similarEff(x.name, nm)) : null);
            if (b) removeBuff(b.id);
        }
        if (notes.length) toastr.info(t('auto_changed') + ' ' + notes.join(', '));
        if (pregNow && (res.pregnancy_ended === true || res.pregnancy_ended === 'true')) endPlayerPregnancy();
        if (askIntimacy && (intim === 'romantic' || intim === 'sex')) {
            const withWhom = String(res.intimacy_with || '').trim().slice(0, 60);
            if (intimNotes.length) toastr.info((withWhom ? t('intimacy_toast', { name: escapeHtml(withWhom) }) : t('intimacy_toast_anon')) + ' ' + intimNotes.join(', '));
            const detail = { level: intim, with: withWhom, messageId, chatId: myChat, at: Date.now(), protected: res.intimacy_protected === true || res.intimacy_protected === 'true' };
            rt.state.lastIntimacy = detail; saveState();
            try { window.dispatchEvent(new CustomEvent('rpg:intimacy', { detail })); } catch (e) { /* nobody listening */ }
        }
    } catch (e) { /* silent: don't disrupt chat on API errors */ } finally { if (rt.vitalsBusy === myEpoch) rt.vitalsBusy = false; }
}

export async function analyzeCombat(messageId) {
    if (!rt.settings.enabled || !combatScanOn() || !apiKey() || !rt.state) return 0;
    const myChat = rt.currentChatId;
    const myEpoch = rt.turnEpoch;
    const ctx = getContext();
    const msg = ctx.chat[messageId];
    if (!msg || msg.is_user || msg.is_system || !msg.mes) return 0;
    try {
        const n = Math.max(1, Math.min(10, rt.settings.combatScanMsgs || 4));
        const recent = (ctx.chat || []).slice(-n).filter(m => m && !m.is_system && m.mes)
            .map(m => `${m.is_user ? (ctx.name1 || 'User') : (m.name || 'Char')}: ${String(m.mes).slice(0, 600)}`).join('\n');
        const roster = rt.state.enemies.length ? rt.state.enemies.map(e => `${e.name} (${e.hp}/${e.max} HP)`).join(', ') : 'none';
        const who = ctx.name1 || 'the player';
        const partner = ctx.name2 || '';
        let atk = 0, def = 0;
        try {
            const eq = (window.RPG && window.RPG.equipment && window.RPG.equipment.available) ? window.RPG.equipment : null;
            if (eq && eq.isEnabled && eq.isEnabled()) { if (eq.attack) atk = eq.attack() || 0; if (eq.defense) def = eq.defense() || 0; }
        } catch (e) {}
        const sys = buildCombatSys({ who, partner, roster, atk, def, lang: genLang() });
        const res = await callAI(sys, recent);
        if (!ownsChat(myChat) || myEpoch !== rt.turnEpoch) return 0;
        if (!res) return 0;
        const notes = [];
        for (const e of (Array.isArray(res.new_enemies) ? res.new_enemies : [])) {
            if (e && e.name && !rt.state.enemies.some(x => x.name.toLowerCase() === String(e.name).toLowerCase())) {
                addEnemy(e.name, e.hp, e.atk); notes.push(t('c_appears', { name: escapeHtml(e.name) }));
            }
        }
        for (const h of (Array.isArray(res.hits_on_enemies) ? res.hits_on_enemies : [])) {
            if (!h || !h.name || !(h.dmg > 0)) continue;
            const e = rt.state.enemies.find(x => x.name.toLowerCase() === String(h.name).toLowerCase());
            if (!e) continue;
            e.hp = Math.max(0, e.hp - Math.round(h.dmg));
            if (e.hp <= 0) { gainKillXp(e); rt.state.enemies = rt.state.enemies.filter(x => x.id !== e.id); notes.push(t('c_down', { name: escapeHtml(e.name) })); }
            else notes.push(t('c_hit', { name: escapeHtml(e.name), n: Math.round(h.dmg) }));
        }
        for (const nm of (Array.isArray(res.fled) ? res.fled : [])) {
            const before = rt.state.enemies.length;
            rt.state.enemies = rt.state.enemies.filter(x => x.name.toLowerCase() !== String(nm).toLowerCase());
            if (rt.state.enemies.length < before) notes.push(t('c_fled', { name: escapeHtml(nm) }));
        }
        let dmgApplied = 0;
        if (typeof res.damage_to_player === 'number' && res.damage_to_player > 0) {
            dmgApplied = Math.round(res.damage_to_player);
            damage(dmgApplied);
        }
        saveState(); hooks.renderPanel?.(); buildInjection();
        try { window.dispatchEvent(new CustomEvent('rpg:vitals-enemies', { detail: { messageId } })); } catch (e) { }
        if (notes.length) toastr.info(t('combat_changed') + ' ' + notes.join(', '));
        return dmgApplied;
    } catch (e) { /* silent: never disrupt chat on API errors */ }
    return 0;
}

export function onBotMessage(id) {
    syncChat();
    const msg = getContext().chat[id];
    if (!msg || msg.is_user || msg.is_system || !rt.state) return;
    const key = mesKey(msg);
    if (rt.turnInFlight && rt.turnInFlight.id === id && rt.turnInFlight.key === key) return;
    const kept = msg.extra && msg.extra.rpg_vitals_after;
    rt.turnPending = false;
    if (rt.state.turn && rt.state.turn.id === id) {
        if (kept && kept.key === key) return;
        moveTo(rt.state.turn.before);
    } else {
        if (msg.rpg_vitals_done === true || (kept && kept.key === key)) return;
        if (rt.turnMsgRef && rt.turnMsgRef !== msg) dropKept(rt.turnMsgRef);
        rt.state.turn = { id, before: bareState(rt.state), applied: null };
        rt.turnMsgRef = msg;
    }
    msg.rpg_vitals_done = true;
    rt.turnInFlight = { id, key };
    const ep = rt.turnEpoch;
    tickBuffs(id);
    try { cycleTick(); } catch (e) { console.warn('[RPG Vitals] cycle', e); }
    try { syncBabyEffect(); } catch (e) { console.warn('[RPG Vitals] baby', e); }
    if (rt.state.turn) rt.state.turn.applied = bareState(rt.state);
    analyzeCombat(id).then(dmg => analyzeMessage(id, { combatDmg: dmg || 0 })).catch(() => analyzeMessage(id))
        .finally(() => {
            if (rt.turnInFlight && rt.turnInFlight.id === id && rt.turnInFlight.key === key) rt.turnInFlight = null;
            if (ep === rt.turnEpoch) keepVariantResult(id, key);
        });
}

export function onSwiped(id) {
    syncChat();
    const msg = getContext().chat[id];
    if (!msg || msg.is_user || msg.is_system || !rt.state || !rt.state.turn || rt.state.turn.id !== id) return;
    rt.turnInFlight = null;
    const kept = msg.extra && msg.extra.rpg_vitals_after;
    const generating = !Array.isArray(msg.swipes) || msg.swipe_id >= msg.swipes.length;
    if (!generating && kept && kept.key === mesKey(msg) && kept.state) { moveTo(kept.state); return; }
    moveTo(rt.state.turn.before);
    rt.turnPending = generating;
    if (!generating) onBotMessage(id);
}

export function onGenerationDone() {
    if (!rt.turnPending) return;
    rt.turnPending = false;
    if (!rt.state || !rt.state.turn) return;
    const msg = getContext().chat[rt.state.turn.id];
    const kept = msg && msg.extra && msg.extra.rpg_vitals_after;
    if (msg && msg === rt.turnMsgRef && kept && kept.state && kept.key === mesKey(msg)) moveTo(kept.state);
}

export function onDeleted(len) {
    if (!rt.state || !rt.state.turn || !ownsChat(rt.currentChatId)) return;
    const chat = getContext().chat || [];
    const at = rt.turnMsgRef ? chat.indexOf(rt.turnMsgRef) : -1;
    if (at >= 0) { rt.state.turn.id = at; saveState(); return; }
    if (!rt.turnMsgRef && !(typeof len === 'number' && len <= rt.state.turn.id)) return;
    moveTo(rt.state.turn.before);
    delete rt.state.turn; rt.turnInFlight = null; rt.turnMsgRef = null;
    saveState();
}

export function onUserMessage(id) {
    syncChat();
    const msg = getContext().chat[id];
    if (!msg || msg.rpg_vitals_self_done === true) return;
    if (msg) msg.rpg_vitals_self_done = true;
    analyzeMessage(id, { selfReport: true });
}

export function injPos() { return rt.settings.inChat ? 1 : 2; }

export function buildInjection() {
    if (!rt.settings.enabled || !rt.state || rt.settings.injectDepth < 0) {
        setExtensionPrompt(PROMPT_KEY, '', injPos(), 0, false, extension_prompt_roles.SYSTEM);
        setExtensionPrompt(PROMPT_KEY_STARVE, '', injPos(), 0, false, extension_prompt_roles.SYSTEM);
        setExtensionPrompt(PROMPT_KEY_COMBAT, '', injPos(), 0, false, extension_prompt_roles.SYSTEM);
        try { setExtensionPrompt(PROMPT_KEY_SKILL, '', 1, 0, false, extension_prompt_roles.SYSTEM); } catch (e) { }
        return;
    }
    try { skillInjection(); } catch (e) { console.warn('[RPG Vitals] skills line', e); }
    let parts = [t('inject_hp', { hp: rt.state.hp, max: rt.state.maxHp })];
    if (rt.settings.levelEnabled) parts.push(t('inject_level', { n: rt.state.level }));
    if (rt.state.buffs.length) {
        const list = rt.state.buffs.map(b => {
            const sign = b.kind === 'debuff' ? '−' : '+';
            const dur = b.duration == null ? '' : ` (${b.duration})`;
            return `${sign}${b.name}${b.count > 1 ? ' ×' + b.count : ''}${b.effect ? ': ' + b.effect : ''}${dur}`;
        }).join('; ');
        parts.push(`${t('inject_effects')}: ${list}`);
        parts.push(t('inject_effects_note'));
    }
    if (rt.settings.hungerEnabled && typeof rt.state.hunger === 'number') parts.push(t('inject_hunger', { h: rt.state.hunger }));
    if (rt.settings.manaEnabled && typeof rt.state.mana === 'number') parts.push(t('inject_mana', { m: rt.state.mana }));
    if (rt.settings.fatigueEnabled && typeof rt.state.fatigue === 'number') parts.push(t('inject_fatigue', { f: rt.state.fatigue }));
    setExtensionPrompt(PROMPT_KEY, `\n[${parts.join('. ')}.]\n`, injPos(), rt.settings.injectDepth, false, extension_prompt_roles.SYSTEM);
    const starving = rt.settings.hungerEnabled && rt.state.hunger === 0;
    setExtensionPrompt(PROMPT_KEY_STARVE, starving ? `\n[${t('inject_starving')}.]\n` : '', injPos(), 0, false, extension_prompt_roles.SYSTEM);

    let combatText = '';
    if (rt.settings.combatInject && Array.isArray(rt.state.enemies) && rt.state.enemies.length) {
        const list = groupedEnemies().map(g => `${g.label} ${g.hp}/${g.max}`).join(', ');
        let weapon = t('inj_unarmed');
        try {
            const eq = (window.RPG && window.RPG.equipment && window.RPG.equipment.available) ? window.RPG.equipment : null;
            if (eq && eq.isEnabled && eq.isEnabled() && typeof eq.attack === 'function') {
                const a = eq.attack() || 0;
                const w = (typeof eq.list === 'function') ? (eq.list().find(x => x.slot === 'weapon') || {}).item : null;
                if (a > 0 && w) weapon = t('inj_weaponed', { name: w.name, atk: a });
            }
        } catch (e) { /* equipment optional */ }
        const d = (typeof rt.settings.combatDepth === 'number') ? rt.settings.combatDepth : rt.settings.injectDepth;
        combatText = `\n[${t('inject_combat', { list, weapon })}.]\n`;
        setExtensionPrompt(PROMPT_KEY_COMBAT, combatText, injPos(), Math.max(0, d), false, extension_prompt_roles.SYSTEM);
    } else {
        setExtensionPrompt(PROMPT_KEY_COMBAT, '', injPos(), 0, false, extension_prompt_roles.SYSTEM);
    }
}
