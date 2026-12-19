import { MAX_LEVEL, XP_PER_LEVEL, VIT_SCROLL } from './constants.js';
import { rt, escapeHtml, t } from './state.js';
import {
    feed, setHunger, setMana, setFatigue, heal, damage, setHp,
    addBuff, removeBuff, addEnemy, removeEnemy, groupedEnemies, groupOf,
    attackEnemy, enemyHitsYou
} from './vitals.js';
import { playerCycleInfo } from './cycle.js';
import { myTree, skPoints } from './skills.js';
import { openTreeWin } from './skills-ui.js';

export function hungerColor() {
    const h = rt.state.hunger;
    if (h > 50) return '#c9a44a';
    if (h > 20) return '#cf8a2e';
    return '#b0432f';
}

export function hpColor() {
    const r = rt.state.hp / (rt.state.maxHp || 100);
    if (r > 0.6) return '#6f9355';
    if (r > 0.3) return '#e0a32e';
    return '#c0392b';
}

export function fitCard() {
    const fit = document.querySelector('#rpg-vit-body .vex-fit');
    const card = document.querySelector('#rpg-vit-body .vex');
    if (!fit || !card) return;
    const prev = fit.dataset.scale ? parseFloat(fit.dataset.scale) : 1;
    const cardRect = card.getBoundingClientRect();
    const cardW = (cardRect.width / (prev || 1)) || 372;
    const cardH = cardRect.height / (prev || 1);

    const availW = Math.min(cardW + 8, window.innerWidth * 0.96) - 4;
    const s = Math.min(1, availW / cardW);
    fit.style.transformOrigin = 'top center';
    fit.style.transform = 'scale(' + s + ')';
    fit.style.height = s < 1 ? (cardH * s + 30) + 'px' : 'auto';
    fit.dataset.scale = String(s);
}

export function makeModalDraggable(elmnt, handle) {
    if (!handle) return;
    handle.onmousedown = (e) => {
        if (e.target.closest('.rpg-modal-close, .vex-close, button, input, select, .vex-b-del, .rpg-vit-e-del')) return;
        e.preventDefault();

        const rect = elmnt.getBoundingClientRect();
        const shiftX = e.clientX - rect.left;
        const shiftY = e.clientY - rect.top;

        let x = rect.left, y = rect.top, queued = false;

        const paint = () => {
            queued = false;
            elmnt.style.left = x + 'px';
            elmnt.style.top = y + 'px';
        };

        elmnt.style.left = rect.left + 'px';
        elmnt.style.top = rect.top + 'px';

        const onMove = (ev) => {
            ev.preventDefault();
            x = ev.clientX - shiftX;
            y = ev.clientY - shiftY;
            if (!queued) { queued = true; requestAnimationFrame(paint); }
        };

        const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            paint();
        };

        document.addEventListener('mousemove', onMove, { passive: false });
        document.addEventListener('mouseup', onUp);
    };
}

export function grabVitScroll() {
    const out = [];
    try {
        const root = document.getElementById('rpg-vit-modal');
        if (!root) return out;
        VIT_SCROLL.forEach(sel => {
            root.querySelectorAll(sel).forEach((el, i) => {
                if (el.scrollTop > 0) out.push({ sel, i, top: el.scrollTop });
            });
        });
    } catch (e) { /* never let this break a redraw */ }
    return out;
}

export function restoreVitScroll(saved) {
    if (!saved || !saved.length) return;
    try {
        const root = document.getElementById('rpg-vit-modal');
        if (!root) return;
        saved.forEach(sv => {
            const el = root.querySelectorAll(sv.sel)[sv.i];
            if (el) el.scrollTop = sv.top;
        });
    } catch (e) { /* same */ }
}

