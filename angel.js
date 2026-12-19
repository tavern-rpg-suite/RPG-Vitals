import { getContext } from '../../../extensions.js';
import { saveChatDebounced } from '../../../../script.js';
import { ANG_WINGS, ANG_FLAME, ANG_TICK, ANG_CROSS, ANG_LETTERS } from './constants.js';
import { ANGEL_MOODS, ANGEL_PROMPT, ANGEL_FALLBACK } from './prompts.js';
import { rt, hooks, genId, escapeHtml, t, saveState, ownsChat, clampHp } from './state.js';
import { callAI } from './api.js';

export function angelFallbackTrial() {
    const src = ANGEL_FALLBACK[rt.settings.language === 'ru' ? 'ru' : 'en'];
    const pool = src.questions.slice();
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const picked = pool.slice(0, 5).map(q => {
        const right = q.options[q.answer];
        const opts = q.options.slice();
        for (let i = opts.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [opts[i], opts[j]] = [opts[j], opts[i]];
        }
        return { q: q.q, options: opts, answer: opts.indexOf(right), note: q.note };
    });
    return {
        name: src.name, greeting: src.greeting, onWin: src.onWin, onLose: src.onLose,
        questions: picked, allowed: 2
    };
}

export function angelUsedKey() { return 'angelUsed'; }

export function angelAvailable() {
    if (!rt.settings.angelEnabled) return false;
    if (!rt.state) return false;
    if (rt.state[angelUsedKey()]) return false;
    return true;
}

export function angelCheckDeath() {
    if (!rt.settings.angelEnabled || !rt.state) return;
    if ((rt.state.hp | 0) > 0) return;
    if (rt.angelState) return;
    if (rt.state[angelUsedKey()]) { rt.angelState = { done: 'again' }; angelRender(); return; }
    angelBegin();
}

export function angelSceneText() {
    try {
        const chat = getContext().chat || [];
        const depth = Math.max(2, Math.min(30, rt.settings.angelDepth || 6));
        return chat.slice(-depth).filter(m => m && !m.is_system)
            .map(m => `${m.name || ''}: ${String(m.mes || '').replace(/\s+/g, ' ').trim()}`)
            .join('\n').slice(0, 2500);
    } catch (e) { return ''; }
}

export function angelCardText() {
    try {
        const ctx = getContext();
        const ch = ctx.characters?.[ctx.characterId];
        if (!ch) return '';
        return [ch.name, ch.description, ch.personality, ch.scenario]
            .filter(Boolean).join('\n').slice(0, 2000);
    } catch (e) { return ''; }
}

export function angelSanitize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const a = raw.angel || {};
    const qs = Array.isArray(raw.questions) ? raw.questions : null;
    if (!qs) return null;

    const clean = [];
    for (const q of qs) {
        if (!q || typeof q.q !== 'string' || !q.q.trim()) continue;
        const opts = Array.isArray(q.options) ? q.options.map(o => String(o ?? '').trim()).filter(Boolean) : [];
        if (opts.length < 2) continue;
        if (new Set(opts).size !== opts.length) continue;
        let ans = Number(q.answer);
        if (!Number.isInteger(ans) || ans < 0 || ans >= opts.length) continue;
        clean.push({ q: q.q.trim(), options: opts, answer: ans, note: String(q.note ?? '').trim() });
        if (clean.length === 5) break;
    }
    if (clean.length < 3) return null;

    return {
        name: String(a.name ?? '').trim() || (rt.settings.language === 'ru' ? 'Ангел' : 'The Angel'),
        greeting: String(a.greeting ?? '').trim(),
        onWin: String(a.onWin ?? '').trim(),
        onLose: String(a.onLose ?? '').trim(),
        questions: clean,
        allowed: Math.max(1, clean.length - 3)
    };
}

export async function angelBegin() {
    const myChat = getContext().chatId;
    rt.angelState = { data: null, idx: 0, wrong: 0, answered: false, loading: true };
    angelRender();

    const ru = rt.settings.language === 'ru';
    const mood = ANGEL_MOODS[Math.floor(Math.random() * ANGEL_MOODS.length)];
    const gender = Math.random() < 0.5 ? (ru ? 'мужской' : 'male') : (ru ? 'женский' : 'female');

    const sys = ANGEL_PROMPT
        .replace('{gender}', gender)
        .replace('{mood}', ru ? mood.ru : mood.en)
        .replace('{lang}', ru ? 'Russian' : 'English')
        .replace('{scene}', angelSceneText() || '(no scene)')
        .replace('{card}', angelCardText() || '(no card)');

    try {
        const out = await callAI(sys, ru ? 'Составь испытание.' : 'Write the trial.');
        if (!ownsChat(myChat)) { rt.angelState = null; return; }
        const data = angelSanitize(out);
        if (!data) throw new Error('unusable answer');
        rt.angelState = { data, idx: 0, wrong: 0, answered: false, loading: false };
    } catch (e) {
        console.error('[RPG Vitals] angel trial failed, using the written one:', e);
        if (!ownsChat(myChat)) { rt.angelState = null; return; }
        rt.angelState = { data: angelFallbackTrial(), idx: 0, wrong: 0, answered: false, loading: false };
        toastr.info(t('angel_offline'));
    }
    angelRender();
}

