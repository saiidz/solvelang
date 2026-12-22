"use client";

import { useEffect } from "react";

// Merge Governance moved into the Live Center (owner order Dec 21,
// 2026). The static export cannot issue an HTTP redirect, so this
// page sends visitors to the Live Center client-side on mount. The
// meta refresh in the page and the visible link remain as fallbacks.
export default function RedirectToLiveCenter() {
  useEffect(() => {
    window.location.replace("/account/live-center/");
  }, []);
  return null;
}
