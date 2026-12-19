import { SKILL_CLASS_DEFAULT, SKILL_TREE_DEFAULT, SKILL_USE_DEFAULT, SKILL_COMBO_DEFAULT } from './prompts.js';
import { rt, escapeHtml, t, saveSettings, loadState, saveState } from './state.js';
import { personaKey, rollPlayerTraits, playerTraits, cycleState, playerCycleInfo, syncCycleEffect, endPlayerPregnancy } from './cycle.js';
import { skNum } from './skills.js';
import { renderSkillBar, renderTreeWin, closeTreeWin } from './skills-ui.js';
import { angelRender, angelClose } from './angel.js';
import { buildInjection } from './analyze.js';
import { renderButton, renderPanel } from './panel.js';

export function settingsHtml() {
    const sub = (title, body) => `
            <div class="rpg-vit-sub">
                <div class="rpg-vit-subhead">${title}</div>${body}
            </div>`;
    const num = (label, id, attrs) => `<div class="rpg-vit-srow"><label for="${id}">${label}</label><input type="number" id="${id}" class="text_pole" ${attrs}></div>`;
    const chk = (id, label, extra = '') => `<label class="checkbox_label"${extra}><input type="checkbox" id="${id}"> <span>${label}</span></label>`;
    return `
<div class="extension_settings rpg-vit-settings">
    <div class="inline-drawer">
        <div class="rpg-vit-toggle inline-drawer-header" style="cursor: pointer;">
            <b><i class="fa-solid fa-heart-pulse"></i> ${t('set_title')}</b>
            <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content" style="display: none; padding-top: 6px;">
            <div class="rpg-vit-top">
                ${chk('rpg-vit-enabled', t('set_enable'))}
                <select id="rpg-vit-lang" class="text_pole" title="${escapeHtml(t('set_lang'))}" aria-label="${escapeHtml(t('set_lang'))}">
                    <option value="en">English</option>
                    <option value="ru">Русский</option>
                </select>
            </div>
            ${sub(`🔌 ${t('sec_api')}`, `
                <input type="text" id="rpg-vit-url" class="text_pole" placeholder="${escapeHtml(t('set_url'))} https://openrouter.ai/api/v1" aria-label="${escapeHtml(t('set_url'))}">
                <input type="password" id="rpg-vit-key" class="text_pole" placeholder="${escapeHtml(t('set_key'))} sk-..." aria-label="${escapeHtml(t('set_key'))}">
                <input type="text" id="rpg-vit-model" class="text_pole" placeholder="${escapeHtml(t('set_model'))} google/gemma-4-31b-it" aria-label="${escapeHtml(t('set_model'))}">`)}
            ${sub(`❤️ ${t('sec_health')}`, `
                ${num(t('set_maxhp'), 'rpg-vit-maxhp', 'min="1"')}
                ${num(t('set_depth'), 'rpg-vit-depth', 'min="0"')}
                ${chk('rpg-vit-inchat', t('set_inchat'))}
                ${chk('rpg-vit-stack', t('set_stack'))}
                ${chk('rpg-vit-autoexpire', t('set_autoexpire'))}
                <div class="rpg-vit-in">${num(t('set_autoexpire_max'), 'rpg-vit-autoexpire-max', 'min="1" max="200"')}</div>
                ${chk('rpg-vit-gm', t('set_gm'))}`)}
            ${sub(`🍖 ${t('sec_hunger')}`, `
                ${chk('rpg-vit-hunger-en', t('set_hunger'))}
                <div class="rpg-vit-in">
                    ${num(t('set_hunger_every'), 'rpg-vit-hunger-every', 'min="1"')}
                    ${num(t('set_hunger_amount'), 'rpg-vit-hunger-amt', 'min="1"')}
                    ${num(t('set_starve_dmg'), 'rpg-vit-starve-dmg', 'min="0"')}
                </div>`)}
            ${sub(`🧬 ${t('sec_extra')}`, `
                ${chk('rpg-vit-level-en', t('set_level'))}
                ${chk('rpg-vit-mana-en', t('set_mana'))}
                ${chk('rpg-vit-fatigue-en', t('set_fatigue'))}`)}
            ${sub(`🌸 ${t('sec_body')}`, `
                <div class="rpg-vit-srow"><label for="rpg-vit-psex">${t('set_psex')}</label><select id="rpg-vit-psex" class="text_pole">
                    <option value="">${t('psex_none')}</option><option value="f">${t('psex_f')}</option><option value="m">${t('psex_m')}</option><option value="x">${t('psex_x')}</option></select></div>
                <div class="rpg-vit-fem">
                    ${chk('rpg-vit-pcycle', t('set_pcycle'))}
                    <div class="rpg-vit-in">
                        <div class="rpg-vit-note" id="rpg-vit-prolls"></div>
                        ${num(t('set_pday'), 'rpg-vit-pday', 'min="1" max="40"')}
                        ${chk('rpg-vit-ppill', t('set_ppill'))}
                        ${chk('rpg-vit-ppreg', t('set_ppreg'))}
                        <div class="rpg-vit-in">${chk('rpg-vit-phide', t('set_phide'))}</div>
                        <button type="button" class="menu_button rpg-vit-reroll" id="rpg-vit-pend" style="display:none;">${t('set_pend')}</button>
                        ${num(t('set_pevery'), 'rpg-vit-pevery', 'min="4" max="200"')}
                        <button type="button" class="menu_button rpg-vit-reroll" id="rpg-vit-preroll">🎲 ${t('set_preroll')}</button>
                    </div>
                </div>`)}
            ${sub(`🔍 ${t('sec_scan')}`, `
                ${chk('rpg-vit-autodetect', t('set_autodetect'))}
                <div class="rpg-vit-in">
                    ${chk('rpg-vit-intimacy', t('set_intimacy'))}
                    <div class="rpg-vit-note">${t('set_intimacy_hint')}</div>
                </div>`)}
            ${sub(`⚔️ ${t('sec_combat')}`, `
                ${chk('rpg-vit-combat-auto', t('set_combat_auto'))}
                <div class="rpg-vit-in">${num(t('set_combat_scan'), 'rpg-vit-combat-scan', 'min="1" max="10"')}</div>
                ${chk('rpg-vit-combat-inject', t('set_combat_inject'))}
                <div class="rpg-vit-in">${num(t('set_combat_depth'), 'rpg-vit-combat-depth', 'min="0"')}</div>`)}
            ${sub(`🌿 ${t('sec_skills')}`, `
                ${chk('rpg-vit-sk-en', t('set_sk_en'))}
                <div class="rpg-vit-in">
                    ${chk('rpg-vit-sk-trials', t('set_sk_trials'))}
                    ${chk('rpg-vit-sk-classes', t('set_sk_classes'))}
                    <div class="rpg-vit-in">
                        ${chk('rpg-vit-sk-scancard', t('set_sk_scancard'))}
                        ${chk('rpg-vit-sk-scanlore', t('set_sk_scanlore'))}
                    </div>
                    ${num(t('set_sk_depth'), 'rpg-vit-sk-depth', 'min="0" max="50"')}
                    <div class="rpg-vit-srow"><label for="rpg-vit-sk-branches">${t('set_sk_branches')}</label><select id="rpg-vit-sk-branches" class="text_pole">${[2, 3, 4, 5, 6].map(n => `<option value="${n}">${n}</option>`).join('')}</select></div>
                    <div class="inline-drawer rpg-vit-skp">
                        <div class="inline-drawer-toggle inline-drawer-header"><b>📝 ${t('set_sk_prompts')}</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
                        <div class="inline-drawer-content" style="display:none;">
                            <div class="rpg-vit-skp-h"><label for="rpg-vit-sk-p-class">${t('set_sk_p_class')}</label><button type="button" class="rpg-vit-sk-reset" data-for="skillClassPrompt" title="${t('set_sk_reset')}"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> ${t('set_sk_reset')}</button></div>
                            <textarea id="rpg-vit-sk-p-class" class="text_pole" rows="7"></textarea>
                            <div class="rpg-vit-skp-h"><label for="rpg-vit-sk-p-tree">${t('set_sk_p_tree')}</label><button type="button" class="rpg-vit-sk-reset" data-for="skillPrompt" title="${t('set_sk_reset')}"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> ${t('set_sk_reset')}</button></div>
                            <textarea id="rpg-vit-sk-p-tree" class="text_pole" rows="8"></textarea>
                            <div class="rpg-vit-skp-h"><label for="rpg-vit-sk-p-use">${t('set_sk_p_use')}</label><button type="button" class="rpg-vit-sk-reset" data-for="skillUseLine" title="${t('set_sk_reset')}"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> ${t('set_sk_reset')}</button></div>
                            <textarea id="rpg-vit-sk-p-use" class="text_pole" rows="3"></textarea>
                            <div class="rpg-vit-skp-h"><label for="rpg-vit-sk-p-combo">${t('set_sk_p_combo')}</label><button type="button" class="rpg-vit-sk-reset" data-for="skillComboLine" title="${t('set_sk_reset')}"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> ${t('set_sk_reset')}</button></div>
                            <textarea id="rpg-vit-sk-p-combo" class="text_pole" rows="3"></textarea>
                        </div>
                    </div>
                </div>`)}
            ${sub(`🕯️ ${t('sec_angel')}`, `
                ${chk('rpg-vit-angel', t('angel_set'))}
                <div class="rpg-vit-note">${t('angel_hint')}</div>
                ${num(t('angel_depth'), 'rpg-vit-angel-depth', 'min="2" max="30" step="1"')}`)}
        </div>
    </div>
</div>`;
}

