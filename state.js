import { getContext, extension_settings } from '../../../extensions.js';
import { saveChatDebounced, saveSettingsDebounced } from '../../../../script.js';
import './suite-core.js';   // the suite's shared core: one seal for the floating buttons, the request queue, one "when and where"
import { MODULE_NAME, defaultSettings, STATE_TTL_MS } from './constants.js';
import { translate, translateArr } from './locales/i18n.js';

export const rt = {
    settings: {},
    state: null,
    vitalsBusy: false,    // false, or the turnEpoch of the analysis in flight — re-entrancy lock so auto-analyses can't stack/loop
    _builtSig: null,      // signature of the last full panel build — lets stat updates repaint in place (no flicker)
    turnEpoch: 0,         // bumped whenever the state is rewound; analyses of an older variant then drop their result
    turnInFlight: null,   // { id, key } of the variant being analysed now
    turnMsgRef: null,     // the chat message state.turn belongs to (by object, so deleting an EARLIER message is told apart)
    turnPending: false,   // a swipe asked for a new variant; if the generation stops, the old one's result comes back
    currentChatId: null,  // chat the in-memory `state` belongs to
    pendingChatId: null,  // id reported by CHAT_CHANGED, before the state is (re)loaded
    stateReady: false,    // false while switching chats; saving is blocked
    angelState: null,     // { data, idx, wrong, answered } while a trial is running
    angelDrawn: false,
    treeChoosing: false,  // the class screen is open over an existing tree ("grow anew")
    classBusy: false,
    skClassFresh: false,  // the tiles come in one by one only right after they arrive
    treeBusy: false,
    treeView: { z: 1, x: 0, y: 0 },
    treeSel: null
};

/* Another extension (the Map's trials) can ask for the combat scan while a fight lasts. It is held
   only in memory, per asker, and never touches the saved checkbox: when the last one lets go,
   the scan is back to what you set. */
export const combatHolds = new Set();

export const hooks = {};
export function setHooks(h) {
    Object.assign(hooks, h);
}

export function genId() {
    return Math.random().toString(36).substr(2, 9);
}