export function structSig() {
    if (!rt.state) return 'none';
    const flat = (rt.state.hp / (rt.state.maxHp || 100)) <= 0;
    const buffs = rt.state.buffs.map(b => `${b.id}:${b.kind === 'debuff' ? 'd' : 'b'}:${b.duration == null ? 'x' : 'n'}:${b.effect ? 'e' : ''}:${b.count || 1}:${b.effect || ''}`).join(',');
    const enemies = rt.state.enemies.map(e => `${e.id}:${e.hp}/${e.max}`).join(',');
    return [
        rt.settings.language, !!rt.settings.gmControls, !!rt.settings.skillsEnabled, !!(rt.state && rt.settings.skillsEnabled && myTree() && skPoints()), !!rt.settings.hungerEnabled, !!rt.settings.manaEnabled,
        !!rt.settings.fatigueEnabled, !!rt.settings.levelEnabled, flat,
        rt.state.buffs.length === 0 ? 'empty' : 'has', buffs,
        (rt.settings.gmControls || rt.state.enemies.length) ? 'combat' : 'nocombat', enemies,
        (() => { const ci = playerCycleInfo(); return ci ? (ci.preg ? `p${ci.known ? 'k' : ''}${ci.late}:${ci.weeks}` : `${ci.phase}:${ci.cd}`) : 'nocycle'; })()
    ].join('|');
}

export function paintCells(container, val) {
    if (!container) return;
    const filled = Math.max(0, Math.min(10, Math.round((val || 0) / 10)));
    container.querySelectorAll('i').forEach((c, i) => c.classList.toggle('on', i < filled));
}

export function syncGmInputs(body) {
    if (!rt.settings.gmControls) return;
    const pairs = [['.rpg-vit-set-hp', rt.state.hp], ['.rpg-vit-set-max', rt.state.maxHp], ['.rpg-vit-mana-set', rt.state.mana], ['.rpg-vit-fat-set', rt.state.fatigue]];
    for (const [sel, val] of pairs) {
        const el = body.querySelector(sel);
        if (el && el !== document.activeElement) el.value = val;
    }
}

export function paintPanel() {
    const body = document.getElementById('rpg-vit-body');
    if (!body || !rt.state) return;
    const hpc = hpColor();
    const hpv = body.querySelector('.js-hp-v'); if (hpv) hpv.textContent = `${rt.state.hp} / ${rt.state.maxHp}`;
    const live = body.querySelector('.vex-ecg .live'); if (live) live.style.stroke = hpc;
    const blip = body.querySelector('.vex-ecg .blip'); if (blip) blip.style.stroke = hpc;
    if (rt.settings.hungerEnabled) {
        const sv = body.querySelector('.js-sat-v'); if (sv) sv.textContent = `${rt.state.hunger} / 100`;
        paintCells(body.querySelector('.js-sat-cells'), rt.state.hunger);
    }
    if (rt.settings.manaEnabled) {
        const mv = body.querySelector('.js-mana-v'); if (mv) mv.textContent = `${rt.state.mana} / 100`;
        paintCells(body.querySelector('.js-mana-cells'), rt.state.mana);
    }
    if (rt.settings.fatigueEnabled) {
        const fv = body.querySelector('.js-fat-v'); if (fv) fv.textContent = `${rt.state.fatigue} / 100`;
        paintCells(body.querySelector('.js-fat-cells'), rt.state.fatigue);
    }
    if (rt.settings.levelEnabled) {
        const ln = body.querySelector('.vex-lvl-n'); if (ln) ln.textContent = `${t('level_word')} ${rt.state.level}`;
        const lf = body.querySelector('.vex-lvl-fill'); if (lf) lf.style.width = (rt.state.level >= MAX_LEVEL ? 100 : rt.state.xp) + '%';
        const lc = body.querySelector('.vex-lvl'); if (lc) lc.setAttribute('title', `${rt.state.xp}/${XP_PER_LEVEL} ${t('xp')}`);
    }
    for (const b of rt.state.buffs) {
        if (b.duration != null) {
            const d = body.querySelector(`.vex-s[data-bid="${escapeHtml(b.id)}"] .vex-dur`); if (d) d.textContent = b.duration;
        }
        const efd = body.querySelector(`.vex-efl[data-bid="${escapeHtml(b.id)}"] .vex-efl-d`);
        if (efd) efd.textContent = (b.duration == null ? t('forever') : b.duration);
    }
    for (const e of rt.state.enemies) {
        const row = body.querySelector(`.vex-enemy[data-eid="${escapeHtml(e.id)}"]`); if (!row) continue;
        const num = row.querySelector('.js-e-hp');
        if (num) num.textContent = `${e.hp}/${e.max}${e.atk ? ` · ${t('enemy_atk_ph')} ${e.atk}` : ''}`;
        const bar = row.querySelector('.rpg-vit-bar');
        if (bar) bar.style.width = Math.max(0, Math.min(100, Math.round(e.hp / (e.max || 1) * 100))) + '%';
    }
    syncGmInputs(body);
}

