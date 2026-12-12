// Preferences that belong to one device and never travel with a TimeLine document.
export const THEME_KEY = "squitle-theme";
export const MOBILE_HIDE_DONE_KEY = "squitle-mobile-hide-done";

export type ThemeChoice = "light" | "dark" | "system";
export const parseTheme = (value: unknown): ThemeChoice | null => value === "light" || value === "dark" || value === "system" ? value : null;
/** This device's choice wins; documents written before theme became device-local seed it once. */
export const restoreTheme = (local: string | null, legacy: unknown): ThemeChoice => parseTheme(local) ?? parseTheme(legacy) ?? "system";
export const parseFlag = (value: string | null): boolean | null => value === "1" ? true : value === "0" ? false : null;

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;
export function readDevicePref(storage: Storage | undefined, key: string): string | null {
  try {return storage?.getItem(key) ?? null;} catch {return null;}
}
export function writeDevicePref(storage: Storage | undefined, key: string, value: string) {
  try {storage?.setItem(key, value);} catch {/* Private mode: keep the choice for this session. */}
}
