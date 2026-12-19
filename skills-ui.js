import { getContext } from '../../../extensions.js';
import { user_avatar } from '../../../personas.js';
import { SKILL_BAR_MAX, SKILL_KIND_ICON, SKILL_GROW_COST, SKILL_BRANCHES_MAX, TREE_COL, TREE_ROW, TREE_NODE, CRAFT_ICON } from './constants.js';
import { rt, playerName, t, escapeHtml, saveSettings, saveState, syncChat } from './state.js';
import { apiKey } from './api.js';
import {
    skillsOn, skText, myTree, skillById, skState, skPoints, skStatus, takeSkill,
    skActiveNow, skCostLabel, useSkill, skPartners, skTrust, useCombo,
    skClassBox, suggestClasses, makeTree, skTreeFull, canGrowBranch, growBranch
} from './skills.js';

export function skClassHtml() {
    const b = skClassBox();
    const ch = b.chosen;
    const fresh = rt.skClassFresh; rt.skClassFresh = false;
    return `<div class="rpg-sk-class${fresh ? ' fresh' : ''}">
        <div class="rpg-sk-class-h"><span>${escapeHtml(t('sk_class_h'))}</span></div>
        ${!b.list.length && rt.classBusy ? `<div class="rpg-sk-class-loading"><i class="fa-solid fa-spinner fa-spin"></i> ${escapeHtml(t('sk_class_busy'))}</div>` : ''}
        ${b.list.length ? `<div class="rpg-sk-class-list">${b.list.map((c, i) => `<button type="button" class="rpg-sk-cls${ch && ch.name === c.name ? ' on' : ''}" data-cls="${i}" aria-pressed="${ch && ch.name === c.name ? 'true' : 'false'}" style="--d:${i * 45}ms"><span class="rpg-sk-cls-ic" aria-hidden="true">${escapeHtml(c.icon || '✦')}</span><span class="rpg-sk-cls-t"><b>${escapeHtml(c.name)}</b>${c.desc ? `<small>${escapeHtml(c.desc)}</small>` : ''}</span></button>`).join('')}</div>` : ''}
        <div class="rpg-sk-class-row">
            <input type="text" class="rpg-sk-own-in" maxlength="80" value="${escapeHtml(ch && !b.list.some(c => c.name === ch.name) ? ch.name : '')}" placeholder="${escapeHtml(t('sk_class_own_ph'))}" aria-label="${escapeHtml(t('sk_class_own'))}">
            <button type="button" class="rpg-sk-roll" data-suggest="1" ${rt.classBusy ? 'disabled' : ''} title="${escapeHtml(b.list.length ? t('sk_class_more') : t('sk_class_suggest'))}">${rt.classBusy ? `<i class="fa-solid fa-spinner fa-spin"></i> ${escapeHtml(t('sk_class_busy'))}` : `✨ ${escapeHtml(b.list.length ? t('sk_class_more') : t('sk_class_suggest'))}`}</button>
        </div>

    </div>`;
}

export function skPlace(el, anchor) {
    const r = anchor.getBoundingClientRect();
    const w = el.offsetWidth, h = el.offsetHeight;
    let x = r.left + r.width / 2 - w / 2, y = r.top - h - 10;
    if (y < 8) y = r.bottom + 10;
    x = Math.max(8, Math.min(innerWidth - w - 8, x));
    el.style.left = x + 'px'; el.style.top = y + 'px';
}

export function skTipHtml(sk, status) {
    const st = { taken: t('sk_st_taken'), sealed: t('sk_st_sealed'), locked: t('sk_st_locked'), open: t('sk_st_open'), nopoints: t('sk_st_nopoints') }[status] || '';
    const s = skState();
    return `<div class="rpg-sk-tip-h"><span aria-hidden="true">${SKILL_KIND_ICON[sk.effect.kind]}</span> ${escapeHtml(sk.name)}</div>
        ${sk.desc ? `<div class="rpg-sk-tip-d">${escapeHtml(sk.desc)}</div>` : ''}
        <div class="rpg-sk-tip-g">
            <span>${escapeHtml(t('sk_k_' + sk.effect.kind))} · ${'◆'.repeat(sk.effect.power)}</span>
            ${skCostLabel(sk.cost) ? `<span>${escapeHtml(t('sk_price'))}: ${escapeHtml(skCostLabel(sk.cost))}</span>` : ''}
            ${sk.side ? `<span class="bad">${escapeHtml(t('sk_side', { name: sk.side.name, n: sk.side.turns }))}</span>` : ''}
            ${sk.cooldown ? `<span>${escapeHtml(t('sk_cd_every', { n: sk.cooldown }))}</span>` : ''}
        </div>
        ${status ? `<div class="rpg-sk-tip-m ${status}">${escapeHtml(st)}${s && s.cd[sk.id] ? ' · ' + escapeHtml(t('sk_cooldown', { n: s.cd[sk.id] })) : ''}</div>` : ''}`;
}

