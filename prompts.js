export const ANGEL_MOODS = [
    { id: 'irritated', en: 'openly irritated at having been called down for this', ru: 'откровенно раздражён тем, что его вызвали ради этого' },
    { id: 'bored', en: 'bored, treating the whole thing as paperwork', ru: 'скучающий, относится к делу как к бумажной работе' },
    { id: 'fond', en: 'secretly fond of the mortal and furious about being secretly fond', ru: 'втайне привязан к смертному и в бешенстве от собственной привязанности' },
    { id: 'strict', en: 'strict and formal, hiding concern behind procedure', ru: 'строгий и официальный, прячет заботу за процедурой' },
    { id: 'smug', en: 'smug, enjoying watching a mortal squirm', ru: 'самодовольный, наслаждается тем, как смертный выкручивается' }
];

export const ANGEL_PROMPT = `You are writing a short trial scene for a roleplay game. The player's character has just died, and an angel has come to decide whether to send them back.

THE ANGEL
Gender: {gender}. Personality: tsundere — sharp on the surface, unwilling to admit any warmth, and {mood}. Give the angel a name that fits the setting below.

THE TRIAL
Write FIVE multiple-choice questions about THE WORLD the character lives in — its era, its customs, how ordinary things work in it, what people of that time and place would take for granted. Read the scene and the card below and pitch the questions at that world specifically. If the setting is historical, ask about that century. If it is invented, ask about what the card and the story establish.

Questions must be answerable by someone paying attention to this story and this world. Not trivia about our world unless the story is set in it. Not questions about the plot of this chat.

Each question: four options, exactly one correct. The wrong options must be plausible — a person who half-knows the setting should hesitate.

Return ONLY JSON, no prose, no markdown:
{"angel":{"name":"","greeting":"","onWin":"","onLose":""},"questions":[{"q":"","options":["","","",""],"answer":0,"note":""}]}

- greeting: two or three sentences, in character. The angel explains the terms — five questions, two mistakes forgiven — while making clear this is beneath them.
- onWin: two or three sentences. Grudging. They send the mortal back and refuse to be thanked, but a warning slips through.
- onLose: two or three sentences. Not cruel. Even this angel finds no pleasure in it.
- note: one sentence explaining the right answer, shown after the player answers.
- answer: the index of the correct option, 0 to 3.

Write everything in {lang}.

THE SCENE:
{scene}

THE CHARACTER CARD:
{card}`;

/* If the model cannot be reached the angel used to simply not come, leaving the card
   stuck on screen and the player dead with no way out. There is a trial waiting
   instead — written by hand, about nothing in particular, so it works in any setting
   and any century. Riddles rather than lore, because lore needs a model to read the
   card. */