export function buildPanel() {
    const body = $('#rpg-vit-body');
    if (body.length === 0 || !rt.state) return;
    const pct = Math.max(0, Math.min(100, Math.round((rt.state.hp / (rt.state.maxHp || 100)) * 100)));
    const gm = !!rt.settings.gmControls;
    const hpc = hpColor();

    const PULSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12h4l2-6 4 12 2-6h6"/></svg>';
    const HEART = '<svg viewBox="0 0 24 24" fill="var(--oxblood)" stroke="none"><path d="M12 21s-7-4.6-9.3-9C1 8.6 2.7 5 6 5c2 0 3.2 1.1 4 2.3C10.8 6.1 12 5 14 5c3.3 0 5 3.6 3.3 7C19 16.4 12 21 12 21Z"/></svg>';
    const FOOD = '<svg viewBox="0 0 24 24" fill="none" stroke="var(--food-deep)" stroke-width="1.8"><path d="M5 2v8a2 2 0 0 0 2 2v10M7 2v6M9 2v6M9 2v8a2 2 0 0 1-2 2M16 2c-1.5 0-2.5 2-2.5 5s1 4 2.5 4v11"/></svg>';
    const UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
    const DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12l7 7 7-7"/></svg>';
    const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 5v14M5 12h14"/></svg>';
    const MANA = '<svg viewBox="0 0 24 24" fill="none" stroke="#2f5d7c" stroke-width="1.8"><path d="M12 2s6 7 6 12a6 6 0 0 1-12 0c0-5 6-12 6-12Z"/></svg>';
    const FATIGUE = '<svg viewBox="0 0 24 24" fill="none" stroke="#8a6a16" stroke-width="1.8"><path d="M4 18h6l-6 3h8M13 4h7l-7 6h7"/></svg>';

    const flat = pct <= 0;
    const ecgPath = flat
        ? 'M0 23 H300'
        : 'M0 23 H56 L62 23 L67 9 L72 38 L77 14 L82 23 H120 L126 23 L131 9 L136 38 L141 14 L146 23 H200 L206 23 L211 9 L216 38 L221 14 L226 23 H300';
    const ecg = `<div class="vex-ecg">
        <svg viewBox="0 0 300 46" preserveAspectRatio="none">
            <path class="base" d="${ecgPath}"/>
            <path class="live" style="stroke:${hpc};" d="${ecgPath}"/>
            ${flat ? '' : `<path class="blip" style="stroke:${hpc};" d="${ecgPath}"/>`}
        </svg>
    </div>`;

    const cycleBlock = (() => {
        const ci = playerCycleInfo();
        if (!ci) return '';
        const FLOWER = '<svg viewBox="0 0 24 24" fill="none" stroke="#b04a6e" stroke-width="1.7"><circle cx="12" cy="12" r="2.4"/><path d="M12 9.6C10.5 6 13.5 6 12 9.6M14.4 12C18 10.5 18 13.5 14.4 12M12 14.4C13.5 18 10.5 18 12 14.4M9.6 12C6 13.5 6 10.5 9.6 12"/></svg>';
        let txt, dial = '';
        if (ci.preg) txt = ci.known ? t('preg_w', { w: ci.weeks }) : ci.late >= 1 ? t('late_n', { n: ci.late }) : t('ph_luteal');
        else { txt = `${t('ph_' + ci.phase)} · ${t('cyc_day', { d: ci.cd, n: ci.len })}${ci.phase === 'period' ? ' · ' + t('pain' + ci.pain) : ''}`; dial = `<span class="vex-cyc-dial" style="--p:${Math.round(ci.cd / ci.len * 100)}"><i>${ci.cd}</i></span>`; }
        return `<div class="vex-vital vex-cycle ph-${ci.preg ? 'preg' : ci.phase}">
            <div class="vex-vlabel"><div class="left">${FLOWER}<span class="vex-k">${escapeHtml(t('lbl_cycle'))}</span></div></div>
            <div class="vex-cyc-row">${dial}<span class="vex-cyc-t">${escapeHtml(txt)}</span></div>
        </div>`;
    })();

    const filled = Math.max(0, Math.min(10, Math.round((rt.state.hunger || 0) / 10)));
    const cells = Array.from({ length: 10 }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('');

    const manaFilled = Math.max(0, Math.min(10, Math.round((rt.state.mana || 0) / 10)));
    const manaCells = Array.from({ length: 10 }, (_, i) => `<i class="${i < manaFilled ? 'on' : ''}"></i>`).join('');
    const fatFilled = Math.max(0, Math.min(10, Math.round((rt.state.fatigue || 0) / 10)));
    const fatCells = Array.from({ length: 10 }, (_, i) => `<i class="${i < fatFilled ? 'on' : ''}"></i>`).join('');

    const manaCtrl = gm ? `<div class="vex-ctrl">
            <input type="number" class="text_pole rpg-vit-mana-set" value="${rt.state.mana}" min="0" max="100">
            <button class="rpg-vit-btn rpg-vit-mana-btn"><i class="fa-solid fa-pen"></i> ${escapeHtml(t('set_setlbl'))}</button>
        </div>` : '';
    const fatCtrl = gm ? `<div class="vex-ctrl">
            <input type="number" class="text_pole rpg-vit-fat-set" value="${rt.state.fatigue}" min="0" max="100">
            <button class="rpg-vit-btn rpg-vit-fat-btn"><i class="fa-solid fa-pen"></i> ${escapeHtml(t('set_setlbl'))}</button>
        </div>` : '';

    const levelChip = rt.settings.levelEnabled ? `<div class="vex-lvl" title="${rt.state.xp}/${XP_PER_LEVEL} ${escapeHtml(t('xp'))}">
            <span class="vex-lvl-n">${escapeHtml(t('level_word'))} ${rt.state.level}</span>
            <div class="vex-lvl-bar"><div class="vex-lvl-fill" style="width:${rt.state.level >= MAX_LEVEL ? 100 : rt.state.xp}%;"></div></div>
        </div>` : '';

    let slots, efflist = '';
    if (rt.state.buffs.length === 0) {
        slots = `<div class="vex-clean">${escapeHtml(t('clean'))}</div>`
            + `<div class="vex-s">${PLUS}</div>`.repeat(3)
            + `<span class="vex-eff-note">${escapeHtml(t('no_effects'))}</span>`;
    } else {
        slots = rt.state.buffs.map(b => {
            const deb = b.kind === 'debuff';
            return `<div class="vex-s filled ${deb ? 'debuff' : ''}${b.src === 'intimacy' ? ' intim' : ''}" data-bid="${escapeHtml(b.id)}" title="${escapeHtml(b.name + (b.count > 1 ? ' ×' + b.count : '') + (b.effect ? ' — ' + b.effect : ''))}">
                ${deb ? DOWN : UP}
                ${b.count > 1 ? `<span class="vex-stack">×${b.count}</span>` : ''}
                ${b.duration == null ? '' : `<span class="vex-dur">${b.duration}</span>`}
                ${gm ? `<span class="vex-b-del rpg-vit-b-del" data-id="${escapeHtml(b.id)}">✕</span>` : ''}
            </div>`;
        }).join('');
        efflist = `<div class="vex-efflist">` + rt.state.buffs.map(b => `<div class="vex-efl ${b.kind === 'debuff' ? 'debuff' : ''}${b.src === 'intimacy' ? ' intim' : ''}" data-bid="${escapeHtml(b.id)}">
            <span class="vex-efl-n">${b.src === 'intimacy' ? '<i class="fa-solid fa-heart vex-love" aria-hidden="true"></i>' : ''}${escapeHtml(b.name)}${b.count > 1 ? ` <b class="vex-efl-x">×${b.count}</b>` : ''}</span>
            <span class="vex-efl-e">${b.effect ? escapeHtml(b.effect) : ''}</span>
            <span class="vex-efl-d">${b.duration == null ? escapeHtml(t('forever')) : b.duration}</span>
        </div>`).join('') + `</div>`;
    }

    const hpCtrl = gm ? `<div class="vex-ctrl">
            <input type="number" class="text_pole rpg-vit-amt" value="10" min="1">
            <button class="rpg-vit-btn ok rpg-vit-heal"><i class="fa-solid fa-plus"></i> ${escapeHtml(t('heal'))}</button>
            <button class="rpg-vit-btn danger rpg-vit-hurt"><i class="fa-solid fa-minus"></i> ${escapeHtml(t('hurt'))}</button>
        </div>
        <div class="vex-ctrl">
            <input type="number" class="text_pole rpg-vit-set-hp" value="${rt.state.hp}" min="0" title="${escapeHtml(t('hp'))}">
            <input type="number" class="text_pole rpg-vit-set-max" value="${rt.state.maxHp}" min="1" title="${escapeHtml(t('max'))}">
            <button class="rpg-vit-btn rpg-vit-setbtn"><i class="fa-solid fa-pen"></i> ${escapeHtml(t('set_hp'))}</button>
        </div>` : '';

    const hungerCtrl = gm ? `<div class="vex-ctrl">
            <input type="number" class="text_pole rpg-vit-h-amt" value="20" min="1">
            <button class="rpg-vit-btn ok rpg-vit-feed"><i class="fa-solid fa-drumstick-bite"></i> ${escapeHtml(t('feed'))}</button>
            <button class="rpg-vit-btn rpg-vit-h-set"><i class="fa-solid fa-pen"></i> ${escapeHtml(t('set_hungerlbl'))}</button>
        </div>` : '';

    const addEffect = gm ? `<div class="vex-add">
            <input type="text" class="text_pole rpg-vit-n-name" placeholder="${escapeHtml(t('name_ph'))}">
            <input type="text" class="text_pole rpg-vit-n-eff" placeholder="${escapeHtml(t('effect_ph'))}">
            <div class="vex-add-row">
                <select class="text_pole rpg-vit-n-kind" style="width:auto;"><option value="buff">${escapeHtml(t('buff'))}</option><option value="debuff">${escapeHtml(t('debuff'))}</option></select>
                <input type="number" class="text_pole rpg-vit-n-dur" placeholder="${escapeHtml(t('duration'))}" min="1" style="width:70px;">
                <button class="rpg-vit-btn ok rpg-vit-add-btn"><i class="fa-solid fa-plus"></i> ${escapeHtml(t('add_effect'))}</button>
            </div>
        </div>` : '';

    const combatBlock = (gm || rt.state.enemies.length) ? `<div class="vex-section">${escapeHtml(t('combat'))}</div>
        ${rt.state.enemies.length ? groupedEnemies().map(g => {
            const epct = Math.max(0, Math.min(100, Math.round(g.hp / (g.max || 1) * 100)));
            return `<div class="vex-enemy" data-eid="${escapeHtml(g.repId)}">
                <div class="rpg-vit-hp-top"><span class="rpg-vit-b-name">${escapeHtml(g.label)}</span><span class="rpg-vit-hp-num"><span class="js-e-hp">${g.hp}/${g.max}${g.atk ? ` · ${escapeHtml(t('enemy_atk_ph'))} ${g.atk}` : ''}</span> <i class="fa-solid fa-xmark rpg-vit-e-del" data-id="${escapeHtml(g.repId)}" title="${escapeHtml(t('remove'))}" style="cursor:pointer;color:var(--sepia);margin-left:6px;"></i></span></div>
                <div class="rpg-vit-bar-wrap"><div class="rpg-vit-bar" style="width:${epct}%; background:#b0432f;"></div></div>
                ${gm ? `<div class="vex-ctrl">
                    <button class="rpg-vit-btn ok rpg-vit-atk" data-id="${escapeHtml(g.repId)}"><i class="fa-solid fa-gavel"></i> ${escapeHtml(t('attack'))}</button>
                    <button class="rpg-vit-btn danger rpg-vit-ehit" data-id="${escapeHtml(g.repId)}"><i class="fa-solid fa-burst"></i> ${escapeHtml(t('enemy_hit'))}</button>
                </div>` : ''}
            </div>`;
        }).join('') : `<div class="vex-eff-note">${escapeHtml(t('no_enemies'))}</div>`}
        ${gm ? `<div class="vex-add"><div class="vex-add-row">
            <input type="text" class="text_pole rpg-vit-e-name" placeholder="${escapeHtml(t('enemy_name_ph'))}">
            <input type="number" class="text_pole rpg-vit-e-hp" placeholder="${escapeHtml(t('enemy_hp_ph'))}" min="1" style="width:60px;">
            <input type="number" class="text_pole rpg-vit-e-atk" placeholder="${escapeHtml(t('enemy_atk_ph'))}" min="0" style="width:60px;">
            <button class="rpg-vit-btn ok rpg-vit-e-add"><i class="fa-solid fa-plus"></i> ${escapeHtml(t('add_enemy'))}</button>
        </div></div>` : ''}` : '';

    const keepScroll = grabVitScroll();

    body.html(`<div class="vex-fit"><div class="vex${rt.settings.gmControls ? ' gm' : ''}">
        <span class="vex-clip"></span>
        <div class="vex-hang"><span class="str"></span><div class="tag"><b>${escapeHtml(t('exam_b'))}</b><i>${escapeHtml(t('exam_i'))}</i></div></div>
        <div class="vex-head" id="vex-drag">
            <div class="vex-pulse">${PULSE}</div>
            <div class="vex-title"><h1>${escapeHtml(t('panel_title'))}</h1><div class="sub">${escapeHtml(t('vex_sub'))}</div></div>
            ${levelChip}
            ${rt.settings.skillsEnabled ? `<button class="vex-tree" aria-label="${escapeHtml(t('sk_tree'))}" title="${escapeHtml(t('sk_tree'))}">🌿${rt.state && skPoints() && myTree() ? '<i class="vex-tree-pt"></i>' : ''}</button>` : ''}
            <button class="vex-close" aria-label="${escapeHtml(t('close'))}">✕</button>
        </div>
        <div class="vex-cols">
        <div class="vex-col">
        <div class="vex-vital">
            <div class="vex-vlabel"><div class="left">${HEART}<span class="vex-k">${escapeHtml(t('lbl_health'))}</span></div><span class="vex-v js-hp-v">${rt.state.hp} / ${rt.state.maxHp}</span></div>
            ${ecg}
            ${hpCtrl}
        </div>
        ${rt.settings.hungerEnabled ? `<div class="vex-vital">
            <div class="vex-vlabel"><div class="left">${FOOD}<span class="vex-k">${escapeHtml(t('lbl_satiety'))}</span></div><span class="vex-v js-sat-v">${rt.state.hunger} / 100</span></div>
            <div class="vex-cells js-sat-cells">${cells}</div>
            ${hungerCtrl}
        </div>` : ''}
        ${rt.settings.manaEnabled ? `<div class="vex-vital">
            <div class="vex-vlabel"><div class="left">${MANA}<span class="vex-k">${escapeHtml(t('lbl_mana'))}</span></div><span class="vex-v js-mana-v">${rt.state.mana} / 100</span></div>
            <div class="vex-cells mana js-mana-cells">${manaCells}</div>
            ${manaCtrl}
        </div>` : ''}
        ${cycleBlock}
        ${rt.settings.fatigueEnabled ? `<div class="vex-vital">
            <div class="vex-vlabel"><div class="left">${FATIGUE}<span class="vex-k">${escapeHtml(t('lbl_fatigue'))}</span></div><span class="vex-v js-fat-v">${rt.state.fatigue} / 100</span></div>
            <div class="vex-cells fatigue js-fat-cells">${fatCells}</div>
            ${fatCtrl}
        </div>` : ''}
        </div>
        <div class="vex-col">
        <div class="vex-eff">
            <div class="vex-eff-h">${escapeHtml(t('lbl_effects'))}</div>
            <div class="vex-slots">${slots}</div>
            ${efflist}
            ${addEffect}
        </div>
        ${combatBlock}
        </div>
        </div>
    </div></div>`);

    body.find('.vex-close').off('click').on('click', () => $('#rpg-vit-modal').removeClass('visible'));
    body.find('.vex-tree').off('click').on('click', () => openTreeWin());
    body.find('.rpg-vit-heal').off('click').on('click', () => heal(parseInt(body.find('.rpg-vit-amt').val()) || 0));
    body.find('.rpg-vit-feed').off('click').on('click', () => feed(parseInt(body.find('.rpg-vit-h-amt').val()) || 0));
    body.find('.rpg-vit-h-set').off('click').on('click', () => setHunger(parseInt(body.find('.rpg-vit-h-amt').val()) || 0));
    body.find('.rpg-vit-mana-btn').off('click').on('click', () => setMana(parseInt(body.find('.rpg-vit-mana-set').val()) || 0));
    body.find('.rpg-vit-fat-btn').off('click').on('click', () => setFatigue(parseInt(body.find('.rpg-vit-fat-set').val()) || 0));
    body.find('.rpg-vit-hurt').off('click').on('click', () => damage(parseInt(body.find('.rpg-vit-amt').val()) || 0));
    body.find('.rpg-vit-setbtn').off('click').on('click', () => setHp(parseInt(body.find('.rpg-vit-set-hp').val()), parseInt(body.find('.rpg-vit-set-max').val())));
    body.find('.rpg-vit-b-del').off('click').on('click', function () { removeBuff($(this).data('id')); });
    body.find('.rpg-vit-add-btn').off('click').on('click', function () {
        const name = body.find('.rpg-vit-n-name').val().trim();
        if (!name) { toastr.warning(t('toast_need_name')); return; }
        const dur = parseInt(body.find('.rpg-vit-n-dur').val());
        addBuff({ name, effect: body.find('.rpg-vit-n-eff').val().trim(), kind: body.find('.rpg-vit-n-kind').val(), duration: dur > 0 ? dur : null });
        toastr.success(t('toast_added'));
    });
    body.find('.rpg-vit-atk').off('click').on('click', function () { attackEnemy($(this).data('id')); });
    body.find('.rpg-vit-ehit').off('click').on('click', function () { enemyHitsYou($(this).data('id')); });
    body.find('.rpg-vit-e-del').off('click').on('click', function () {
        groupOf($(this).data('id')).forEach(e => removeEnemy(e.id));
    });
    body.find('.rpg-vit-e-add').off('click').on('click', function () {
        const name = body.find('.rpg-vit-e-name').val().trim();
        if (!name) { toastr.warning(t('toast_need_ename')); return; }
        addEnemy(name, body.find('.rpg-vit-e-hp').val(), body.find('.rpg-vit-e-atk').val());
    });

    $('#rpg-vit-modal').toggleClass('vex-wide', !!rt.settings.gmControls);
    fitCard();
    restoreVitScroll(keepScroll);
    const dragEl = body.find('#vex-drag')[0];
    if (dragEl) makeModalDraggable(document.getElementById('rpg-vit-modal'), dragEl);
}

export function renderPanel() {
    const bodyEl = document.getElementById('rpg-vit-body');
    if (!bodyEl || !rt.state) return;
    const sig = structSig();
    if (sig === rt._builtSig && bodyEl.querySelector('.vex')) {
        try { paintPanel(); return; } catch (e) { rt._builtSig = null; }
    }
    rt._builtSig = sig;
    buildPanel();
}

export function renderButton() {
    if ($('#rpg-vit-btn').length === 0) {
        $('body').append(`<div class="rpg-floating-btn" id="rpg-vit-btn" title="${escapeHtml(t('btn_title'))}"><i class="fa-solid fa-heart-pulse"></i></div>`);
    }
    if ($('#rpg-vit-modal').length === 0) {
        $('body').append(`
            <div class="rpg-modal rpg-vit-modal" id="rpg-vit-modal">
                <div class="rpg-modal-header" id="rpg-vit-drag"><span><i class="fa-solid fa-heart-pulse"></i> <span id="rpg-vit-title">${escapeHtml(t('panel_title'))}</span></span> <i class="fa-solid fa-xmark rpg-modal-close"></i></div>
                <div class="rpg-vit-body" id="rpg-vit-body"></div>
            </div>`);
        makeModalDraggable(document.getElementById('rpg-vit-modal'), document.getElementById('rpg-vit-drag'));
        $(document).off('click.rpgVitClose').on('click.rpgVitClose', '#rpg-vit-modal .rpg-modal-close', () => $('#rpg-vit-modal').removeClass('visible'));
        window.addEventListener('resize', () => { if ($('#rpg-vit-modal').hasClass('visible')) fitCard(); });
    }
    if (!rt.settings.enabled) { $('#rpg-vit-btn').hide(); $('#rpg-vit-modal').removeClass('visible'); return; }
    $('#rpg-vit-btn').show();
    $('#rpg-vit-btn').off('click').on('click', () => { rt._builtSig = null; renderPanel(); $('#rpg-vit-modal').toggleClass('visible'); });
}
