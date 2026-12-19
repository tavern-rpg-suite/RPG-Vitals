import { extension_settings } from '../../../extensions.js';
import { CONDOM_RE } from './constants.js';
import { rt, hooks, playerName, t, tArr, saveSettings, saveState, syncChat } from './state.js';
import { addBuff } from './vitals.js';

export function vd100() { return 1 + Math.floor(Math.random() * 100); }
export function personaKey() { return String(playerName() || 'User').trim().toLowerCase(); }

export function rollPlayerTraits() {
    const r = { fert: vd100(), len: vd100(), period: vd100(), pain: vd100() };
    return {
        fertile: r.fert > 12,
        len: 25 + Math.floor((r.len - 1) / 100 * 9),
        period: 3 + Math.floor((r.period - 1) / 100 * 5),
        pain: r.pain <= 20 ? 0 : r.pain <= 62 ? 1 : r.pain <= 88 ? 2 : 3,
        rolls: r, at: Date.now()
    };
}

export function playerTraits() {
    if (!rt.settings.playerTraits || typeof rt.settings.playerTraits !== 'object') rt.settings.playerTraits = {};
    const k = personaKey();
    if (!rt.settings.playerTraits[k]) { rt.settings.playerTraits[k] = rollPlayerTraits(); saveSettings(); }
    return rt.settings.playerTraits[k];
}

export function cycleOn() {
    return !!(rt.settings.enabled && rt.settings.playerSex === 'f' && rt.settings.playerCycle);
}

export function cycleState() {
    if (!rt.state) return null;
    if (!rt.state.cycle || typeof rt.state.cycle !== 'object') {
        const tr = playerTraits();
        rt.state.cycle = { day: 1, dateKey: '', tick: 0, start: 1 - Math.floor(Math.random() * tr.len), preg: null, turn: 0, lastIntim: -99 };
    }
    return rt.state.cycle;
}

export function pregSpeedNow() {
    try { const b = window.RPG && window.RPG.body; const v = b && b.available && b.pregSpeed ? +b.pregSpeed() : 1; return v === 7 || v === 30 ? v : 1; } catch (e) { return 1; }
}

export function pregDays(c) {
    const p = c.preg;
    if (!Number.isFinite(p.gd)) { p.gd = Math.max(0, c.day - p.day); p.gdDay = c.day; }
    if (!Number.isFinite(p.gdDay)) p.gdDay = c.day;
    if (c.day !== p.gdDay) { p.gd = Math.max(0, p.gd + (c.day - p.gdDay) * pregSpeedNow()); p.gdDay = c.day; }
    return p.gd;
}

export function nextDay(c) {
    c.day += 1;
    if (c.preg) pregDays(c);
}

export function playerCycleInfo() {
    if (!cycleOn()) return null;
    const tr = playerTraits(), c = cycleState();
    if (!c) return null;
    const len = Math.max(21, Math.min(40, tr.len || 28)), per = Math.max(2, Math.min(9, tr.period || 5));
    if (c.preg) {
        const expect = c.start + len * Math.max(1, Math.ceil((c.preg.day - c.start + 1) / len));
        const gd = pregDays(c);
        if (!Number.isFinite(c.preg.due)) c.preg.due = 266 + Math.round((vd100() - 50) / 5);
        const late = Math.max(0, Math.floor(gd - (expect - c.preg.day)));
        const weeks = Math.max(1, Math.floor(gd / 7) + 2);
        const trim = weeks <= 13 ? 1 : weeks <= 27 ? 2 : 3;
        return { preg: true, late, weeks, trim, gd, due: c.preg.due, term: gd >= c.preg.due, known: !rt.settings.playerHidePreg || late >= 14 || weeks >= 14, len, per };
    }
    const cd = ((((c.day - c.start) % len) + len) % len) + 1;
    const ovu = len - 14;
    let phase = 'follicular';
    if (cd <= per) phase = 'period';
    else if (cd >= ovu - 1 && cd <= ovu + 1) phase = 'ovulation';
    else if (cd >= len - 3) phase = 'pms';
    else if (cd > ovu + 1) phase = 'luteal';
    return { preg: false, cd, len, per, phase, ovu, fertile: cd >= ovu - 5 && cd <= ovu + 1, pain: tr.pain || 0 };
}

