export interface Preferences {
  language: "en" | "de" | "hi" | "fr";
  theme: "light" | "dark" | "system";
  newsletter: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  language: "en",
  theme: "system",
  newsletter: false,
};

export function updatePreferences(current: Preferences, patch: Partial<Preferences>): Preferences {
  const next = { ...current, ...patch };
  if (!["en", "de", "hi", "fr"].includes(next.language)) throw new Error("unsupported language");
  if (!["light", "dark", "system"].includes(next.theme)) throw new Error("unsupported theme");
  return next;
}

export function diffPreferences(a: Preferences, b: Preferences): (keyof Preferences)[] {
  return (Object.keys(a) as (keyof Preferences)[]).filter((k) => a[k] !== b[k]);
}