export const ANGEL_FALLBACK = {
    en: {
        name: 'The Angel on Duty',
        greeting: "Don't look so pleased with yourself. The records are down, so you get my questions instead of yours — riddles, since apparently that is what I am reduced to. Five of them. Miss three and I stop being nice.",
        onWin: "Fine. FINE. You may go back. Don't read anything into it, I simply cannot be bothered with the paperwork. And do try to be less breakable.",
        onLose: "No. I am sorry — and I do mean that, which is the irritating part. Rest now.",
        questions: [
            { q: 'What has to be broken before you can use it?', options: ['A promise', 'An egg', 'A window', 'A silence'], answer: 1, note: 'An egg — broken to be of any use at all.' },
            { q: 'The more you take of it, the more you leave behind. What is it?', options: ['Time', 'Breath', 'Footsteps', 'Water'], answer: 2, note: 'Footsteps: each one taken is one left behind you.' },
            { q: 'What can travel the world while staying in one corner?', options: ['A shadow', 'A stamp', 'A rumour', 'The moon'], answer: 1, note: 'A stamp — it crosses the world from the corner of an envelope.' },
            { q: 'What gets wetter the more it dries?', options: ['A river', 'A towel', 'A cloud', 'A stone'], answer: 1, note: 'A towel: drying something soaks it further.' },
            { q: 'What belongs to you, but is used far more by everyone else?', options: ['Your name', 'Your hands', 'Your house', 'Your patience'], answer: 0, note: 'Your name — spoken by others far more than by you.' },
            { q: 'What has many keys but cannot open a single lock?', options: ['A gaoler', 'A piano', 'A map', 'A riddle'], answer: 1, note: 'A piano.' },
            { q: 'What goes up but never comes down?', options: ['Smoke', 'A price', 'Your age', 'A prayer'], answer: 2, note: 'Your age — it only ever climbs.' }
        ]
    },
    ru: {
        name: 'Дежурный ангел',
        greeting: 'Не смотри так довольно. Записи недоступны, так что получишь мои вопросы вместо своих — загадки, раз уж до этого дошло. Пять штук. Ошибёшься трижды — и я перестану быть любезен.',
        onWin: 'Ладно. ЛАДНО. Можешь возвращаться. Не выдумывай себе ничего, просто мне лень возиться с бумагами. И постарайся быть менее хрупким.',
        onLose: 'Нет. Мне жаль — и это правда, что раздражает больше всего. Отдыхай.',
        questions: [
            { q: 'Что нужно сломать, прежде чем использовать?', options: ['Обещание', 'Яйцо', 'Окно', 'Тишину'], answer: 1, note: 'Яйцо — иначе от него никакого проку.' },
            { q: 'Чем больше берёшь, тем больше остаётся позади. Что это?', options: ['Время', 'Дыхание', 'Шаги', 'Вода'], answer: 2, note: 'Шаги: каждый сделанный остаётся за спиной.' },
            { q: 'Что объедет весь свет, оставаясь в одном углу?', options: ['Тень', 'Марка', 'Слух', 'Луна'], answer: 1, note: 'Марка — пересекает мир из угла конверта.' },
            { q: 'Что становится мокрее, чем больше сушит?', options: ['Река', 'Полотенце', 'Облако', 'Камень'], answer: 1, note: 'Полотенце: вытирая, само намокает.' },
            { q: 'Что принадлежит тебе, но другие пользуются им чаще?', options: ['Твоё имя', 'Твои руки', 'Твой дом', 'Твоё терпение'], answer: 0, note: 'Имя — его произносят другие куда чаще, чем ты сам.' },
            { q: 'У чего много ключей, но не открыть ни одного замка?', options: ['У тюремщика', 'У рояля', 'У карты', 'У загадки'], answer: 1, note: 'У рояля.' },
            { q: 'Что растёт, но никогда не убывает?', options: ['Дым', 'Цена', 'Возраст', 'Молитва'], answer: 2, note: 'Возраст — он только прибавляется.' }
        ]
    }
};

export const SKILL_TREE_DEFAULT = `You design a small skill tree for a character in a role-play story, drawn from who they are.
Character: {NAME}.
{SOURCE}
{WORLD}
{CLASS}
Everything in the tree must exist in this world as the card and the lorebook describe it: no magic, technology, creatures or customs it does not have (no spells in a world without magic, no machines from a later age).
Make {BRANCHES} branches that fit this character (their nature, training, powers or temperament) and the world. Each branch has 3 tiers; each tier offers two skills, and taking one locks the other forever, so every choice costs something.
Skills are actions the character performs in a scene, not passive bonuses: a strike with their weapon, a thrown flask, a spell, calling a beast to their side, slipping into the shadows, setting a trap, a feint, dragging someone out of danger. Each is something you can picture them doing in one moment of a fight, a chase or a tense scene, and it belongs to this world (a revolver or a vial of arsenic in the 19th century, a hack or a stim in cyberpunk, vaulting a window and dropping a pallet when hunted). Mix them: most act on foes or the surroundings, some strengthen or protect the character or an ally for a few turns.
Every skill has a price paid by the one who uses it: mana, health, fatigue or hunger, or a lasting side effect, and the stronger the skill, the higher the price. Some skills must cost health.
The "desc" says what the character does and what happens, in one vivid sentence.
{LANG}
Output strictly JSON: {"branches":[{"name":"","icon":"one emoji","tiers":[[{"name":"","desc":"one sentence, what it does in the story","cost":{"mana":0,"hp":0,"fatigue":0,"hunger":0},"effect":{"kind":"damage|heal|shield|summon|reveal|escape|sway|trick","power":1},"side":{"name":"","turns":0},"cooldown":2},{...}]]}]}`;
export const SKILL_CLASS_DEFAULT = `You suggest character classes for the player of a role-play story, made for this story's world and era.
Player: {NAME}.
{SOURCE}
{WORLD}
Suggest {N} classes that could exist in this world, named the way this world would name them (a necromancer in the 19th century may be a gravedigger who deals in arsenic; in cyberpunk a healer may be a back-alley ripperdoc). Use only what this world has, as the card and the lorebook describe it: no titles, crafts or powers it does not know. Make them different from each other: support, harm, cunning, summoning, protection.
{LANG}
Output strictly JSON: {"classes":[{"name":"two or three words","icon":"one emoji","desc":"at most eight words: what they do"}]}`;
export const SKILL_USE_DEFAULT = `[{NAME} uses "{SKILL}": {DESC} Price paid: {COST}.{SIDE} Show it in the story now, the effect and the price.]`;
export const SKILL_COMBO_DEFAULT = `[{NAME} calls {PARTNER} for a joint move "{SKILL}". {PARTNER} {RESULT}. Show it in the story now.]`;
export const SKILL_COMBO_OK = 'joins in and it lands';
export const SKILL_COMBO_FAIL = 'refuses or is too late, and the move fails';