export function checkPlayerTerm() {
    const c = cycleState(); if (!c || !c.preg || c.preg.labor) return;
    const ci = playerCycleInfo(); if (!ci || !ci.preg || !ci.term) return;
    try {
        const b = window.RPG && window.RPG.body;
        if (b && b.available && b.labor && b.labor({ mother: playerName(), father: c.preg.father || (c.lastRoll && c.lastRoll.with) || '', weeks: ci.weeks })) {
            c.preg.labor = true; saveState();
        }
    } catch (e) { /* no Character tab */ }
}

export function syncBabyEffect() {
    if (!rt.state) return;
    let want = false;
    try { const b = window.RPG && window.RPG.body; want = !!(rt.settings.enabled && b && b.available && b.babyNights && b.babyNights(playerName())); } catch (e) { want = false; }
    const cur = rt.state.buffs.find(b => b.tag === 'baby');
    if (!!cur === want) return;
    if (cur) { rt.state.buffs = rt.state.buffs.filter(b => b.tag !== 'baby'); saveState(); hooks.renderPanel?.(); hooks.buildInjection?.(); }
    else addBuff({ name: t('eff_baby'), effect: t('eff_baby_d'), kind: 'debuff', tag: 'baby' });
}

export function syncCycleEffect() {
    if (!rt.state) return;
    const ci = playerCycleInfo();
    let want = null;
    if (ci) {
        if (ci.preg) {
            if (ci.known) want = { name: t('eff_preg'), effect: ci.term ? t('eff_preg_term', { w: ci.weeks }) : ci.weeks >= 5 ? t('eff_preg_t' + ci.trim, { w: ci.weeks }) : t('eff_preg_d', { w: ci.weeks }), kind: 'buff' };
            else if (ci.late >= 1) want = { name: t('eff_late'), effect: t('eff_late_d', { n: ci.late }), kind: 'debuff' };
        } else if (ci.phase === 'period') want = { name: t('eff_period'), effect: tArr('eff_period_d')[ci.pain] || '', kind: 'debuff' };
        else if (ci.phase === 'pms') want = { name: t('eff_pms'), effect: t('eff_pms_d'), kind: 'debuff' };
        else if (ci.phase === 'ovulation') want = { name: t('eff_ovu'), effect: t('eff_ovu_d'), kind: 'buff' };
    }
    const cur = rt.state.buffs.find(b => b.tag === 'cycle');
    const same = cur && want && cur.name === want.name && cur.effect === want.effect && cur.kind === want.kind;
    if (same || (!cur && !want)) return;
    if (cur) rt.state.buffs = rt.state.buffs.filter(b => b.tag !== 'cycle');
    if (want) addBuff(Object.assign(want, { tag: 'cycle' }));
    else { saveState(); hooks.renderPanel?.(); hooks.buildInjection?.(); }
}

export function cycleTick() {
    if (!cycleOn()) {
        if (rt.state && rt.state.buffs.some(b => b.tag === 'cycle')) {
            rt.state.buffs = rt.state.buffs.filter(b => b.tag !== 'cycle');
            saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
        }
        return;
    }
    const c = cycleState(); if (!c) return;
    c.turn += 1;
    let sc = null;
    try { sc = window.RPG && window.RPG.scene && window.RPG.scene.available && window.RPG.scene.get ? window.RPG.scene.get() : null; } catch (e) { sc = null; }
    const dk = sc && sc.date ? String(sc.date).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() : '';
    if (dk) {
        if (c.dateKey && dk !== c.dateKey) nextDay(c);
        c.dateKey = dk;
    } else {
        c.tick += 1;
        if (c.tick >= Math.max(4, parseInt(rt.settings.cycleDayEvery, 10) || 30)) { c.tick = 0; nextDay(c); }
    }
    saveState();
    syncCycleEffect();
    checkPlayerTerm();
}