export function showSkTip(anchor, id) {
    const sk = skillById(id);
    if (!sk) return;
    let tip = document.getElementById('rpg-sk-tip');
    if (!tip) { tip = document.createElement('div'); tip.id = 'rpg-sk-tip'; tip.className = 'rpg-sk-tip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
    tip.innerHTML = skTipHtml(sk, '');
    skPlace(tip, anchor);
    tip.classList.add('show');
}

export function hideSkTip() {
    const tip = document.getElementById('rpg-sk-tip');
    if (tip) tip.remove();
}

export function closeComboPick() {
    const p = document.getElementById('rpg-sk-combo');
    if (p) p.remove();
    document.removeEventListener('pointerdown', comboOutside, true);
}

export function comboOutside(e) {
    const p = document.getElementById('rpg-sk-combo');
    if (p && !p.contains(e.target) && !e.target.closest('[data-combo]')) closeComboPick();
}

export function openTargetPick(anchor, sk) {
    closeComboPick();
    const p = document.createElement('div');
    p.id = 'rpg-sk-combo';
    p.className = 'rpg-sk-tip combo target';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', t('sk_on_whom'));
    const me = playerName();
    const who = [me].concat(skPartners());
    const ctx = getContext();
    const pic = (n, i) => {
        let src = '';
        if (i === 0) { try { const av = String(user_avatar || ''); if (/^[\w .()\-\[\]]+\.(png|webp|jpe?g)$/i.test(av)) src = `/thumbnail?type=persona&file=${encodeURIComponent(av)}`; } catch (e) { } }
        else { const ch = (ctx.characters || []).find(c => c && c.name === n); if (ch && ch.avatar && /^[\w .()\-\[\]]+\.(png|webp|jpe?g)$/i.test(ch.avatar)) src = `/thumbnail?type=avatar&file=${encodeURIComponent(ch.avatar)}`; }
        return src ? `<img src="${escapeHtml(src)}" alt="" draggable="false">` : `<i>${escapeHtml(String(n).trim().charAt(0).toUpperCase())}</i>`;
    };
    p.innerHTML = `<div class="rpg-sk-combo-h"><span aria-hidden="true">${SKILL_KIND_ICON[sk.effect.kind]}</span> ${escapeHtml(sk.name)} · ${escapeHtml(t('sk_on_whom'))}</div>
        <div class="rpg-sk-faces">${who.map((n, i) => `<button type="button" class="rpg-sk-face tgt" data-tgt="${i}" aria-label="${escapeHtml(i === 0 ? t('sk_self') : n)}"><span class="rpg-sk-face-ring" aria-hidden="true">${pic(n, i)}</span><span class="rpg-sk-face-nm">${escapeHtml(i === 0 ? t('sk_self') : n)}</span></button>`).join('')}</div>`;
    p.addEventListener('click', e => {
        const b = e.target.closest('[data-tgt]');
        if (!b) return;
        const i = Number(b.dataset.tgt);
        closeComboPick();
        useSkill(sk.id, i === 0 ? null : { target: who[i] });
    });
    document.body.appendChild(p);
    skPlace(p, anchor);
    setTimeout(() => document.addEventListener('pointerdown', comboOutside, true), 0);
}

export function openComboPick(anchor) {
    if (document.getElementById('rpg-sk-combo')) { closeComboPick(); return; }
    const s = skState();
    if (!s) return;
    const partners = skPartners();
    const skills = s.taken.map(skillById).filter(Boolean);
    let who = partners[0];
    const p = document.createElement('div');
    p.id = 'rpg-sk-combo';
    p.className = 'rpg-sk-tip combo';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', t('sk_combo'));
    const ctx = getContext();
    const face = n => {
        const ch = (ctx.characters || []).find(c => c && c.name === n);
        const av = ch && ch.avatar && /^[\w .()\-\[\]]+\.(png|webp|jpe?g)$/i.test(ch.avatar) ? `/thumbnail?type=avatar&file=${encodeURIComponent(ch.avatar)}` : '';
        const tr = skTrust(n);
        const pct = tr == null ? 50 : Math.round(tr);
        return `<button type="button" class="rpg-sk-face${n === who ? ' on' : ''}" data-who="${escapeHtml(n)}" title="${escapeHtml(n + ' · ' + (tr == null ? t('sk_trust_none') : t('sk_trust', { n: pct })))}" style="--p:${pct}">
            <span class="rpg-sk-face-ring" aria-hidden="true">${av ? `<img src="${escapeHtml(av)}" alt="" draggable="false">` : `<i>${escapeHtml(String(n).trim().charAt(0).toUpperCase())}</i>`}</span>
            <span class="rpg-sk-face-pct">${pct}%</span></button>`;
    };
    const draw = () => {
        p.innerHTML = `<div class="rpg-sk-combo-h"><span aria-hidden="true">⚡</span> ${escapeHtml(t('sk_combo'))}${s.comboCd ? ` <em>${escapeHtml(t('sk_cooldown', { n: s.comboCd }))}</em>` : ''}</div>
            <div class="rpg-sk-faces" role="radiogroup" aria-label="${escapeHtml(t('sk_with'))}">${partners.map(face).join('')}</div>
            <div class="rpg-sk-icons">${skills.map(sk => `<button type="button" class="rpg-sk-btn" data-use="${escapeHtml(sk.id)}" title="${escapeHtml(sk.name + (skCostLabel(sk.cost) ? ' · ' + skCostLabel(sk.cost) : ''))}" aria-label="${escapeHtml(sk.name)}"><span class="rpg-sk-ic" aria-hidden="true">${SKILL_KIND_ICON[sk.effect.kind]}</span></button>`).join('')}</div>`;
    };
    draw();
    p.addEventListener('click', e => {
        const w = e.target.closest('[data-who]');
        if (w) { who = w.dataset.who; draw(); return; }
        const u = e.target.closest('[data-use]');
        if (u) { closeComboPick(); useCombo(who, u.dataset.use); }
    });
    document.body.appendChild(p);
    skPlace(p, anchor);
    setTimeout(() => document.addEventListener('pointerdown', comboOutside, true), 0);
}

export function renderSkillBar() {
    let bar = document.getElementById('rpg-vit-skillbar');
    const s = rt.state ? skState() : null;
    const tree = myTree();
    const show = !!(skActiveNow() && s && tree && (s.bar.length || s.taken.length));
    if (!show) { if (bar) bar.remove(); hideSkTip(); return; }
    if (!bar) {
        const left = document.getElementById('leftSendForm');
        const host = left ? left.parentElement : document.getElementById('send_form');
        if (!host) return;
        bar = document.createElement('div');
        bar.id = 'rpg-vit-skillbar';
        bar.setAttribute('role', 'toolbar');
        if (left) left.after(bar); else host.appendChild(bar);
        bar.addEventListener('click', onSkillBarClick);
        bar.addEventListener('pointerover', e => { const b = e.target.closest('[data-sk]'); if (b) showSkTip(b, b.dataset.sk); });
        bar.addEventListener('pointerout', e => { if (!e.relatedTarget || !bar.contains(e.relatedTarget)) hideSkTip(); });
        bar.addEventListener('focusin', e => { const b = e.target.closest('[data-sk]'); if (b) showSkTip(b, b.dataset.sk); });
        bar.addEventListener('focusout', hideSkTip);
    }
    bar.setAttribute('aria-label', t('sk_bar'));
    const btn = id => {
        const sk = skillById(id);
        if (!sk) return '';
        const cd = s.cd[id] || 0;
        const q = Array.isArray(s.queued) && s.queued.includes(id);
        const price = skCostLabel(sk.cost);
        return `<button type="button" class="rpg-sk-btn named${cd ? ' cd' : ''}${q ? ' queued' : ''}" data-sk="${escapeHtml(id)}" aria-label="${escapeHtml(sk.name + (cd ? ' · ' + t('sk_cooldown', { n: cd }) : ''))}">
            <span class="rpg-sk-ic" aria-hidden="true">${SKILL_KIND_ICON[sk.effect.kind] || '✦'}</span><span class="rpg-sk-nm">${escapeHtml(sk.name)}</span>${cd ? `<small class="rpg-sk-wait">⏳${cd}</small>` : price ? `<small class="rpg-sk-pr">${escapeHtml(price)}</small>` : ''}</button>`;
    };
    const partners = skPartners();
    const html = `<span class="rpg-sk-row">${s.bar.map(btn).join('')}</span>`
        + (partners.length && s.taken.length ? `<button type="button" class="rpg-sk-btn combo${s.comboCd ? ' cd' : ''}${s.comboQueued ? ' queued' : ''}" data-combo="1" aria-label="${escapeHtml(t('sk_combo') + (s.comboCd ? ' · ' + t('sk_cooldown', { n: s.comboCd }) : ''))}" title="${escapeHtml(t('sk_combo'))}"><span class="rpg-sk-ic" aria-hidden="true">⚡</span>${s.comboCd ? `<span class="rpg-sk-cd">${s.comboCd}</span>` : ''}</button>` : '')
        + `<button type="button" class="rpg-sk-btn tree" data-tree="1" title="${escapeHtml(t('sk_tree'))}" aria-label="${escapeHtml(t('sk_tree'))}"><span class="rpg-sk-ic" aria-hidden="true">🌿</span>${skPoints() ? `<span class="rpg-sk-pt">${skPoints()}</span>` : ''}</button>`;
    if (bar.__html !== html) { bar.innerHTML = html; bar.__html = html; }
}

export function onSkillBarClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    e.preventDefault();
    if (b.dataset.tree) { openTreeWin(); return; }
    if (b.dataset.combo) { openComboPick(b); return; }
    if (b.dataset.sk) {
        hideSkTip();
        const sk = skillById(b.dataset.sk);
        if (sk && (sk.effect.kind === 'heal' || sk.effect.kind === 'shield') && skPartners().length) { openTargetPick(b, sk); return; }
        useSkill(b.dataset.sk);
    }
}

