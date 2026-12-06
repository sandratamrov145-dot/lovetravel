import en, { type Dictionary } from "./dictionaries/en";
import ru from "./dictionaries/ru";
import he from "./dictionaries/he";
import type { Locale } from "./config";

export * from "./config";
export type { Dictionary };

const dictionaries: Record<Locale, Dictionary> = { en, ru, he };

export const getDictionary = (locale: Locale): Dictionary => dictionaries[locale];
