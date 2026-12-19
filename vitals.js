import { getContext } from '../../../extensions.js';
import { MAX_LEVEL, XP_PER_LEVEL } from './constants.js';
import { rt, hooks, combatHolds, genId, escapeHtml, t, saveState, clampHp, clampHunger, clampMana, clampFatigue } from './state.js';

export function feed(n) {
    if (!rt.state || !rt.settings.hungerEnabled) return 0;
    if (typeof rt.state.hunger !== 'number') rt.state.hunger = 100;
    const before = rt.state.hunger;
    rt.state.hunger += Math.abs(n || 0); clampHunger(); saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
    return rt.state.hunger - before;
}

export function setHunger(n) {
    if (!rt.state) return;
    rt.state.hunger = n; clampHunger(); saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
}

export function addXp(n) {
    if (!rt.settings.levelEnabled || !rt.state) return;
    n = Math.round(n || 0);
    if (n === 0) return;
    if (typeof rt.state.level !== 'number') rt.state.level = 1;
    if (typeof rt.state.xp !== 'number') rt.state.xp = 0;
    if (rt.state.level >= MAX_LEVEL) { rt.state.xp = XP_PER_LEVEL; saveState(); hooks.renderPanel?.(); return; }
    rt.state.xp += n;
    while (rt.state.xp >= XP_PER_LEVEL && rt.state.level < MAX_LEVEL) {
        rt.state.xp -= XP_PER_LEVEL;
        rt.state.level += 1;
        toastr.success(t('toast_levelup', { n: rt.state.level }));
    }
    if (rt.state.level >= MAX_LEVEL) { rt.state.level = MAX_LEVEL; rt.state.xp = Math.min(rt.state.xp, XP_PER_LEVEL); }
    if (rt.state.xp < 0) rt.state.xp = 0;
    saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
}

export function gainKillXp(enemy) {
    if (!rt.settings.levelEnabled || !enemy) return;
    const val = Math.max(5, Math.min(80, Math.round((enemy.max || 10) * 0.6 + (enemy.atk || 0) * 2)));
    addXp(val);
}

export function setMana(n) {
    if (!rt.state) return;
    rt.state.mana = n; clampMana(); saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
}

export function addMana(n) {
    if (!rt.state) return;
    if (typeof rt.state.mana !== 'number') rt.state.mana = 100;
    rt.state.mana += Math.round(n || 0); clampMana(); saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
}

export function setFatigue(n) {
    if (!rt.state) return;
    rt.state.fatigue = n; clampFatigue(); saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
}

export function addFatigue(n) {
    if (!rt.state) return;
    if (typeof rt.state.fatigue !== 'number') rt.state.fatigue = 0;
    rt.state.fatigue += Math.round(n || 0); clampFatigue(); saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
}

export function heal(n) {
    rt.state.hp += Math.abs(n || 0); clampHp(); saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
}

export function damage(n) {
    const raw = Math.abs(n || 0);
    let dmg = raw;
    try {
        const eq = (window.RPG && window.RPG.equipment && window.RPG.equipment.available) ? window.RPG.equipment : null;
        if (raw > 0 && eq && eq.isEnabled && eq.isEnabled() && (!eq.affectsHp || eq.affectsHp()) && typeof eq.defense === 'function') {
            const def = eq.defense() || 0;
            if (def > 0) {
                const blocked = Math.min(def, Math.max(0, dmg - 1)); // a hit always grazes for at least 1
                if (blocked > 0) { dmg -= blocked; toastr.info(t('toast_armor', { n: blocked })); }
            }
        }
    } catch (e) { /* equipment optional — never block damage on error */ }
    rt.state.hp -= dmg; clampHp(); saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
}

export function setHp(n, max) {
    if (typeof max === 'number' && max > 0) rt.state.maxHp = Math.round(max);
    if (typeof n === 'number') rt.state.hp = n;
    clampHp(); saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
}

/* Similar effects: the same name, or one name the start of the other ("Sore" / "Soreness"), of the same
   kind. Effects tied to something (worn gear, the cycle) are never merged. */
