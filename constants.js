export const MODULE_NAME = 'rpg_vitals';
export const PROMPT_KEY = 'rpg_vitals_injection';
export const PROMPT_KEY_STARVE = 'rpg_vitals_starving';
export const PROMPT_KEY_COMBAT = 'rpg_vitals_combat';
export const PROMPT_KEY_SKILL = 'rpg_vitals_skill';

export const defaultSettings = {
    enabled: false,
    language: 'en',
    injectDepth: 1,
    inChat: false,         // off: the blocks go to the top of the prompt, as always; on: into the chat at the depths below (a local model then re-reads only the end)
    defaultMaxHp: 100,
    hungerEnabled: false,
    hungerDrainEvery: 3,
    hungerDrainAmount: 5,
    starveDamage: 2,
    autoExpire: true,
    autoExpireMax: 20,
    stackEffects: true,       // a second "Soreness" joins the first as ×2 instead of a new line
    levelEnabled: false,
    manaEnabled: false,
    fatigueEnabled: false,
    gmControls: false,
    angelEnabled: false,   // the death trial; off until asked for
    angelDepth: 6,         // how many recent messages the angel reads
    autoDetect: false,
    combatInject: true,
    combatDepth: 1,
    combatAuto: false,
    combatScanMsgs: 4,
    intimacyEnabled: false,   // intimate scenes leave effects too — read by the same story scan, no extra call
    playerSex: '',            // the player's body: '' (not said) | 'f' | 'm' | 'x'
    playerCycle: false,       // a woman player's cycle, counted by code on the story's own days
    playerPregnancy: false,   // a chance of pregnancy after a night — off until asked for
    playerHidePreg: true,     // nobody knows until the period is late
    playerPill: false,        // she takes the pill
    cycleDayEvery: 30,        // with no Scene Card date: a new day every N replies
    playerTraits: {},         // per persona, for good: { len, period, pain, fertile, rolls }
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: '',
    model: 'google/gemma-4-31b-it',
    temperature: 0.4,
    strictJson: true,
    chatStates: {},
    chatStamps: {},  // chatId -> last-used timestamp, lets stale states be pruned
    // the skill tree: on, only while a trial runs, the line's depth, branches, its texts ('' = standard), the trees by persona
    skillsEnabled: true, skillsOnlyTrials: true, skillDepth: 2, skillBranches: 2,
    skillClassesOn: true, skillScanCard: true, skillScanLore: true,   // the class step, and what it reads about the world
    skillPrompt: '', skillUseLine: '', skillComboLine: '', skillClassPrompt: '', skillTrees: {}, skillClasses: {}
};

// Per-chat vitals untouched for STATE_TTL days are dropped; recoverable from chat checkpoints.
export const STATE_TTL_MS = 60 * 24 * 60 * 60 * 1000; // 60 days

export const MAX_LEVEL = 100;
export const XP_PER_LEVEL = 100;
export const XP_PER_REPLY_MAX = 50;

export const CONDOM_RE = /презерватив|кондом|condom|rubber/i;

export const KEY_SOURCES = [
    'tavern_rpg_engine',
    'rpg_map_engine',
    'rpg_diary',
    'tavern_bonds_engine',
    'rpg_vendors_workshops',
    'rpg_phone',
    'rpg_living_scene',
    'rpg_dungeons',
    'rpg_character_lens',
    'rpg_scene_card'
];