export const SKILL_BRANCH_MORE = 'The tree already has these branches: {HAVE}. Make one new branch unlike them, for the same character and world.';

export function buildWhoseHurtSys(who, others) {
    return `In the passage below, WHO was physically hurt?
"${who}" is the player. ${others.map(n => `"${n}"`).join(', ')} ${others.length > 1 ? 'are' : 'is'} someone else.
Answer with ONE word and nothing else:
player  — if "${who}" personally took the injury
other   — if only someone else was hurt
none    — if nobody was actually hurt in this passage
Watching, hearing about, or fearing an injury is not being hurt.`;
}

export function buildSelfCareSys({ whoS, hp, maxHp, hungerEnabled, manaEnabled, fatigueEnabled, lang }) {
    const askSat = hungerEnabled ? `\n"satiety_delta": satiety GAINED by eating/drinking THIS message — POSITIVE 0..40 (snack ~10, meal ~30, drink ~5-15), else 0.` : '';
    const askMana = manaEnabled ? `\n"mana_delta": mana RECOVERED by resting/meditating/a potion THIS message — POSITIVE 0..40, else 0.` : '';
    const askFat = fatigueEnabled ? `\n"fatigue_delta": NEGATIVE if they rested/slept (recovered), 0 otherwise.` : '';
    return `The player "${whoS}" (currently ${hp}/${maxHp} HP) just narrated an action about THEMSELVES. Report only self-care they actually did. Giving food or drink to someone else is not eating: satiety 0 then.
"hp_delta": HP RECOVERED by tending a wound / first aid / resting / a healing potion THIS message — a POSITIVE, REALISTIC number. Basic first aid or a bandage restores only a LITTLE (about 5-15); real rest or a good remedy more (15-35); a potent healing potion most. It must NEVER fully heal from one ordinary bandage. 0 if no real healing happened.${askSat}${askMana}${askFat}
Optionally "add_effects": one short effect if clearly granted (e.g. "Bandaged", "Rested"), else empty.
Write effect names in ${lang}. Output strictly JSON: {"hp_delta":0${hungerEnabled ? ',"satiety_delta":0' : ''}${manaEnabled ? ',"mana_delta":0' : ''}${fatigueEnabled ? ',"fatigue_delta":0' : ''},"add_effects":[]}`;
}

