"use client";

import { useEffect } from "react";

// The static export cannot issue an HTTP redirect, so this page sends
// visitors to the canonical refund policy page client-side on mount. The
// meta refresh in the page and the visible link remain as fallbacks.
export default function RedirectToRefundPolicy() {
  useEffect(() => {
    window.location.replace("/refund-policy/");
  }, []);
  return null;
}