export function skDetailHtml(sk, st, pinned, s) {
    const acts = [];
    if (st === 'open') acts.push(`<button type="button" class="rpg-sk-main sm" data-take="${escapeHtml(sk.id)}">${escapeHtml(t('sk_take'))}</button>`);
    if (st === 'taken') acts.push(`<button type="button" class="rpg-sk-pinb${pinned ? ' on' : ''}" data-pin="${escapeHtml(sk.id)}" aria-pressed="${pinned ? 'true' : 'false'}" title="${escapeHtml(pinned ? t('sk_unpin') : t('sk_pin'))}" ${!pinned && s.bar.length >= SKILL_BAR_MAX ? 'disabled' : ''}>📌 ${escapeHtml(pinned ? t('sk_on_bar') : t('sk_pin'))}</button>`);
    return `<div class="rpg-sk-detail">${skTipHtml(sk, st)}${acts.length ? `<div class="rpg-sk-acts">${acts.join('')}</div>` : ''}</div>`;
}

export function treeSelect(id) {
    const w = document.getElementById('rpg-sk-win');
    if (!w || !w.querySelector('.rpg-sk-stage')) { renderTreeWin(); return; }
    rt.treeSel = id;
    w.querySelectorAll('.rpg-sk-node.sel').forEach(n => n.classList.remove('sel'));
    const old = w.querySelector('.rpg-sk-detail');
    if (!id) { if (old) old.remove(); return; }
    const node = w.querySelector(`.rpg-sk-node[data-node="${CSS.escape(id)}"]`);
    if (node) node.classList.add('sel');
    const sk = skillById(id), s = skState();
    if (!sk || !s) return;
    const html = skDetailHtml(sk, skStatus(id), s.bar.includes(id), s);
    if (old) { old.outerHTML = html; const n = w.querySelector('.rpg-sk-detail'); if (n) n.classList.add('still'); }
    else w.querySelector('.rpg-sk-stage').insertAdjacentHTML('afterend', html);
}