export function angelAnswer(i) {
    const st = rt.angelState;
    if (!st || !st.data || st.answered || st.busy) return;
    const q = st.data.questions[st.idx];
    st.answered = true;
    st.lastRight = (i === q.answer);
    st.picked = i;
    if (!st.lastRight) st.wrong++;
    angelRender();
}

export function angelNext() {
    const st = rt.angelState;
    if (!st || !st.data || st.busy) return;
    st.busy = true;
    if (st.wrong > st.data.allowed) return angelLose();
    st.idx++;
    if (st.idx >= st.data.questions.length) return angelWin();
    st.answered = false; st.picked = -1; st.busy = false;
    angelRender();
}

export function angelSay(text) {
    try {
        const ctx = getContext();
        const chat = ctx.chat;
        if (!chat) return;
        chat.push({
            name: 'System', is_user: false, is_system: false, is_name: false,
            send_date: Date.now(), mes: text, extra: { rpg_vitals_angel: true }
        });
        if (typeof ctx.addOneMessage === 'function') ctx.addOneMessage(chat[chat.length - 1]);
        saveChatDebounced();
    } catch (e) { console.error('[RPG Vitals] angel message failed:', e); }
}

export function angelWin() {
    const st = rt.angelState;
    const d = st && st.data;
    rt.state[angelUsedKey()] = true;

    rt.state.hp = Math.min(20, rt.state.maxHp || 100);
    clampHp();
    if (!Array.isArray(rt.state.buffs)) rt.state.buffs = [];
    rt.state.buffs.push({
        id: genId(),
        name: t('angel_buff_name'),
        effect: t('angel_buff_eff'),
        kind: 'buff',
        duration: 10
    });
    saveState();
    hooks.buildInjection?.();

    angelSay(`[${t('angel_chat_win', { name: d ? d.name : '' })}${d && d.onWin ? '\n' + d.onWin : ''}]`);

    rt.angelState = { done: 'win', data: d };
    angelRender();
    hooks.renderPanel?.();
}

export function angelLose() {
    const st = rt.angelState;
    rt.state[angelUsedKey()] = true;
    saveState();
    hooks.buildInjection?.();
    rt.angelState = { done: 'lose', data: st && st.data };
    angelRender();
    hooks.renderPanel?.();
}

export function angelClose() {
    rt.angelState = null;
    rt.angelDrawn = false;
    const el = document.getElementById('rpg-angel');
    if (el) el.remove();
}

export async function angelNewChat() {
    try {
        const ctx = getContext();
        if (typeof ctx.executeSlashCommandsWithOptions === 'function') {
            await ctx.executeSlashCommandsWithOptions('/newchat');
        } else if (typeof ctx.executeSlashCommands === 'function') {
            await ctx.executeSlashCommands('/newchat');
        } else {
            toastr.info(t('angel_newchat_manual'));
        }
    } catch (e) {
        console.error('[RPG Vitals] new chat failed:', e);
        toastr.info(t('angel_newchat_manual'));
    }
    angelClose();
}

export function angelWire(el) {
    el.querySelectorAll('[data-ang]').forEach(b => {
        b.addEventListener('click', () => {
            const what = b.dataset.ang;
            if (what === 'pick') angelAnswer(parseInt(b.dataset.i, 10));
            else if (what === 'next') angelNext();
            else if (what === 'new') angelNewChat();
            else angelClose();
        });
    });
}