export const EAT_RE = /\b(eat|eats|eating|ate|drink|drinks|drinking|drank|bite|bites|chew|chews|swallow|swallows|sip|sips|munch|devour|feast|gulp|nibble)\b|съе(л|ла|сть|ем|шь)|\bест\b|поел|перекус|откус|кус(аю|нул)|жу(ю|ёт)|пь(ю|ёт)|пил[аои]?\b|выпи|глот|хлебн|заеда/i;
// healing / rest / mana actions the PLAYER may narrate about themselves
export const CARE_RE = /\b(bandag|patch(ed|es|ing)? up|dress(ed|ing)? the wound|tend(ed|ing)?|stitch|heal|rest|sleep|slept|nap|recover|recuperat|meditat|catch (my|her|his) breath|first aid|salve|ointment|potion|drink.*potion)\b|перевяз|перевязк|перевязал|обработал.*ран|заклеил|зашил|бинт|лечу|лечит|лечен|исцел|отдых|отдохн|поспал|вздремн|передохн|восстанавлив|отлежал|медитир|отдышал|мазь|зель[ея]|снадоб/i;

export const VIT_SCROLL = ['.rpg-vit-body', '.vex-efflist'];

export const ANGEL_KEY = 'RPG_VITALS_ANGEL';

/* Line-drawn ornaments in the sheet's own ink, never emoji: a pair of wings over the
   title, a small flame for each forgiven mistake, a tick and a cross for the answer. */
export const ANG_WINGS = '<svg class="ang-wings" viewBox="0 0 120 34" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true"><path d="M60 26c-5-7-15-11-26-11-9 0-17 3-25 9 7-1 13 0 18 2-6 1-11 3-15 6 8-2 16-2 23 0 9 2 17 0 25-6z"/><path d="M60 26c5-7 15-11 26-11 9 0 17 3 25 9-7-1-13 0-18 2 6 1 11 3 15 6-8-2-16-2-23 0-9 2-17 0-25-6z"/><path d="M38 19c-6 1-11 3-15 6M82 19c6 1 11 3 15 6" opacity=".6"/><circle cx="60" cy="9" r="5.5"/><path d="M60 26v6" opacity=".7"/></svg>';
export const ANG_FLAME = '<svg viewBox="0 0 12 16" aria-hidden="true"><path d="M6 1c1 3-2.5 4-2.5 7.5A2.5 2.5 0 0 0 6 11a2.5 2.5 0 0 0 2.5-2.5C8.5 7.4 8 6.6 7.4 6 9.6 7.6 10.5 9.4 10.5 11A4.5 4.5 0 0 1 1.5 11C1.5 7 5 5.5 6 1z"/><path class="wick" d="M6 15v-2"/></svg>';
export const ANG_TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
export const ANG_CROSS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>';
export const ANG_LETTERS = { en: ['A', 'B', 'C', 'D', 'E', 'F'], ru: ['А', 'Б', 'В', 'Г', 'Д', 'Е'] };   // a Russian sheet letters its answers in Russian

export const SKILL_KINDS = ['damage', 'heal', 'shield', 'summon', 'reveal', 'escape', 'sway', 'trick'];
export const SKILL_BAR_MAX = 4;
export const SKILL_KIND_ICON = { damage: '⚔️', heal: '✚', shield: '🛡️', summon: '🐾', reveal: '👁️', escape: '💨', sway: '🗣️', trick: '🪤' };
export const SKILL_GROW_COST = 3;
export const SKILL_BRANCHES_MAX = 6;
export const TREE_COL = 210;
export const TREE_ROW = 112;
export const TREE_NODE = 56;

export const CRAFT_ICON = {
    blacksmith: '<path d="M14 6l4 4M13 7l4 4-7 7-4-4zM13 7l3-3 4 4-3 3M3 21l7-7"/>',
    tailor: '<circle cx="6" cy="6" r="2.4"/><circle cx="6" cy="18" r="2.4"/><path d="M8 8l12 12M8 16L20 4"/>',
    apothecary: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/>',
    cook: '<path d="M5 3v7a2 2 0 0 0 2 2v9M7 3v7M9 3v7M16 3c-1.5 0-2.5 2-2.5 5s1 4 2.5 4v9"/>',
    merchant: '<path d="M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9h18"/>',
    jeweler: '<path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18"/>',
    trainer: '<circle cx="12" cy="6" r="2.5"/><path d="M12 9v6M8 21l4-6 4 6M6 12h12"/>'
};