export function closeTreeWin() {
    rt.treeChoosing = false;
    const w = document.getElementById('rpg-sk-win');
    if (w) { w.classList.remove('show'); setTimeout(() => { const n = document.getElementById('rpg-sk-win'); if (n && !n.classList.contains('show')) n.remove(); }, 250); }
    document.removeEventListener('keydown', treeKey, true);
    rt.treeSel = null;
}

export function treeKey(e) {
    if (e.key === 'Escape' && document.getElementById('rpg-sk-win')) {
        e.stopPropagation();
        if (rt.treeSel) { rt.treeSel = null; renderTreeWin(); }
        else closeTreeWin();
    }
}

export function treeApply() {
    const p = document.querySelector('#rpg-sk-win .rpg-sk-plane');
    if (p) p.style.transform = `translate(${rt.treeView.x}px,${rt.treeView.y}px) scale(${rt.treeView.z})`;
}

export function treeFitZ() {
    const base = innerWidth < 640 ? 0.8 : 1, st = document.querySelector('#rpg-sk-win .rpg-sk-stage'), tr = myTree();
    if (!st || !tr || !st.clientWidth) return base;
    return Math.max(0.5, Math.min(base, st.clientWidth / (tr.branches.length * TREE_COL + 20)));
}

export function treeZoom(d) {
    rt.treeView.z = d === 0 ? treeFitZ() : Math.max(0.5, Math.min(1.8, rt.treeView.z + d * 0.15));
    if (d === 0) { rt.treeView.x = 0; rt.treeView.y = 0; }
    treeApply();
}