export function setupUI() {
    $('#extensions_settings').append(settingsHtml());
    $('.rpg-vit-settings .rpg-vit-toggle').on('click', function () {
        $(this).next('.inline-drawer-content').slideToggle();
        $(this).find('.inline-drawer-icon').toggleClass('down up');
    });
    $('#rpg-vit-enabled').prop('checked', rt.settings.enabled).on('change', function () {
        rt.settings.enabled = this.checked;
        saveSettings();
        renderButton();
        loadState();
        buildInjection();
        renderSkillBar();
        if (!rt.settings.enabled) {
            $('#rpg-vit-modal').removeClass('visible');
            closeTreeWin();
            angelClose();
        }
    });
    $('#rpg-vit-lang').val(rt.settings.language || 'en').on('change', function () {
        rt.settings.language = $(this).val();
        saveSettings();
        const here = $('.rpg-vit-settings').first();
        const mark = $('<div class="rpg-vit-mark"></div>').insertBefore(here);
        $('.rpg-vit-settings').remove();
        setupUI();
        mark.replaceWith($('.rpg-vit-settings').detach());
        $('.rpg-vit-settings .inline-drawer-content').not('.rpg-vit-skp > .inline-drawer-content').show();
        $('.rpg-vit-settings .inline-drawer-icon').not('.rpg-vit-skp .inline-drawer-icon').removeClass('down').addClass('up');
        $('#rpg-vit-btn').attr('title', t('btn_title'));
        $('#rpg-vit-title').text(t('panel_title'));
        rt._builtSig = null;
        renderPanel();
        buildInjection();
        renderSkillBar();
        if (document.getElementById('rpg-sk-win')) renderTreeWin();
        if (rt.angelState) angelRender();
    });
    $('#rpg-vit-maxhp').val(rt.settings.defaultMaxHp).on('change', function () { rt.settings.defaultMaxHp = Math.max(1, parseInt($(this).val()) || 100); saveSettings(); });
    const depthLock = () => ['#rpg-vit-depth', '#rpg-vit-combat-depth'].forEach(sel => $(sel).css('opacity', rt.settings.inChat ? '' : '0.55').attr('title', rt.settings.inChat ? '' : t('set_depth_off')));
    $('#rpg-vit-inchat').prop('checked', !!rt.settings.inChat).on('change', function () { rt.settings.inChat = this.checked; saveSettings(); depthLock(); buildInjection(); });
    $('#rpg-vit-depth').val(rt.settings.injectDepth).on('change', function () { rt.settings.injectDepth = Math.max(0, parseInt($(this).val()) || 0); $(this).val(rt.settings.injectDepth); saveSettings(); buildInjection(); });
    $('#rpg-vit-hunger-en').prop('checked', !!rt.settings.hungerEnabled).on('change', function () { rt.settings.hungerEnabled = this.checked; saveSettings(); renderPanel(); buildInjection(); });
    $('#rpg-vit-hunger-every').val(rt.settings.hungerDrainEvery).on('change', function () { rt.settings.hungerDrainEvery = Math.max(1, parseInt($(this).val()) || 3); saveSettings(); });
    $('#rpg-vit-hunger-amt').val(rt.settings.hungerDrainAmount).on('change', function () { rt.settings.hungerDrainAmount = Math.max(1, parseInt($(this).val()) || 5); saveSettings(); });
    $('#rpg-vit-starve-dmg').val(rt.settings.starveDamage).on('change', function () { rt.settings.starveDamage = Math.max(0, parseInt($(this).val()) || 0); saveSettings(); });
    $('#rpg-vit-stack').prop('checked', rt.settings.stackEffects !== false).on('change', function () { rt.settings.stackEffects = this.checked; saveSettings(); });
    $('#rpg-vit-autoexpire').prop('checked', !!rt.settings.autoExpire).on('change', function () { rt.settings.autoExpire = this.checked; saveSettings(); });
    $('#rpg-vit-autoexpire-max').val(rt.settings.autoExpireMax).on('change', function () { rt.settings.autoExpireMax = Math.max(1, parseInt($(this).val()) || 20); saveSettings(); });
    $('#rpg-vit-gm').prop('checked', !!rt.settings.gmControls).on('change', function () { rt.settings.gmControls = this.checked; saveSettings(); renderPanel(); });
    $('#rpg-vit-level-en').prop('checked', !!rt.settings.levelEnabled).on('change', function () { rt.settings.levelEnabled = this.checked; saveSettings(); renderPanel(); buildInjection(); });
    $('#rpg-vit-mana-en').prop('checked', !!rt.settings.manaEnabled).on('change', function () { rt.settings.manaEnabled = this.checked; saveSettings(); renderPanel(); buildInjection(); });
    $('#rpg-vit-fatigue-en').prop('checked', !!rt.settings.fatigueEnabled).on('change', function () { rt.settings.fatigueEnabled = this.checked; saveSettings(); renderPanel(); buildInjection(); });
    $('#rpg-vit-angel').prop('checked', !!rt.settings.angelEnabled).on('change', function () { rt.settings.angelEnabled = this.checked; saveSettings(); });
    const skRefresh = () => { rt._builtSig = null; renderPanel(); buildInjection(); renderSkillBar(); if (document.getElementById('rpg-sk-win')) renderTreeWin(); };
    $('#rpg-vit-sk-en').prop('checked', !!rt.settings.skillsEnabled).on('change', function () { rt.settings.skillsEnabled = this.checked; saveSettings(); if (!this.checked) closeTreeWin(); skRefresh(); });
    $('#rpg-vit-sk-trials').prop('checked', !!rt.settings.skillsOnlyTrials).on('change', function () { rt.settings.skillsOnlyTrials = this.checked; saveSettings(); skRefresh(); });
    $('#rpg-vit-sk-classes').prop('checked', !!rt.settings.skillClassesOn).on('change', function () { rt.settings.skillClassesOn = this.checked; saveSettings(); skRefresh(); });
    $('#rpg-vit-sk-scancard').prop('checked', !!rt.settings.skillScanCard).on('change', function () { rt.settings.skillScanCard = this.checked; saveSettings(); });
    $('#rpg-vit-sk-scanlore').prop('checked', !!rt.settings.skillScanLore).on('change', function () { rt.settings.skillScanLore = this.checked; saveSettings(); });
    $('#rpg-vit-sk-depth').val(rt.settings.skillDepth).on('change', function () { rt.settings.skillDepth = Math.max(0, Math.min(50, parseInt(this.value, 10) || 0)); this.value = rt.settings.skillDepth; saveSettings(); buildInjection(); });
    $('#rpg-vit-sk-branches').val(String(rt.settings.skillBranches)).on('change', function () { rt.settings.skillBranches = skNum(this.value, 2, 6, 2); this.value = rt.settings.skillBranches; saveSettings(); });
    const SK_DEF = { skillClassPrompt: SKILL_CLASS_DEFAULT, skillPrompt: SKILL_TREE_DEFAULT, skillUseLine: SKILL_USE_DEFAULT, skillComboLine: SKILL_COMBO_DEFAULT };
    const SK_FIELD = { skillClassPrompt: '#rpg-vit-sk-p-class', skillPrompt: '#rpg-vit-sk-p-tree', skillUseLine: '#rpg-vit-sk-p-use', skillComboLine: '#rpg-vit-sk-p-combo' };
    Object.entries(SK_FIELD).forEach(([k, sel]) => $(sel).val(rt.settings[k] || SK_DEF[k]).on('change', function () {
        const v = String(this.value || '').slice(0, 8000); rt.settings[k] = v.trim() === SK_DEF[k].trim() ? '' : v; saveSettings();
    }).on('keydown', e => e.stopPropagation()));
    $('.rpg-vit-sk-reset').on('click', function () { const k = this.dataset.for; if (!SK_FIELD[k]) return; rt.settings[k] = ''; $(SK_FIELD[k]).val(SK_DEF[k]); saveSettings(); });
    $('#rpg-vit-angel-depth').val(rt.settings.angelDepth || 6).on('change', function () {
        rt.settings.angelDepth = Math.max(2, Math.min(30, parseInt(this.value, 10) || 6));
        this.value = rt.settings.angelDepth; saveSettings();
    });
    const intimLock = () => $('#rpg-vit-intimacy').prop('disabled', !rt.settings.autoDetect).closest('.checkbox_label').toggleClass('rpg-vit-off', !rt.settings.autoDetect);
    $('#rpg-vit-autodetect').prop('checked', !!rt.settings.autoDetect).on('change', function () { rt.settings.autoDetect = this.checked; saveSettings(); intimLock(); });
    $('#rpg-vit-intimacy').prop('checked', !!rt.settings.intimacyEnabled).on('change', function () { rt.settings.intimacyEnabled = this.checked; saveSettings(); });
    intimLock();
    const femLock = () => {
        $('.rpg-vit-fem').toggle(rt.settings.playerSex === 'f');
        const tr = rt.settings.playerSex === 'f' ? playerTraits() : null;
        $('#rpg-vit-prolls').text(tr ? t('p_rolls', { len: tr.len, per: tr.period, pain: t('pain' + (tr.pain || 0)), fert: t(tr.fertile ? 'p_fert_y' : 'p_fert_n'), r: tr.rolls ? tr.rolls.fert : '—' }) : '');
        const ci = playerCycleInfo();
        $('#rpg-vit-pday').val(ci && !ci.preg ? ci.cd : '').prop('disabled', !ci || ci.preg);
        $('#rpg-vit-pend').toggle(!!(ci && ci.preg));
    };
    const bodyChanged = () => { saveSettings(); if (rt.state) { syncCycleEffect(); rt._builtSig = null; renderPanel(); } femLock(); };
    $('#rpg-vit-psex').val(rt.settings.playerSex || '').on('change', function () { rt.settings.playerSex = ['f', 'm', 'x'].includes(this.value) ? this.value : ''; bodyChanged(); });
    $('#rpg-vit-pcycle').prop('checked', !!rt.settings.playerCycle).on('change', function () { rt.settings.playerCycle = this.checked; bodyChanged(); });
    $('#rpg-vit-ppreg').prop('checked', !!rt.settings.playerPregnancy).on('change', function () { rt.settings.playerPregnancy = this.checked; bodyChanged(); });
    $('#rpg-vit-phide').prop('checked', rt.settings.playerHidePreg !== false).on('change', function () { rt.settings.playerHidePreg = this.checked; bodyChanged(); });
    $('#rpg-vit-pevery').val(rt.settings.cycleDayEvery || 30).on('change', function () { rt.settings.cycleDayEvery = Math.max(4, Math.min(200, parseInt(this.value, 10) || 30)); this.value = rt.settings.cycleDayEvery; saveSettings(); });
    $('#rpg-vit-pday').on('change', function () {
        const c = cycleState(); const ci = playerCycleInfo();
        if (!c || !ci || ci.preg) return;
        c.start = c.day - (Math.max(1, Math.min(ci.len, parseInt(this.value, 10) || 1)) - 1);
        saveState(); bodyChanged();
    });
    $('#rpg-vit-ppill').prop('checked', !!rt.settings.playerPill).on('change', function () { rt.settings.playerPill = this.checked; bodyChanged(); });
    $('#rpg-vit-pend').on('click', () => { endPlayerPregnancy('manual'); bodyChanged(); });
    $('#rpg-vit-preroll').on('click', () => { rt.settings.playerTraits[personaKey()] = rollPlayerTraits(); bodyChanged(); });
    femLock();
    $('#rpg-vit-combat-inject').prop('checked', rt.settings.combatInject !== false).on('change', function () { rt.settings.combatInject = this.checked; saveSettings(); buildInjection(); });
    $('#rpg-vit-combat-depth').val(typeof rt.settings.combatDepth === 'number' ? rt.settings.combatDepth : rt.settings.injectDepth).on('change', function () { rt.settings.combatDepth = Math.max(0, parseInt($(this).val()) || 0); saveSettings(); buildInjection(); });
    depthLock();
    $('#rpg-vit-combat-auto').prop('checked', !!rt.settings.combatAuto).on('change', function () { rt.settings.combatAuto = this.checked; saveSettings(); });
    $('#rpg-vit-combat-scan').val(Math.max(1, Math.min(10, rt.settings.combatScanMsgs || 4))).on('change', function () { rt.settings.combatScanMsgs = Math.max(1, Math.min(10, parseInt($(this).val()) || 4)); saveSettings(); });
    $('#rpg-vit-url').val(rt.settings.baseUrl).on('input', function () { rt.settings.baseUrl = $(this).val().trim(); saveSettings(); });
    $('#rpg-vit-key').val(rt.settings.apiKey).on('input', function () { rt.settings.apiKey = $(this).val().trim(); saveSettings(); });
    $('#rpg-vit-model').val(rt.settings.model).on('input', function () { rt.settings.model = $(this).val().trim(); saveSettings(); });
}
