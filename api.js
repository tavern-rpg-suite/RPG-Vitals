import { extension_settings } from '../../../extensions.js';
import { MODULE_NAME, KEY_SOURCES } from './constants.js';
import { rt } from './state.js';

/* What small local models get wrong in a long JSON answer, put right before reading it:
   quotes inside a text ("a "ghost" walks"), line breaks inside a text, // comments,
   a missing comma between two items. Only the punctuation is touched, never the words. */
export function skRepairJson(src) {
    const t0 = String(src || '');
    let out = '', inS = false, q = '"', isKey = false, k = 0;
    const stack = [];   // the open { and [ around
    const nextSolid = j => { while (j < t0.length && /\s/.test(t0[j])) j++; return j; };
    for (; k < t0.length; k++) {
        const c = t0[k];
        if (inS) {
            if (c === '\\') { if (t0[k + 1] === "'") out += "'"; else out += c + (t0[k + 1] ?? ''); k++; continue; }
            if (c === '"' && q === "'") { out += '\\"'; continue; }                 // 'say "no"' -> "say \"no\""
            if (isKey && (c === ':' || c === '\n')) { inS = false; out += '"' + (c === ':' ? ':' : '\n'); continue; }   // "fatigue: 5  -> "fatigue": 5
            if (c === q) {
                const j = nextSolid(k + 1), d = t0[j];
                // a real closing quote is followed by , : } ] or the end; a quote then a new line then "..." is a missing comma
                const after = d === ',' || d === ':' ? t0[nextSolid(j + 1)] : '';
                const inObjVal = !isKey && stack[stack.length - 1] === '{';
                const keyNext = () => /^\s*(["'][^"'\n]{1,40}["']|["']?[A-Za-z_]\w{0,40})\s*:/.test(t0.slice(j + 1, j + 60)) || /^\s*[}\]]/.test(t0.slice(j + 1, j + 8));
                const lit = /^(true|false|null)(?![\w])/.test(t0.slice(nextSolid(j + 1), nextSolid(j + 1) + 6));
                const ends = j >= t0.length || '}]'.includes(d)
                    || (d === ',' && (inObjVal ? keyNext() : (after === undefined || '"\'{[}]/'.includes(after))))
                    || (d === ':' && !inObjVal && (after === undefined || /["'{\[\d\-]/.test(after) || lit))
                    || (d === '"' && /[\r\n]/.test(t0.slice(k + 1, j)));
                if (ends) { inS = false; out += '"'; }
                else out += q === '"' ? '\\"' : "'";
                continue;
            }
            if (c === '\n') { out += '\\n'; continue; }
            if (c === '\r') continue;
            if (c === '\t') { out += ' '; continue; }
            out += c; continue;
        }
        // a name without quotes ({name: "x", cost: {...}}) gets them
        if (/[A-Za-z_]/.test(c) && stack[stack.length - 1] === '{' && /[{,]$/.test(out.replace(/\s+$/, ''))) {
            const m = /^[A-Za-z_]\w{0,40}/.exec(t0.slice(k, k + 42));
            if (m && t0[nextSolid(k + m[0].length)] === ':') { out += '"' + m[0] + '"'; k += m[0].length - 1; continue; }
        }
        if (c === '/' && t0[k + 1] === '/') { while (k < t0.length && t0[k] !== '\n') k++; out += '\n'; continue; }
        if (c === '/' && t0[k + 1] === '*') { const e = t0.indexOf('*/', k + 2); k = e < 0 ? t0.length : e + 1; continue; }
        if (c === '"' || c === "'") {
            const prev = out.replace(/\s+$/, '').slice(-1);
            q = c; isKey = stack[stack.length - 1] === '{' && prev !== ':';
            if (prev && /["}\]\w]/.test(prev) && /\s$/.test(out)) out = out.replace(/\s+$/, '') + ',' + out.match(/\s+$/)[0];
            inS = true; out += '"'; continue;
        }
        if (c === '}' || c === ']') stack.pop();
        if (c === '{' || c === '[') {
            stack.push(c);
            const prev = out.replace(/\s+$/, '').slice(-1);
            if (prev && '"}]'.includes(prev)) out = out.replace(/\s+$/, '') + ',' + (out.match(/\s+$/) || [''])[0];
        }
        out += c;
    }
    return out;
}

/* An answer that stopped in the middle (a local model out of room): everything up to the last finished
   object or list is kept and the open brackets are closed. A half-written skill is simply left out. */
export function skCutJson(text) {
    const stack = [];
    let inS = false, esc = false, cut = -1, cutStack = null;
    for (let k = 0; k < text.length; k++) {
        const c = text[k];
        if (inS) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inS = false; continue; }
        if (c === '"') inS = true;
        else if (c === '{' || c === '[') stack.push(c);
        else if (c === '}' || c === ']') { stack.pop(); cut = k + 1; cutStack = stack.slice(); }
    }
    if (cut < 0 || !cutStack) return null;
    let body = text.slice(0, cut).replace(/,\s*$/, '');
    for (let k = cutStack.length - 1; k >= 0; k--) body += cutStack[k] === '{' ? '}' : ']';
    body = body.replace(/,\s*\{\s*\.\.\.\s*\}/g, '').replace(/,\s*([}\]])/g, '$1');
    try { return JSON.parse(body); } catch (e) { return null; }
}

export function skLooseJson(text) {
    let src = String(text || '').replace(/^\s*```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    const open = src.search(/[{[]/);
    if (open > 0) src = src.slice(open);
    let t0 = skRepairJson(src);
    const i = t0.indexOf('{');
    if (i < 0) return null;
    let depth = 0, inS = false, esc = false, end = -1;
    for (let k = i; k < t0.length; k++) {
        const c = t0[k];
        if (inS) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inS = false; continue; }
        if (c === '"') inS = true;
        else if (c === '{' || c === '[') depth++;
        else if (c === '}' || c === ']') { depth--; if (depth === 0) { end = k; break; } }
    }
    if (end < 0) return skCutJson(t0.slice(i));
    const body = t0.slice(i, end + 1).replace(/,\s*\{\s*\.\.\.\s*\}/g, '').replace(/,\s*([}\]])/g, '$1');
    try { return JSON.parse(body); } catch (e) { return null; }
}

/* ------------------------------------------------------------
   ENDPOINT HANDLING — reaching the server only. Nothing about vitals, damage,
   hunger, combat or any prompt changes here.
   ------------------------------------------------------------ */
export function normalizeBase(url) {
    let u = String(url || '').trim().replace(/\s+/g, '');
    if (!u) return u;
    u = u.replace(/\/+$/, '');
    u = u.replace(/\/(chat\/completions|completions|images|images\/generations|embeddings)$/i, '');
    if (!/\/v\d+($|\/)/i.test(u)) u += '/v1';
    return u;
}

export function isLocalEndpoint(url) {
    const u = String(url || '').toLowerCase();
    if (!u) return false;
    return /(^|\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|host\.docker\.internal)([:/]|$)/.test(u)
        || /:(5001|5000|8080|8000|1234|11434|5002)(\/|$)/.test(u)
        || /192\.168\.|10\.\d+\.|172\.(1[6-9]|2\d|3[01])\./.test(u);
}

export function wantsStrictJson(url) {
    if (rt.settings.strictJson === false) return false;
    return !isLocalEndpoint(url);
}

export function borrowedRaw() {
    for (const src of KEY_SOURCES) {
        if (src === MODULE_NAME) continue;
        try {
            const x = extension_settings[src];
            if (x && x.apiKey && x.model) return { url: x.baseUrl, key: x.apiKey, model: x.model, from: src };
        } catch (e) { /* a neighbour with broken settings must not break us */ }
    }
    return { url: '', key: '', model: '', from: null };
}

export function apiConf() {
    const own = String(rt.settings.baseUrl || '').trim();
    const ownKey = String(rt.settings.apiKey || '').trim();
    const ownModel = String(rt.settings.model || '').trim();
    if (own) {
        const local = isLocalEndpoint(own);
        const b = (ownKey && ownModel) ? { key: '', model: '', from: null } : borrowedRaw();
        return {
            url: own,
            key: ownKey || (local ? 'local' : b.key),
            model: ownModel || (local ? '' : b.model),
            from: ownKey ? null : (local ? null : b.from)
        };
    }
    if (ownKey && ownModel) return { url: '', key: ownKey, model: ownModel, from: null };
    const b = borrowedRaw();
    return b.key ? b : { url: '', key: ownKey, model: ownModel, from: null };
}

export function apiKey() { return apiConf().key || ''; }
export function apiUrl() { return normalizeBase(apiConf().url) || 'https://openrouter.ai/api/v1'; }
export function apiModel() { return apiConf().model || ''; }
export function borrowedFrom() { return apiConf().from; }

export async function callAI(systemPrompt, userPrompt, opts) {
    if (!apiKey()) throw new Error('API key is not set!');
    const endpointUrl = apiUrl() + '/chat/completions';
    const tries = opts && opts.once ? 1 : 2;   // a long answer is not asked for twice behind the caller's back
    const isRawText = !!(opts && opts.rawText);
    for (let i = 0; i < tries; i++) {
        try {
            const response = await fetch(endpointUrl, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${apiKey().trim()}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: apiModel(),
                    messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
                    temperature: rt.settings.temperature,
                    ...(opts && opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
                    ...(!isRawText && wantsStrictJson(endpointUrl) ? { response_format: { type: 'json_object' } } : {})
                })
            });
            if ((response.status === 429 || response.status === 503) && i === 0) {
                await new Promise(r => setTimeout(r, 2000));
                continue;
            }
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            const ch0 = (data.choices && data.choices[0]) || {};
            const msg0 = ch0.message || {};
            // a thinking model may leave "content" empty and put everything in its reasoning; a plain completion server answers in "text"
            const content = String(msg0.content || ch0.text || msg0.reasoning_content || msg0.reasoning || '').trim();
            if (opts) {
                opts.raw = content;
                opts.finish = String(ch0.finish_reason || '');
                opts.usage = data.usage && typeof data.usage === 'object' ? data.usage : null;
            }
            if (isRawText) {
                const m = content.match(/\{[\s\S]*\}/);
                if (m) {
                    try { return JSON.parse(m[0]); } catch (e) { /* return plain text below */ }
                }
                return content;
            }
            if (opts && opts.lenient) return skLooseJson(content);   // not JSON at all: null, the caller says why
            const m = content.match(/\{[\s\S]*\}/);
            try {
                return JSON.parse(m ? m[0] : content);
            } catch (err) {
                const repaired = skLooseJson(content);
                if (repaired != null) return repaired;
                throw err;
            }
        } catch (e) { if (i === tries - 1) throw e; }
    }
}