export function openTreeWin() {
    syncChat();
    if (!skillsOn()) { toastr.info(t('sk_off')); return; }
    let w = document.getElementById('rpg-sk-win');
    if (w && w.classList.contains('show')) { closeTreeWin(); return; }
    rt.treeView = { z: innerWidth < 640 ? 0.8 : 1, x: 0, y: 0 };
    rt.treeSel = null;
    renderTreeWin(undefined, true);
    try { if (!myTree() && rt.settings.skillClassesOn && !skClassBox().list.length && apiKey() && !rt.classBusy) suggestClasses(); } catch (e) { }
    w = document.getElementById('rpg-sk-win');
    rt.treeView.z = treeFitZ(); treeApply();
    requestAnimationFrame(() => w && w.classList.add('show'));
    document.addEventListener('keydown', treeKey, true);
}

export function treeLayout(tree) {
    const nb = tree.branches.length;
    const W = nb * TREE_COL, H = 4 * TREE_ROW + 30;
    const nodes = [];
    tree.branches.forEach((b, bi) => b.tiers.forEach((tier, ti) => tier.forEach((sk, si) => {
        nodes.push({ sk, bi, ti, si, x: bi * TREE_COL + TREE_COL / 2 + (si ? 44 : -44), y: H - 70 - (ti + 1) * TREE_ROW });
    })));
    return { W, H, nodes, root: { x: W / 2, y: H - 46 } };
}