export function playerCondom(detail) {
    if (detail.condomUsed) return true;
    try {
        const body = window.RPG && window.RPG.body;
        if (body && body.available && body.useCondom && detail.with && body.useCondom(detail, detail.with)) return true;
        const inv = window.RPG && window.RPG.inventory;
        const hit = inv && inv.available ? (inv.list() || []).find(x => CONDOM_RE.test(x.name)) : null;
        if (hit) { inv.remove(hit.id); detail.condomUsed = true; toastr.info(t('condom_bag')); return true; }
    } catch (e) { /* no backpack */ }
    return false;
}

export function onPlayerIntimacy(detail) {
    try {
        if (!detail || detail.level !== 'sex' || !cycleOn() || !rt.settings.playerPregnancy) return;
        if (detail.chatId && detail.chatId !== rt.currentChatId) return;
        const c = cycleState(); if (!c || c.preg) return;
        if (c.turn - c.lastIntim <= 2) return;
        c.lastIntim = c.turn;
        const tr = playerTraits();
        try {
            const pt = ((extension_settings.rpg_body || {}).traits || {})[String(detail.with || '').trim().toLowerCase()];
            if (pt && pt.sex === 'f') { saveState(); return; }
        } catch (e) { /* not known */ }
        if (!tr.fertile) { saveState(); return; }
        const ci = playerCycleInfo();
        let chance = !ci || ci.preg ? 0 : ci.phase === 'period' ? 0.5 : (ci.cd === ci.ovu - 1 || ci.cd === ci.ovu) ? 30 : ci.fertile ? 15 : 1;
        const what = [];
        if (detail.protected) { chance *= 0.1; what.push(t('w_story')); }
        else if (playerCondom(detail)) { chance *= 0.1; what.push(t('w_condom')); }
        if (rt.settings.playerPill) { chance *= 0.02; what.push(t('w_pill')); }
        chance = Math.round(chance * 100) / 100;
        const roll = vd100();
        if (roll <= chance) c.preg = { day: c.day, roll, chance, gd: 0, gdDay: c.day, father: String(detail.with || '') };
        c.lastRoll = { roll, chance, with: String(detail.with || ''), day: c.day, protection: what };
        saveState();
        syncCycleEffect();
    } catch (e) { console.warn('[RPG Vitals] cycle', e); }
}

export function endPlayerPregnancy(how) {
    const c = cycleState(); if (!c || !c.preg) return;
    const quiet = how === 'birth';
    try {
        const b = window.RPG && window.RPG.body;
        if (!how && b && b.available && b.laborPending && b.laborPending() && b.born()) return;
        if (how === 'manual' && b && b.available && b.cancelLabor) b.cancelLabor();
    } catch (e) { /* no Character tab */ }
    c.preg = null; c.start = c.day;
    saveState(); syncCycleEffect();
    if (!quiet) toastr.info(t('p_end_done'));
}

export function installCycleListeners() {
    if (window.__rpgVitalsCycleListeners) return;
    window.__rpgVitalsCycleListeners = true;
    window.addEventListener('rpg:preg-speed', () => {
        try { syncChat(); const c = rt.state && rt.state.cycle; if (c && c.preg) { pregDays(c); saveState(); } } catch (e) { /* later */ }
    });
    window.addEventListener('rpg:intimacy', e => {
        syncChat(); onPlayerIntimacy(e && e.detail);
    });
    window.addEventListener('rpg:birth', e => {
        try {
            const d = e && e.detail;
            if (!d || !d.player) return;
            syncChat();
            if (d.chatId && d.chatId !== rt.currentChatId) return;
            endPlayerPregnancy('birth');
        } catch (err) { console.warn('[RPG Vitals] birth', err); }
    });
}
