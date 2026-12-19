import { getContext } from '../../../extensions.js';
import { eventSource, event_types } from '../../../../script.js';
import {
    rt, combatHolds, setHooks, installToastrUnesc, loadSettings,
    pruneOldStates, freshState, loadState, saveState, syncChat
} from './state.js';
import {
    feed, heal, damage, setHp, addBuff, removeBuff, setMana, addMana,
    setFatigue, addFatigue, addXp, addEnemy, removeEnemy, combatScanOn
} from './vitals.js';
import { installCycleListeners } from './cycle.js';
import { angelCheckDeath, angelRender, angelClose } from './angel.js';
import {
    skillsOn, myTree, skillById, skState, skActiveNow, useSkill, skillTick, skillInjection
} from './skills.js';
import {
    renderSkillBar, closeComboPick, hideSkTip, openTreeWin, closeTreeWin, renderTreeWin, treeZoom, installSkillDocListeners
} from './skills-ui.js';
import { onBotMessage, onSwiped, onDeleted, onGenerationDone, onUserMessage, buildInjection } from './analyze.js';
import { renderButton, renderPanel } from './panel.js';
import { setupUI } from './settings.js';

installToastrUnesc();
installCycleListeners();
installSkillDocListeners();

setHooks({
    renderPanel,
    buildInjection,
    angelCheckDeath,
    angelRender,
    angelClose,
    renderSkillBar,
    renderTreeWin,
    closeTreeWin,
    openTreeWin,
    treeZoom,
    skillTick,
    skillInjection
});

jQuery(() => {
    loadSettings();
    pruneOldStates();
    setupUI();
    if (getContext().chatId) { loadState(); renderButton(); buildInjection(); renderSkillBar(); }

    eventSource.on(event_types.CHAT_CHANGED, (chatIdArg) => {
        rt.stateReady = false; rt.currentChatId = null; rt.pendingChatId = chatIdArg || null;
        rt.state = freshState();
        closeComboPick(); hideSkTip(); angelClose();
        setTimeout(() => {
            loadState(rt.pendingChatId || getContext().chatId);
            renderButton();
            rt._builtSig = null;
            renderPanel();
            buildInjection();
            renderSkillBar();
            if (document.getElementById('rpg-sk-win')) renderTreeWin();
        }, 100);
    });
    eventSource.on(event_types.MESSAGE_RECEIVED, (id) => onBotMessage(id));
    if (event_types.MESSAGE_SWIPED) eventSource.on(event_types.MESSAGE_SWIPED, (id) => onSwiped(id));
    if (event_types.MESSAGE_DELETED) eventSource.on(event_types.MESSAGE_DELETED, (len) => onDeleted(len));
    ['GENERATION_STOPPED', 'GENERATION_ENDED'].forEach(k => { if (event_types[k]) eventSource.on(event_types[k], () => onGenerationDone()); });
    if (event_types.MESSAGE_SENT) eventSource.on(event_types.MESSAGE_SENT, (id) => onUserMessage(id));
});

// ============================================================
// CROSS-EXTENSION BRIDGE — lets Vendors/Inventory/Map/Diary/etc. affect HP & effects.
// ============================================================
window.RPG = window.RPG || {};
window.RPG.vitals = {
    available: true,
    isEnabled: () => !!rt.settings.enabled,
    getHp: () => { syncChat(); return rt.state ? { hp: rt.state.hp, max: rt.state.maxHp } : null; },
    getEnemies: () => { syncChat(); return rt.state && Array.isArray(rt.state.enemies) ? rt.state.enemies.map(e => ({ id: e.id, name: String(e.name || ''), hp: Number(e.hp) || 0, max: Number(e.max) || 0 })) : []; },
    meters: () => ({ hunger: !!rt.settings.hungerEnabled, mana: !!rt.settings.manaEnabled, fatigue: !!rt.settings.fatigueEnabled }),
    getHunger: () => { syncChat(); return rt.state ? rt.state.hunger : null; },
    feed: (n) => { syncChat(); return rt.state ? feed(n) : 0; },
    heal: (n) => { syncChat(); if (rt.state) heal(n); },
    damage: (n) => { syncChat(); if (rt.state) damage(n); },
    setHp: (n, max) => { syncChat(); if (rt.state) setHp(n, max); },
    addBuff: (b) => { syncChat(); return rt.state ? addBuff(b) : null; },
    removeBuff: (key) => { syncChat(); if (rt.state) removeBuff(key); },
    listBuffs: () => { syncChat(); return rt.state ? rt.state.buffs.map(b => ({ name: b.name, effect: b.effect, kind: b.kind, duration: b.duration })) : []; },
    getMana: () => { syncChat(); return rt.state ? rt.state.mana : null; },
    setMana: (n) => { syncChat(); if (rt.state) setMana(n); },
    addMana: (n) => { syncChat(); if (rt.state) addMana(n); },
    getFatigue: () => { syncChat(); return rt.state ? rt.state.fatigue : null; },
    setFatigue: (n) => { syncChat(); if (rt.state) setFatigue(n); },
    addFatigue: (n) => { syncChat(); if (rt.state) addFatigue(n); },
    getLevel: () => { syncChat(); return rt.state ? rt.state.level : null; },
    addXp: (n) => { syncChat(); if (rt.state) addXp(n); },
    addEnemy: (name, hp, atk) => { syncChat(); if (!rt.state) return null; const e = addEnemy(String(name || '').slice(0, 80), hp, atk); return e ? e.id : null; },
    removeEnemy: (id) => { syncChat(); if (rt.state && id) removeEnemy(id); },
    holdCombatScan: (who, on) => { const k = String(who || 'other'); if (on) combatHolds.add(k); else combatHolds.delete(k); return combatScanOn(); },
    combatScanOn: () => combatScanOn(),
    skillsOn: () => skillsOn(),
    addSkillPoints: (n) => {
        syncChat();
        const s = rt.state ? skState() : null;
        if (!s) return 0;
        s.bonus = Math.min(999, s.bonus + Math.max(1, Math.min(3, Math.round(Number(n) || 1))));
        saveState(); renderSkillBar(); rt._builtSig = null; renderPanel();
        if (document.getElementById('rpg-sk-win')) renderTreeWin();
        return s.bonus;
    },
    skillsNow: () => {
        try {
            syncChat();
            const s = rt.state ? skState() : null;
            if (!s || !skActiveNow() || !myTree()) return [];
            return s.taken.filter(id => !(s.cd[id] > 0)).map(skillById).filter(Boolean).map(sk => ({ id: sk.id, name: sk.name, desc: sk.desc }));
        } catch (e) { return []; }
    },
    useSkill: (id) => { try { syncChat(); return useSkill(String(id || ''), { quiet: true }) === true; } catch (e) { return false; } },
    skillsRefresh: () => { try { syncChat(); renderSkillBar(); buildInjection(); if (document.getElementById('rpg-sk-win')) renderTreeWin(); } catch (e) { } },
    lastIntimacy: () => { syncChat(); return rt.state && rt.state.lastIntimacy ? Object.assign({}, rt.state.lastIntimacy) : null; },
    refresh: () => { loadState(getContext().chatId); rt._builtSig = null; renderPanel(); buildInjection(); }
};