export function craftsStripHtml() {
    let list = [];
    try { list = window.RPG && window.RPG.crafts && typeof window.RPG.crafts.list === 'function' ? window.RPG.crafts.list() : []; } catch (e) { list = []; }
    if (!Array.isArray(list) || !list.length) return '';
    const chips = list.slice(0, 8).map(c => {
        const lv = Math.max(1, Math.min(5, Number(c.level) || 1)), mx = Math.max(lv, Math.min(5, Number(c.max) || 5));
        const pips = Array.from({ length: mx }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
        return `<div class="rpg-sk-craft${c.pct ? ' has' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CRAFT_ICON[c.type] || CRAFT_ICON.merchant}</svg>
            <span class="rpg-sk-craft-in"><span class="rpg-sk-craft-n">${escapeHtml(c.skill)} <span class="rpg-sk-craft-p" aria-label="${lv}/${mx}">${pips}</span></span><span class="rpg-sk-craft-b">${escapeHtml(c.text || '')}</span></span></div>`;
    }).join('');
    return `<div class="rpg-sk-crafts" title="${escapeHtml(t('sk_crafts_t'))}"><span class="rpg-sk-crafts-l">${escapeHtml(t('sk_crafts'))}</span><div class="rpg-sk-crafts-row">${chips}</div></div>`;
}

export function skStagePan(stage) {
    stage.addEventListener('wheel', e => { e.preventDefault(); treeZoom(e.deltaY < 0 ? 1 : -1); }, { passive: false });
    stage.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('button')) return;
        const sx = e.clientX, sy = e.clientY, ox = rt.treeView.x, oy = rt.treeView.y;
        const tap = ev => { window.removeEventListener('pointerup', tap); if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5 && rt.treeSel) treeSelect(null); };
        window.addEventListener('pointerup', tap);
        stage.classList.add('panning');
        const move = ev => { rt.treeView.x = ox + ev.clientX - sx; rt.treeView.y = oy + ev.clientY - sy; treeApply(); };
        const up = () => { stage.classList.remove('panning'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
    stage.addEventListener('keydown', e => {
        const k = { ArrowLeft: [30, 0], ArrowRight: [-30, 0], ArrowUp: [0, 30], ArrowDown: [0, -30] }[e.key];
        if (k) { e.preventDefault(); rt.treeView.x += k[0]; rt.treeView.y += k[1]; treeApply(); }
        else if (e.key === '+' || e.key === '=') treeZoom(1);
        else if (e.key === '-') treeZoom(-1);
    });
    stage.addEventListener('pointerover', e => { const n = e.target.closest('[data-node]'); if (n && !rt.treeSel) showSkTip(n, n.dataset.node); });
    stage.addEventListener('pointerout', e => { if (e.target.closest('[data-node]')) hideSkTip(); });
}

export function skWinDrag(w) {
    w.addEventListener('pointerdown', e => {
        const h = e.target.closest('.rpg-sk-head');
        if (!h || e.button !== 0 || e.target.closest('button')) return;
        const r = w.getBoundingClientRect();
        const sx = e.clientX, sy = e.clientY;
        const move = ev => {
            w.style.left = Math.max(-r.width + 80, Math.min(innerWidth - 80, r.left + ev.clientX - sx)) + 'px';
            w.style.top = Math.max(0, Math.min(innerHeight - 40, r.top + ev.clientY - sy)) + 'px';
            w.style.right = 'auto'; w.style.bottom = 'auto'; w.style.margin = '0';
        };
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
}

export function renderTreeWin(flashId, create) {
    let w = document.getElementById('rpg-sk-win');
    if (!w) {
        if (!create) return;
        w = document.createElement('div');
        w.id = 'rpg-sk-win';
        w.className = 'rpg-sk-win';
        w.setAttribute('role', 'dialog');
        document.body.appendChild(w);
        w.addEventListener('click', onTreeClick);
        skWinDrag(w);
    }
    w.setAttribute('aria-label', t('sk_tree'));
    const tree = myTree();
    const s = skState();
    const pts = skPoints();
    w.style.setProperty('--skw', (tree && !rt.treeChoosing ? Math.max(580, tree.branches.length * TREE_COL + 40) : 580) + 'px');
    let body;
    if (!tree || rt.treeChoosing) {
        body = `<div class="rpg-sk-empty">
            <div class="rpg-sk-seed" aria-hidden="true">🌱</div>
            <p>${escapeHtml(!rt.settings.skillClassesOn ? t('sk_empty_plain') : tree ? t('sk_regrow') : t('sk_empty'))}</p>
            ${rt.settings.skillClassesOn ? skClassHtml() : ''}
            <button type="button" class="rpg-sk-main" data-make="1" ${rt.treeBusy ? 'disabled' : ''}>${rt.treeBusy ? `<i class="fa-solid fa-spinner fa-spin"></i> ${escapeHtml(t('sk_making'))}` : `🌿 ${escapeHtml(t('sk_make'))}`}</button>

            ${tree ? `<button type="button" class="rpg-sk-back" data-unchoose="1">← ${escapeHtml(t('sk_back_tree'))}</button>` : ''}</div>`;
    } else {
        const L = treeLayout(tree);
        const pos = {}; L.nodes.forEach(n => { pos[n.sk.id] = n; });
        const lines = [];
        L.nodes.forEach(n => {
            const st = skStatus(n.sk.id);
            const from = n.ti === 0 ? L.root : null;
            const link = (a, b, cls) => lines.push(`<path class="${cls}" d="M${a.x},${a.y} C${a.x},${(a.y + b.y) / 2} ${b.x},${(a.y + b.y) / 2} ${b.x},${b.y}"/>`);
            if (from) link(from, n, st === 'taken' ? 'on' : st === 'sealed' ? 'off' : '');
            else {
                [0, 1].forEach(k => {
                    const p = pos[`b${n.bi}t${n.ti - 1}s${k}`];
                    if (p && skStatus(p.sk.id) !== 'sealed') link(p, n, st === 'taken' && skStatus(p.sk.id) === 'taken' ? 'on' : st === 'sealed' ? 'off' : '');
                });
            }
        });
        const nodesHtml = L.nodes.map(n => {
            const st = skStatus(n.sk.id);
            const pinned = s && s.bar.includes(n.sk.id);
            return `<button type="button" class="rpg-sk-node ${st}${rt.treeSel === n.sk.id ? ' sel' : ''}${flashId === n.sk.id ? ' flash' : ''}" data-node="${escapeHtml(n.sk.id)}" style="left:${n.x - TREE_NODE / 2}px;top:${n.y - TREE_NODE / 2}px" aria-label="${escapeHtml(n.sk.name + ' · ' + t('sk_st_' + st))}">
                <span class="rpg-sk-ic" aria-hidden="true">${st === 'sealed' ? '🔒' : SKILL_KIND_ICON[n.sk.effect.kind]}</span>
                ${pinned ? '<span class="rpg-sk-pin" aria-hidden="true">📌</span>' : ''}
                <span class="rpg-sk-name">${escapeHtml(n.sk.name)}</span></button>`;
        }).join('');
        const heads = tree.branches.map((b, bi) => `<div class="rpg-sk-branch" style="left:${bi * TREE_COL}px;width:${TREE_COL}px"><span aria-hidden="true">${escapeHtml(b.icon)}</span> ${escapeHtml(b.name)}</div>`).join('');
        let panel = '';
        if (rt.treeSel) {
            const sk = skillById(rt.treeSel);
            const st = sk ? skStatus(sk.id) : '';
            if (sk) {
                const pinned = s.bar.includes(sk.id);
                panel = skDetailHtml(sk, st, pinned, s);
            }
        }
        body = `<div class="rpg-sk-stage" tabindex="0" aria-label="${escapeHtml(t('sk_stage'))}">
                <div class="rpg-sk-plane" style="width:${L.W}px;height:${L.H}px;transform:translate(${rt.treeView.x}px,${rt.treeView.y}px) scale(${rt.treeView.z})">
                    ${heads}
                    <svg class="rpg-sk-lines" width="${L.W}" height="${L.H}" aria-hidden="true">${lines.join('')}</svg>
                    <div class="rpg-sk-root" style="left:${L.root.x - 30}px;top:${L.root.y - 30}px" aria-hidden="true">✦</div>
                    ${nodesHtml}
                </div>
                <div class="rpg-sk-zoom"><button type="button" data-zoom="1" aria-label="${escapeHtml(t('sk_zoom_in'))}">+</button><button type="button" data-zoom="-1" aria-label="${escapeHtml(t('sk_zoom_out'))}">−</button><button type="button" data-zoom="0" aria-label="${escapeHtml(t('sk_zoom_fit'))}">⤢</button></div>
            </div>${panel}`;
    }
    const lvl = rt.settings.levelEnabled ? Math.max(1, Number(rt.state && rt.state.level) || 1) : 1;
    w.innerHTML = `
        <div class="rpg-sk-head">
            <span class="rpg-sk-title">🌿 ${escapeHtml(t('sk_tree'))} · ${escapeHtml(playerName())}${tree && tree.cls ? ` · ${escapeHtml(tree.cls)}` : ''}</span>
            ${tree ? `<span class="rpg-sk-pts${pts ? ' has' : ''}" title="${escapeHtml(t('sk_pts_t'))}">${escapeHtml(t('sk_pts', { n: pts }))}</span>` : ''}
            <button type="button" class="rpg-sk-x" data-close="1" aria-label="${escapeHtml(t('close'))}">✕</button>
        </div>
        ${body}
        ${tree && !rt.treeChoosing ? craftsStripHtml() : ''}
        ${tree && !rt.treeChoosing ? `<div class="rpg-sk-foot">
            <span>${escapeHtml(rt.settings.levelEnabled ? t('sk_lvl', { n: lvl }) : t('sk_lvl_off'))}${!skActiveNow() ? ' · ' + escapeHtml(t(rt.settings.skillsOnlyTrials ? 'sk_only_trials' : 'sk_off')) : ''}${tree.branches.length < SKILL_BRANCHES_MAX && skTreeFull(tree, s) && pts < SKILL_GROW_COST ? ' · ' + escapeHtml(t('sk_grow_soon', { n: SKILL_GROW_COST - pts })) : ''}</span>
            <span class="rpg-sk-foot-acts">
                ${canGrowBranch() ? `<button type="button" class="rpg-sk-grow" data-grow="1" title="${escapeHtml(t('sk_grow_t'))}" ${rt.treeBusy ? 'disabled' : ''}>＋ ${escapeHtml(t('sk_grow'))}</button>` : ''}
                <button type="button" class="rpg-sk-ghost" data-reset="1" ${s && s.taken.length ? '' : 'disabled'}>${escapeHtml(t('sk_reset'))}</button>
                <button type="button" class="rpg-sk-ghost" data-make="1" ${rt.treeBusy ? 'disabled' : ''}>${escapeHtml(t('sk_remake'))}</button>
            </span></div>` : ''}`;
    const stage = w.querySelector('.rpg-sk-stage');
    if (stage) skStagePan(stage);
}

export function onTreeClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.close) { closeTreeWin(); return; }
    if (b.dataset.zoom !== undefined) { treeZoom(Number(b.dataset.zoom)); return; }
    if (b.dataset.make) {
        if (myTree() && !rt.treeChoosing) { rt.treeChoosing = true; rt.treeSel = null; renderTreeWin(); return; }
        if (myTree() && !confirm(t('sk_remake_q'))) return;
        makeTree(); return;
    }
    if (b.dataset.grow) { growBranch(); return; }
    if (b.dataset.unchoose) { rt.treeChoosing = false; renderTreeWin(); return; }
    if (b.dataset.suggest) { suggestClasses(); return; }
    if (b.dataset.cls !== undefined) {
        const box = skClassBox(); const c = box.list[Number(b.dataset.cls)];
        if (!c) return;
        box.chosen = box.chosen && box.chosen.name === c.name ? null : { name: c.name, desc: c.desc };
        saveSettings();
        document.querySelectorAll('#rpg-sk-win .rpg-sk-cls').forEach(x => { const cc = box.list[Number(x.dataset.cls)]; const on = !!(cc && box.chosen && box.chosen.name === cc.name); x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        const own = document.querySelector('#rpg-sk-win .rpg-sk-own-in'); if (own && box.chosen) own.value = '';
        return;
    }
    if (b.dataset.reset) {
        if (!confirm(t('sk_reset_q'))) return;
        syncChat(); const s = skState(); if (s) { s.taken = []; s.bar = []; s.cd = {}; saveState(); }
        rt.treeSel = null; renderTreeWin(); renderSkillBar(); return;
    }
    if (b.dataset.node) { hideSkTip(); treeSelect(rt.treeSel === b.dataset.node ? null : b.dataset.node); return; }
    if (b.dataset.take) { const id = b.dataset.take; if (takeSkill(id)) toastr.success(skillById(id).name, t('sk_learned')); return; }
    if (b.dataset.pin) {
        syncChat(); const s = skState(); const id = b.dataset.pin;
        if (s.bar.includes(id)) s.bar = s.bar.filter(x => x !== id); else if (s.bar.length < SKILL_BAR_MAX) s.bar.push(id);
        saveState(); treeSelect(id); renderSkillBar();
        const node = document.querySelector(`#rpg-sk-win .rpg-sk-node[data-node="${CSS.escape(id)}"]`);
        if (node) { const has = node.querySelector('.rpg-sk-pin'); if (s.bar.includes(id) && !has) node.insertAdjacentHTML('beforeend', '<span class="rpg-sk-pin" aria-hidden="true">📌</span>'); else if (!s.bar.includes(id) && has) has.remove(); }
    }
}

export function installSkillDocListeners() {
    if (window.__rpgVitalsSkillDocListeners) return;
    window.__rpgVitalsSkillDocListeners = true;
    document.addEventListener('change', e => {
        const inp = e.target && e.target.closest ? e.target.closest('#rpg-sk-win .rpg-sk-own-in') : null;
        if (!inp) return;
        const v = skText(inp.value, 80);
        const box = skClassBox();
        box.chosen = v ? { name: v, desc: '' } : (box.chosen && box.list.some(c => c.name === box.chosen.name) ? box.chosen : null);
        saveSettings();
        document.querySelectorAll('#rpg-sk-win .rpg-sk-cls').forEach(b => { const c = box.list[Number(b.dataset.cls)]; const on = !!(c && box.chosen && box.chosen.name === c.name); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    });
    document.addEventListener('keydown', e => {
        if (e.target && e.target.closest && e.target.closest('#rpg-sk-win .rpg-sk-own-in')) {
            e.stopPropagation();
            if (e.key === 'Enter') e.target.blur();
        }
    }, true);
}
