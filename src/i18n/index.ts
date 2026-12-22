import { en } from "./en";
import { type I18nDict, zh } from "./zh";

export type Locale = "zh" | "en";

export const dictionaries: Record<Locale, I18nDict> = { zh, en };

export function detectBrowserLocale(): Locale {
  if (typeof navigator === "undefined") return "zh";
  const lang = (navigator.language || "zh").toLowerCase();
  return lang.startsWith("zh") ? "zh" : "en";
}

export function interpolate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => (key in vars ? String(vars[key]) : `{${key}}`));
}