export function effKey(x) {
    return String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function similarEff(a, b) {
    const x = effKey(a), y = effKey(b);
    if (!x || !y) return false;
    if (x === y) return true;
    try { if (window.RPG && window.RPG.match && window.RPG.match.same && window.RPG.match.same(x, y)) return true; } catch (e) { /* no matcher */ }
    const [s0, l0] = x.length <= y.length ? [x, y] : [y, x];
    return s0.length >= 4 && l0.startsWith(s0);
}

export function addBuff(b) {
    if (!b || !b.name) return null;
    // a second one of the same: it stacks — ×N, the longer of the two durations, the newest description
    if (rt.settings.stackEffects && !b.tag && rt.state && Array.isArray(rt.state.buffs)) {
        const kind = b.kind === 'debuff' ? 'debuff' : 'buff';
        const hit = rt.state.buffs.find(x => !x.tag && (x.kind === 'debuff' ? 'debuff' : 'buff') === kind && similarEff(x.name, b.name));
        if (hit) {
            hit.count = (hit.count || 1) + 1;
            const nd = (typeof b.duration === 'number' && b.duration > 0) ? Math.round(b.duration) : null;
            if (hit.duration != null) hit.duration = nd == null && !rt.settings.autoExpire ? null : Math.max(hit.duration, nd == null ? hit.duration : nd);
            if (b.effect) hit.effect = String(b.effect);
            if (b.src === 'intimacy') hit.src = 'intimacy';
            saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
            return hit;
        }
    }
    let dur = (typeof b.duration === 'number' && b.duration > 0) ? Math.round(b.duration) : null;
    // Tagged buffs (e.g. worn equipment) are "sticky" — they never auto-fade; they're removed explicitly.
    if (dur == null && rt.settings.autoExpire && !b.tag) {
        const maxN = Math.max(1, parseInt(rt.settings.autoExpireMax) || 20);
        dur = 1 + Math.floor(Math.random() * maxN); // 1..maxN
    }
    const buff = {
        id: genId(), name: String(b.name), effect: String(b.effect || ''),
        kind: (b.kind === 'debuff') ? 'debuff' : 'buff',
        duration: dur, // null = until removed
        tag: b.tag ? String(b.tag) : undefined,
        src: b.src === 'intimacy' ? 'intimacy' : undefined
    };
    rt.state.buffs.push(buff); saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
    return buff;
}

// remove by buff id, or by owner tag, or by exact name (first match wins for name)
export function removeBuff(key) {
    if (!rt.state || key == null) return;
    const before = rt.state.buffs.length;
    if (rt.state.buffs.some(b => b.tag && b.tag === key)) rt.state.buffs = rt.state.buffs.filter(b => b.tag !== key);
    else if (rt.state.buffs.some(b => b.id === key)) rt.state.buffs = rt.state.buffs.filter(b => b.id !== key);
    else { const i = rt.state.buffs.findIndex(b => b.name === key); if (i >= 0) rt.state.buffs.splice(i, 1); }
    if (rt.state.buffs.length !== before) { saveState(); hooks.renderPanel?.(); hooks.buildInjection?.(); }
}

// ---- combat / enemies ----
export function combatScanOn() {
    return !!rt.settings.combatAuto || combatHolds.size > 0;
}

export function playerAttackPower() {
    let base = 2; // unarmed
    try {
        const eq = (window.RPG && window.RPG.equipment && window.RPG.equipment.available) ? window.RPG.equipment : null;
        if (eq && eq.isEnabled && eq.isEnabled() && typeof eq.attack === 'function') { const a = eq.attack() || 0; if (a > 0) base = a; }
    } catch (e) { /* equipment optional */ }
    return Math.max(1, Math.round(base * (0.8 + Math.random() * 0.4))); // ±20% swing
}

export function addEnemy(name, hp, atk) {
    if (!name) return null;
    const m = Math.max(1, parseInt(hp) || 20);
    const e = { id: genId(), name: String(name), hp: m, max: m, atk: Math.max(0, parseInt(atk) || 5) };
    rt.state.enemies.push(e); saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
    return e;
}

export function removeEnemy(id) {
    rt.state.enemies = rt.state.enemies.filter(e => e.id !== id);
    saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
}

export function enemyStem(name) {
    return String(name || '').replace(/\s*[#№]?\d+$/, '').trim().toLowerCase();
}

export function groupedEnemies() {
    const groups = [];
    const byStem = {};
    for (const e of rt.state.enemies) {
        const k = enemyStem(e.name) || e.name.toLowerCase();
        if (!byStem[k]) { byStem[k] = { stem: k, members: [] }; groups.push(byStem[k]); }
        byStem[k].members.push(e);
    }
    return groups.map(g => {
        const first = g.members[0];
        const label = g.members.length > 1
            ? `${String(first.name).replace(/\s*[#№]?\d+$/, '').trim()} ×${g.members.length}`
            : first.name;
        return {
            label,
            repId: first.id,
            count: g.members.length,
            hp: g.members.reduce((a, e) => a + e.hp, 0),
            max: g.members.reduce((a, e) => a + (e.max || 0), 0),
            atk: first.atk,
            members: g.members
        };
    });
}

export function groupOf(repId) {
    const e = rt.state.enemies.find(x => x.id === repId); if (!e) return [];
    const k = enemyStem(e.name) || e.name.toLowerCase();
    return rt.state.enemies.filter(x => (enemyStem(x.name) || x.name.toLowerCase()) === k);
}

export function attackEnemy(id) {
    const g = groupOf(id);
    const e = g.length ? g.reduce((a, b) => (a.hp <= b.hp ? a : b)) : rt.state.enemies.find(x => x.id === id);
    if (!e) return;
    id = e.id;
    const dmg = playerAttackPower();
    e.hp = Math.max(0, e.hp - dmg);
    const safeName = escapeHtml(e.name);
    if (e.hp <= 0) {
        toastr.success(t('toast_hit_enemy', { name: safeName, n: dmg, hp: 0, max: e.max }));
        toastr.warning(t('toast_enemy_down', { name: safeName }));
        gainKillXp(e);
        rt.state.enemies = rt.state.enemies.filter(x => x.id !== id);
    } else {
        toastr.info(t('toast_hit_enemy', { name: safeName, n: dmg, hp: e.hp, max: e.max }));
    }
    saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
}

export function enemyHitsYou(id) {
    const e = rt.state.enemies.find(x => x.id === id); if (!e) return;
    toastr.warning(t('toast_enemy_hit', { name: escapeHtml(e.name), n: e.atk || 0 }));
    damage(e.atk || 0);
}

export function tickBuffs(messageId) {
    if (!rt.settings.enabled || !rt.state) return;
    const msg = getContext().chat[messageId];
    if (!msg || msg.is_user || msg.is_system) return;
    try { hooks.skillTick?.(); } catch (e) { console.warn('[RPG Vitals] skills tick', e); }
    const expired = [];
    rt.state.buffs = rt.state.buffs.filter(b => {
        if (b.duration == null) return true;
        b.duration -= 1;
        if (b.duration <= 0) { expired.push(b.name); return false; }
        return true;
    });
    if (rt.settings.hungerEnabled) {
        if (typeof rt.state.hunger !== 'number') rt.state.hunger = 100;
        rt.state.hungerTick = (rt.state.hungerTick || 0) + 1;
        const every = Math.max(1, rt.settings.hungerDrainEvery || 3);
        if (rt.state.hungerTick >= every) {
            rt.state.hungerTick = 0;
            rt.state.hunger = Math.max(0, rt.state.hunger - (rt.settings.hungerDrainAmount || 5));
            if (rt.state.hunger === 0) {
                rt.state.hp = Math.max(0, rt.state.hp - (rt.settings.starveDamage || 0));
                toastr.warning(t('toast_starving'));
            }
        }
    }
    saveState(); hooks.renderPanel?.(); hooks.buildInjection?.();
    for (const name of expired) toastr.info(t('toast_expired', { name: escapeHtml(name) }));
}
