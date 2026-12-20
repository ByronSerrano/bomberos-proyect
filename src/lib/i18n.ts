import { en } from '@/lib/en';

export type Language = 'es' | 'en';
const languageKey = 'disaster-replay:language';
let language: Language = 'es';

export function readLanguage(): Language {
  try {
    return localStorage.getItem(languageKey) === 'en' ? 'en' : 'es';
  } catch {
    return 'es';
  }
}

export function setLanguage(next: Language) {
  language = next;
  document.documentElement.lang = next;
  try {
    localStorage.setItem(languageKey, next);
  } catch {
    // This session can still switch languages.
  }
}

export function getLanguage(): Language {
  return language;
}

function escapePattern(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const sentencePatterns = Object.entries(en)
  .filter(([source]) => /\{\d+\}/.test(source) && source.replace(/\{\d+\}/g, '').trim().length >= 4)
  .map(([source, translation]) => ({
    pattern: new RegExp(
      `^${source
        .split(/\{\d+\}/)
        .map(escapePattern)
        .join('([\\s\\S]+?)')}$`,
    ),
    parameters: [...source.matchAll(/\{(\d+)\}/g)].map((match) => match[1]),
    translation,
  }));

export function t<T extends string | null | undefined | false>(
  value: T,
): T extends string ? string : T;
export function t(value: string | null | undefined | false): string | null | undefined | false {
  if (language !== 'en' || typeof value !== 'string') return value;
  if (Object.hasOwn(en, value)) return en[value] ?? value;
  for (const { pattern, parameters, translation } of sentencePatterns) {
    const match = pattern.exec(value);
    if (match) {
      return translation.replace(/\{(\d+)\}/g, (_, index: string) => {
        const argument = match[parameters.indexOf(index) + 1] ?? '';
        return Object.hasOwn(en, argument) ? (en[argument] ?? argument) : argument;
      });
    }
  }
  return value;
}