export function angelRender() {
    let el = document.getElementById('rpg-angel');
    if (!rt.angelState) { if (el) el.remove(); rt.angelDrawn = false; return; }

    if (!el) {
        el = document.createElement('div');
        el.id = 'rpg-angel';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        document.body.appendChild(el);
        rt.angelDrawn = false;
    }
    el.classList.toggle('ang-quiet', rt.angelDrawn);
    rt.angelDrawn = true;

    const st = rt.angelState;
    const d = st.data;
    const head = (title, name) => `<div class="ang-crest">${ANG_WINGS}</div>
        ${title ? `<div class="ang-title ang-bleed">${escapeHtml(title)}</div>` : ''}
        ${name ? `<div class="ang-name">${escapeHtml(name)}</div>` : ''}`;
    const sheet = (cls, inner) => `<div class="ang-dim"></div>
        <div class="ang-card ${cls}"><i class="ang-corner tl"></i><i class="ang-corner tr"></i><i class="ang-corner bl"></i><i class="ang-corner br"></i>${inner}</div>`;
    const btn = (kind, act, icon, label) => `<button class="ang-btn ${kind}" data-ang="${act}"><i class="fa-solid ${icon}" aria-hidden="true"></i><span>${escapeHtml(label)}</span></button>`;

    if (st.loading) {
        el.innerHTML = sheet('ang-wait', `${head(t('angel_dead'), '')}
            <div class="ang-sub">${escapeHtml(t('angel_waiting'))}</div>`);
        return;
    }

    if (st.done === 'win') {
        el.innerHTML = sheet('ang-good', `${head('', d ? d.name : '')}
                ${d && d.onWin ? `<div class="ang-speech">${escapeHtml(d.onWin)}</div>` : ''}
                <div class="ang-verdict">${escapeHtml(t('angel_spared'))}</div>
                <div class="ang-actions">${btn('ok', 'close', 'fa-feather', t('angel_back'))}</div>`);
        angelWire(el);
        return;
    }

    if (st.done === 'again' || st.done === 'lose') {
        const speech = st.done === 'again' ? t('angel_again') : (d && d.onLose ? d.onLose : '');
        el.innerHTML = sheet('ang-lost', `${head(t('angel_dead'), st.done === 'lose' && d ? d.name : '')}
                ${speech ? `<div class="ang-speech">${escapeHtml(speech)}</div>` : ''}
                <div class="ang-actions">
                    ${btn('ghost', 'close', 'fa-hourglass-end', t('angel_stay'))}
                    ${btn('danger', 'new', 'fa-rotate-left', t('angel_restart'))}
                </div>
                <div class="ang-note">${escapeHtml(t('angel_kept'))}</div>`);
        angelWire(el);
        return;
    }

    const q = d.questions[st.idx];
    const left = d.allowed - st.wrong;
    const opts = q.options.map((o, i) => {
        let cls = '', mark = escapeHtml(ANG_LETTERS[rt.settings.language === 'ru' ? 'ru' : 'en'][i] || String(i + 1));
        if (st.answered) {
            if (i === q.answer) { cls = 'right'; mark = ANG_TICK; }
            else if (i === st.picked) { cls = 'wrong'; mark = ANG_CROSS; }
            else cls = 'rest';
        }
        return `<button class="ang-opt ${cls}" data-ang="pick" data-i="${i}" ${st.answered ? 'disabled' : ''}><span class="ang-key">${mark}</span><span class="ang-otext">${escapeHtml(o)}</span></button>`;
    }).join('');
    const pips = d.questions.map((_, i) => `<i class="${i < st.idx ? 'past' : (i === st.idx ? 'now' : '')}"></i>`).join('');
    const flames = Array.from({ length: d.allowed }, (_, i) => `<span class="ang-flame ${i < left ? 'lit' : 'out'}">${ANG_FLAME}</span>`).join('');
    const last = st.wrong > d.allowed || st.idx + 1 >= d.questions.length;

    el.innerHTML = sheet('', `${head(t('angel_dead'), d.name)}
            ${st.idx === 0 && d.greeting ? `<div class="ang-speech">${escapeHtml(d.greeting)}</div>` : ''}
            <div class="ang-meta">
                <span class="ang-prog"><span class="ang-pips">${pips}</span>${escapeHtml(t('angel_q', { n: st.idx + 1, of: d.questions.length }))}</span>
                <span class="ang-lives ${left <= 0 ? 'last' : ''}"><span class="ang-flames">${flames}</span>${escapeHtml(t('angel_left', { n: Math.max(0, left) }))}</span>
            </div>
            <div class="ang-q">${escapeHtml(q.q)}</div>
            <div class="ang-opts">${opts}</div>
            ${st.answered ? `${q.note ? `<div class="ang-note ${st.lastRight ? 'ok' : 'bad'}">${escapeHtml(q.note)}</div>` : ''}
                <div class="ang-actions">${btn('ok', 'next', last ? 'fa-scale-balanced' : 'fa-arrow-right', last ? t('angel_verdict') : t('angel_next'))}</div>` : ''}`);
    angelWire(el);
    const focus = st.answered ? el.querySelector('[data-ang="next"]') : null;
    if (focus) try { focus.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
}