export function escapeHtml(x) {
    return String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function unesc(v) {
    return String(v ?? '')
        .replace(/&#0?39;/g, "'").replace(/&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&#x2F;/gi, '/')
        .replace(/&amp;/g, '&');   // last, or the ampersands of the others come back
}

export function installToastrUnesc() {
    if (!window.toastr || window.toastr.__vitUnesc) return;
    ['success', 'info', 'warning', 'error'].forEach(k => {
        const orig = toastr[k];
        if (typeof orig !== 'function') return;
        toastr[k] = function (msg, title, opts) {
            return orig.call(toastr, unesc(msg), title === undefined ? title : unesc(title), opts);
        };
    });
    window.toastr.__vitUnesc = true;
}

export function playerName() {
    try {
        const ctx = getContext();
        return ctx?.name1 || (typeof window !== 'undefined' && window.name1) || 'User';
    } catch (e) { return 'User'; }
}

export function t(key, vars) {
    return translate(rt.settings.language, key, vars, playerName());
}

export function tArr(key) {
    return translateArr(rt.settings.language, key);
}

export function genLang() {
    return rt.settings.language === 'ru' ? 'Russian' : 'English';
}

export function loadSettings() {
    if (!extension_settings[MODULE_NAME]) extension_settings[MODULE_NAME] = {};
    rt.settings = Object.assign({}, defaultSettings, extension_settings[MODULE_NAME]);
    if (!rt.settings.chatStates) rt.settings.chatStates = {};
    if (!rt.settings.chatStamps) rt.settings.chatStamps = {};
    // heal NaN/garbage that empty number inputs could have saved
    if (!Number.isFinite(rt.settings.injectDepth)) rt.settings.injectDepth = defaultSettings.injectDepth;
    if (rt.settings.combatDepth != null && !Number.isFinite(rt.settings.combatDepth)) rt.settings.combatDepth = defaultSettings.combatDepth;
    if (!Number.isFinite(rt.settings.defaultMaxHp)) rt.settings.defaultMaxHp = defaultSettings.defaultMaxHp;
    if (!rt.settings.skillTrees || typeof rt.settings.skillTrees !== 'object' || Array.isArray(rt.settings.skillTrees)) rt.settings.skillTrees = {};
    Object.keys(rt.settings.skillTrees).forEach(k => { if (k === '__proto__' || k === 'constructor' || k === 'prototype') delete rt.settings.skillTrees[k]; });
    rt.settings.skillDepth = Math.max(0, Math.min(50, Math.round(Number(rt.settings.skillDepth)))); if (!Number.isFinite(rt.settings.skillDepth)) rt.settings.skillDepth = 2;
    rt.settings.skillBranches = [2, 3, 4, 5, 6].includes(Number(rt.settings.skillBranches)) ? Number(rt.settings.skillBranches) : 2;
    ['skillClassesOn', 'skillScanCard', 'skillScanLore'].forEach(k => { if (typeof rt.settings[k] !== 'boolean') rt.settings[k] = true; });
    ['skillPrompt', 'skillUseLine', 'skillComboLine', 'skillClassPrompt'].forEach(k => { if (typeof rt.settings[k] !== 'string') rt.settings[k] = ''; });
    if (!rt.settings.skillClasses || typeof rt.settings.skillClasses !== 'object' || Array.isArray(rt.settings.skillClasses)) rt.settings.skillClasses = {};
    Object.keys(rt.settings.skillClasses).forEach(k => { if (k === '__proto__' || k === 'constructor' || k === 'prototype') delete rt.settings.skillClasses[k]; });
}

export function saveSettings() {
    extension_settings[MODULE_NAME] = rt.settings;
    if (typeof saveSettingsDebounced === 'function') saveSettingsDebounced();
}

export function pruneOldStates() {
    const now = Date.now();
    let changed = false;
    for (const id of Object.keys(rt.settings.chatStates)) {
        if (!rt.settings.chatStamps[id]) { rt.settings.chatStamps[id] = now; changed = true; continue; } // migrate
        if (now - rt.settings.chatStamps[id] > STATE_TTL_MS) {
            delete rt.settings.chatStates[id];
            delete rt.settings.chatStamps[id];
            changed = true;
        }
    }
    for (const id of Object.keys(rt.settings.chatStamps)) {
        if (!rt.settings.chatStates[id]) { delete rt.settings.chatStamps[id]; changed = true; }
    }
    if (changed) saveSettings();
}

export function freshState() {
    return { hp: rt.settings.defaultMaxHp || 100, maxHp: rt.settings.defaultMaxHp || 100, buffs: [], hunger: 100, hungerTick: 0, enemies: [], level: 1, xp: 0, mana: 100, fatigue: 0 };
}

export function cloneState(s) {
    try { return JSON.parse(JSON.stringify(s)); } catch (e) { return freshState(); }
}

export function normalizeState(s) {
    if (typeof s.angelUsed !== 'boolean') s.angelUsed = false;   // one trial per chat
    if (typeof s.hp !== 'number') s.hp = rt.settings.defaultMaxHp || 100;
    if (typeof s.maxHp !== 'number') s.maxHp = rt.settings.defaultMaxHp || 100;
    if (!Array.isArray(s.buffs)) s.buffs = [];
    if (typeof s.hunger !== 'number') s.hunger = 100;
    if (typeof s.hungerTick !== 'number') s.hungerTick = 0;
    if (!Array.isArray(s.enemies)) s.enemies = [];
    if (typeof s.level !== 'number') s.level = 1;
    if (typeof s.xp !== 'number') s.xp = 0;
    if (typeof s.mana !== 'number') s.mana = 100;
    if (typeof s.fatigue !== 'number') s.fatigue = 0;
    // Backfill missing ids (older checkpoints / hand-edited states).
    s.buffs = s.buffs.filter(b => b && typeof b === 'object' && b.name);
    s.buffs.forEach(b => { if (!b.id) b.id = genId(); });
    s.enemies = s.enemies.filter(e => e && typeof e === 'object' && e.name);
    s.enemies.forEach(e => { if (!e.id) e.id = genId(); });
    return s;
}

export function bareState(s) {
    const c = cloneState(s);
    delete c.turn;
    return c;
}

export function loadState(explicitId) {
    const chatId = explicitId || rt.pendingChatId || getContext().chatId;
    if (!chatId) { rt.currentChatId = null; rt.pendingChatId = null; rt.stateReady = false; rt.state = freshState(); return; }
    rt.currentChatId = chatId; rt.pendingChatId = null; rt.stateReady = true;
    rt.turnMsgRef = null; rt.turnInFlight = null;
    if (!rt.settings.chatStamps) rt.settings.chatStamps = {};
    rt.settings.chatStamps[chatId] = Date.now();   // touch: keeps this chat's state from being pruned

    if (rt.settings.chatStates[chatId]) {
        rt.state = normalizeState(rt.settings.chatStates[chatId]);
    } else {
        // Restore from the backup kept inside the chat (survives group conversion).
        const chat = getContext().chat;
        let restored = false;
        if (chat && chat.length > 1) {
            for (let i = chat.length - 1; i >= 0; i--) {
                const cp = chat[i].extra && chat[i].extra.rpg_vitals_checkpoint;
                if (cp && typeof cp === 'object') {
                    rt.state = normalizeState(cloneState(cp));   // copy: never share objects with the chat file
                    restored = true;
                    break;
                }
            }
        }
        if (!restored) rt.state = freshState();
        rt.settings.chatStates[chatId] = rt.state;
        if (restored) { saveSettings(); toastr.success(t('toast_restored')); }
    }
    if (rt.state.turn) {
        const m = (getContext().chat || [])[rt.state.turn.id];
        rt.turnMsgRef = m && !m.is_user && !m.is_system ? m : null;
    }
}

export function saveState() {
    if (!rt.stateReady || !rt.currentChatId) return;                 // mid-switch: do not write
    const ctx = getContext();
    if (ctx.chatId && ctx.chatId !== rt.currentChatId) return;       // state belongs to a chat we left
    rt.settings.chatStates[rt.currentChatId] = rt.state;
    if (!rt.settings.chatStamps) rt.settings.chatStamps = {};
    rt.settings.chatStamps[rt.currentChatId] = Date.now();
    saveSettings();

    // Backup inside the chat itself, as a copy. This is what survives a group conversion.
    try {
        const chat = ctx.chat;
        if (chat && chat.length > 0) {
            const lastMsg = chat[chat.length - 1];
            if (!lastMsg.extra) lastMsg.extra = {};
            lastMsg.extra.rpg_vitals_checkpoint = bareState(rt.state);
            saveChatDebounced();
        }
    } catch (e) { console.error('[Vitals] checkpoint save failed:', e); }
}

// Ensure the state for the active chat is loaded before it is touched.
export function syncChat() {
    const id = rt.pendingChatId || getContext().chatId;
    if (!id) return;
    if (!rt.stateReady || id !== rt.currentChatId) loadState(id);
}

// True while the loaded state still belongs to the active chat. Guards async work.
export function ownsChat(id) {
    return !!(rt.stateReady && id && rt.currentChatId === id && getContext().chatId === id);
}

export function clampHp() {
    rt.state.hp = Math.max(0, Math.min(rt.state.maxHp || 100, Math.round(rt.state.hp)));
    // Deferred a tick so the caller finishes saving and redrawing before the full-screen card appears.
    if (rt.state.hp <= 0 && !rt.angelState && typeof hooks.angelCheckDeath === 'function') {
        setTimeout(() => { try { hooks.angelCheckDeath?.(); } catch (e) { console.error('[RPG Vitals] angel:', e); } }, 0);
    }
}

export function clampHunger() {
    rt.state.hunger = Math.max(0, Math.min(100, Math.round(rt.state.hunger)));
}

export function clampMana() {
    rt.state.mana = Math.max(0, Math.min(100, Math.round(rt.state.mana)));
}

export function clampFatigue() {
    rt.state.fatigue = Math.max(0, Math.min(100, Math.round(rt.state.fatigue)));
}

export function mesKey(msg) {
    const m = String(msg && msg.mes || '');
    let h = 0; for (let i = 0; i < m.length; i++) h = (h * 31 + m.charCodeAt(i)) | 0;
    return `${typeof msg.swipe_id === 'number' ? msg.swipe_id : 0}:${m.length}:${h}`;
}

export function rebase(cur, from, to) {
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const copy = x => (x && typeof x === 'object') ? JSON.parse(JSON.stringify(x)) : x;
    if (same(from, to)) return cur;
    if (typeof cur === 'number' && typeof from === 'number' && typeof to === 'number') return cur + (to - from);
    const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
    const idOf = x => isObj(x) ? (x.id != null ? 'i:' + x.id : (x.name != null ? 'n:' + x.name : null)) : null;
    if (Array.isArray(cur) && Array.isArray(from) && Array.isArray(to) && [...from, ...to].every(x => idOf(x) != null)) {
        const F = new Map(from.map(x => [idOf(x), x])), T = new Map(to.map(x => [idOf(x), x]));
        let out = cur.filter(x => { const k = idOf(x); return !(k != null && F.has(k) && !T.has(k)); });
        out = out.map(x => { const k = idOf(x); return (k != null && F.has(k) && T.has(k)) ? rebase(x, F.get(k), T.get(k)) : x; });
        for (const [k, x] of T) if (!F.has(k) && !out.some(y => idOf(y) === k)) out.push(copy(x));
        return out;
    }
    if (isObj(cur) && isObj(from) && isObj(to)) {
        if (cur.id != null && from.id != null && cur.id !== from.id) return cur;
        const out = { ...cur };
        for (const k of new Set([...Object.keys(from), ...Object.keys(to)])) {
            if (!(k in to)) { delete out[k]; continue; }
            if (!(k in from) || !(k in cur)) { if (!(k in from) || !same(from[k], to[k])) out[k] = copy(to[k]); continue; }
            if (!same(from[k], to[k])) out[k] = rebase(cur[k], from[k], to[k]);
        }
        return out;
    }
    return copy(to);
}

export function clampVitals(s) {
    const c = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
    s.maxHp = Math.max(1, Number(s.maxHp) || 1);
    s.hp = c(s.hp, 0, s.maxHp); s.hunger = c(s.hunger, 0, 100); s.mana = c(s.mana, 0, 100); s.fatigue = c(s.fatigue, 0, 100);
    s.xp = Math.max(0, Number(s.xp) || 0); s.level = Math.max(1, Number(s.level) || 1);
    s.buffs = (s.buffs || []).filter(b => b && (b.duration == null || b.duration > 0));
    s.buffs.forEach(b => { if (b.count != null && b.count < 1) b.count = 1; });
    s.enemies = (s.enemies || []).filter(e => e && e.hp > 0);
    return s;
}

export function moveTo(target) {
    const turn = rt.state.turn;
    const from = turn && turn.applied ? turn.applied : bareState(rt.state);
    rt.state = clampVitals(normalizeState(rebase(bareState(rt.state), from, cloneState(target))));
    if (turn) { turn.applied = cloneState(target); rt.state.turn = turn; }
    if (rt.currentChatId) rt.settings.chatStates[rt.currentChatId] = rt.state;
    rt.turnEpoch++;
    saveState(); rt._builtSig = null; hooks.renderPanel?.(); hooks.buildInjection?.();
}

export function dropKept(msg) {
    if (msg.extra) delete msg.extra.rpg_vitals_after;
    if (Array.isArray(msg.swipe_info)) msg.swipe_info.forEach(si => { if (si && si.extra) delete si.extra.rpg_vitals_after; });
}

export function keepVariantResult(id, key) {
    const msg = getContext().chat[id];
    if (!msg || !rt.state || !rt.state.turn || rt.state.turn.id !== id || mesKey(msg) !== key) return;
    const after = { key, state: bareState(rt.state) };
    rt.state.turn.applied = cloneState(after.state);
    if (!msg.extra) msg.extra = {};
    msg.extra.rpg_vitals_after = after;
    const si = Array.isArray(msg.swipe_info) ? msg.swipe_info[msg.swipe_id] : null;
    if (si && typeof si === 'object') { if (!si.extra) si.extra = {}; si.extra.rpg_vitals_after = cloneState(after); }
    saveState();
}