export function buildAnalyzeSys({
    who, partner, others, hp, maxHp, hungerInfo, manaInfo, fatigueInfo, lvlInfo, effList,
    hungerEnabled, manaEnabled, fatigueEnabled, levelEnabled, pregNow, askIntimacy, lang
}) {
    let fields = '"hp_delta":0,"add_effects":[{"name":"","effect":"","kind":"buff","duration":3}],"remove_effects":[]';
    let rules = `\n- "hp_delta": negative if "${who}" got physically HURT this message (a scratch ~3-8, a solid wound ~10-25, a grave injury ~30-45), positive if they actually healed (bandage ~5-15, treatment/rest ~15-35). 0 if neither.`;
    if (hungerEnabled) { fields += ',"satiety_delta":0'; rules += `\n- "satiety_delta": +N when "${who}" EATS or DRINKS this message (fuller: a snack ~10, a meal ~30, a drink ~5-15). Only "${who}"'s OWN eating or drinking counts: someone else eating — even food "${who}" gave them — is 0. Eating or drinking is ALWAYS positive. Use a negative number ONLY if the text explicitly shows a long stretch with no food at all. Otherwise 0.`; }
    if (manaEnabled) { fields += ',"mana_delta":0'; rules += `\n- "mana_delta": mana "${who}" spent (negative, e.g. casting/using magic) or recovered (positive, e.g. rest/potion/meditation) THIS message.`; }
    if (fatigueEnabled) { fields += ',"fatigue_delta":0'; rules += `\n- "fatigue_delta": how much MORE tired "${who}" got (positive: hard exertion, fighting, sprinting, no sleep) or how much they recovered (negative: rest/sleep) THIS message.`; }
    if (levelEnabled) { fields += ',"xp_delta":0'; rules += `\n- "xp_delta": experience for a real achievement by "${who}" THIS message (finishing a quest, a big victory, a breakthrough) — usually 0, occasionally 10–40. Do NOT award xp just for talking.`; }
    if (pregNow) { fields += ',"pregnancy_ended":false'; rules += `\n- "pregnancy_ended": true only if THIS message clearly ends "${who}"'s pregnancy (a birth, a miscarriage, an abortion).`; }
    if (askIntimacy) { fields += ',"intimacy":"none","intimacy_with":"","intimacy_protected":false'; rules += `\n- "intimacy": what intimate contact "${who}" personally had THIS message — "none"; "romantic" (a real kiss, a long embrace, sleeping in someone's arms); or "sex" (making love / a sexual scene, including its aftermath the morning after). Talking about it or wanting it is "none". "intimacy_with": the partner's name, or "". "intimacy_protected": true only if the scene clearly shows a condom or other contraception used.\n- When "intimacy" is not "none", add 1–2 fitting effects to "add_effects", each with "src":"intimacy" and a duration of 3–12 messages: a buff for what it gave (afterglow, calm, warmth, a good mood, being well rested) and/or a debuff for what it left (a visible mark such as a hickey, a bite mark or scratches; soreness; a sleepless night; tousled hair). The description says in one short sentence how it feels or how it shows to others. Tasteful, never explicit. Do not add one that is already among the current effects.`; }

    const notMe = others.length
        ? `\n\nWHOSE BODY THIS IS ABOUT — the single most important rule:
"${who}" is the player. ${others.map(n => `"${n}"`).join(', ')} ${others.length > 1 ? 'are' : 'is'} NOT "${who}".
Report ONLY what happened to "${who}"'s own body. If someone else is struck, bleeding, poisoned, exhausted or healed, that is THEIR body and NOT the player's — return 0 for it.
Watching someone get hurt is not being hurt. Being told about an injury is not having one. Fearing a blow is not taking one.
If the message never makes clear that "${who}" personally was affected, return zeros. When in doubt it is always zeros.`
        : `\n\nReport ONLY what happened to "${who}"'s own body. Anyone else's injuries are not the player's — return 0 for those. When in doubt, return zeros.`;

    return `You track the physical state of "${who}" (the player/user) in a roleplay.${notMe}
Read ONLY the latest scene text and report what actually changed for "${who}" in THIS message.
Be conservative: most messages change nothing — then return zeros and empty arrays. Only react to clear events (taking a hit, healing/resting, eating/drinking, being poisoned/drunk/blessed/exhausted, an effect ending).
Current HP ${hp}/${maxHp}${hungerInfo}${manaInfo}${fatigueInfo}${lvlInfo}. Current effects: ${effList}.${rules}
Write any effect names/descriptions in ${lang}.
Output strictly JSON: {${fields}}`;
}

export function buildCombatSys({ who, partner, roster, atk, def, lang }) {
    return `You are a COMBAT tracker for a roleplay. The PLAYER you track is "${who}" (the user). ${partner ? `"${partner}" is the scene character/narrator, NOT the player — never treat "${partner}" as "${who}", and only count "${partner}" as an enemy if they are actually fighting "${who}".` : ''}
Read the recent scene and report ONLY what changed in the fight in the LATEST message. If there is no fighting, return empty arrays and 0 — most messages are not combat.
Currently tracked enemies: ${roster}. "${who}"'s weapon attack ≈ ${atk}, armour ≈ ${def}.
Rules — everything below is about "${who}" the player, NOT any other character:
- "new_enemies": foes that just ENTER the fight against "${who}" now (not ones already tracked). Give each a name, rough "hp" (a weak thug ~12, a soldier ~25, a beast ~40, a boss ~80) and "atk" (light ~4, normal ~8, heavy ~15).
- "hits_on_enemies": damage dealt TO a tracked enemy this message — match by name, give "dmg".
- "damage_to_player": total HP that "${who}" PERSONALLY lost to enemies this message (raw, before armour) — integer. HP lost by anyone other than "${who}" does not count.
- "fled": names of enemies that died, fled, were left behind, or that "${who}" escaped / ran away from in the recent messages. If "${who}" clearly escaped or the encounter is over (they left the area, the threat is gone), include ALL currently tracked enemies here so stale enemies are cleared.
Write enemy names in ${lang}.
Output strictly JSON: {"new_enemies":[{"name":"","hp":20,"atk":8}],"hits_on_enemies":[{"name":"","dmg":0}],"damage_to_player":0,"fled":[]}`;
}
