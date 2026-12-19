import en from './en.js';
import ru from './ru.js';

export const LANGUAGES = ['en', 'ru'];
export const I18N = { en, ru };

export function translate(lang, key, vars, userName) {
    const code = lang === 'ru' ? 'ru' : 'en';
    let str = (I18N[code] && I18N[code][key] !== undefined)
        ? I18N[code][key]
        : (I18N.en[key] !== undefined ? I18N.en[key] : key);
    if (vars) {
        for (const k in vars) str = str.split('{' + k + '}').join(vars[k]);
    }
    // Last, so a value passed in through vars cannot smuggle the macro back in.
    if (str.indexOf('{{user}}') !== -1) str = str.split('{{user}}').join(userName);
    return str;
}

export function translateArr(lang, key) {
    const code = lang === 'ru' ? 'ru' : 'en';
    const v = (I18N[code] || I18N.en)[key];
    return Array.isArray(v) ? v : (I18N.en[key] || []);
}
