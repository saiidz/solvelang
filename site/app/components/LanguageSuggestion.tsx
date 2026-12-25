"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { localeByCode } from "../i18n/locales";
import { fetchCountryHint, browserLocale, localeStorageKey, storedLocale, suggestedLocale, suggestionDismissedStorageKey } from "../i18n/preference";
import { canApplyLanguageSuggestion, isLanguageSuggestionEligiblePath, safeLocalePath } from "../i18n/routes";

// Storage access throws SecurityError in sandboxed/opaque-origin
// frames and when cookies are fully blocked; a language suggestion
// must never break the page it rides on (calculator included).
function safeStorageGet(storage: "localStorage" | "sessionStorage", key: string): string | null {
  try { return window[storage].getItem(key); } catch { return null; }
}
function safeStorageSet(storage: "localStorage" | "sessionStorage", key: string, value: string) {
  try { window[storage].setItem(key, value); } catch { /* suggestion simply does not persist */ }
}
function safeStorageRemove(key: string) {
  try { window.localStorage.removeItem(key); } catch { /* nothing to clean up */ }
}

export function LanguageSuggestion({ countryHintEndpoint = "" }: { countryHintEndpoint?: string }) {
  const pathname = usePathname();
  const [suggestion, setSuggestion] = useState<{ locale: string; path: string }>();
  const visibleSuggestion = suggestion?.path === pathname && isLanguageSuggestionEligiblePath(pathname)
    ? suggestion.locale
    : undefined;
  useEffect(() => {
    if (!isLanguageSuggestionEligiblePath(pathname) || safeStorageGet("sessionStorage", suggestionDismissedStorageKey)) return;
    let active = true;
    const requestPath = pathname;
    const savedValue = safeStorageGet("localStorage", localeStorageKey);
    const saved = storedLocale(savedValue);
    if (savedValue && !saved) safeStorageRemove(localeStorageKey);
    const browser = browserLocale(navigator.languages);
    void fetchCountryHint(countryHintEndpoint).then((country) => {
      if (!active || !canApplyLanguageSuggestion(requestPath, window.location.pathname)) return;
      const selected = suggestedLocale({ saved, browser, country });
      if (selected !== "en") setSuggestion({ locale: selected, path: requestPath });
    });
    return () => { active = false; };
  }, [countryHintEndpoint, pathname]);
  if (!visibleSuggestion) return null;
  const locale = localeByCode.get(visibleSuggestion);
  if (!locale) return null;
  return <aside role="status" className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-xl rounded-lg border border-chrome-line bg-chrome p-4 shadow-lg" aria-label="Optional language suggestion">
    <p className="text-sm text-chrome-text">Would you like to view SolveLang in {locale.nativeName}? This suggestion is optional.</p>
    <div className="mt-3 flex gap-3"><button type="button" className="rounded bg-accent-solid px-3 py-2 text-sm font-semibold text-on-accent" onClick={() => { safeStorageSet("localStorage", localeStorageKey, locale.code); window.location.assign(safeLocalePath(locale, pathname)); }}>Switch to {locale.nativeName}</button><button type="button" className="rounded border border-chrome-line px-3 py-2 text-sm font-semibold" onClick={() => { safeStorageSet("sessionStorage", suggestionDismissedStorageKey, "1"); setSuggestion(undefined); }}>Continue in English</button></div>
  </aside>;
}
