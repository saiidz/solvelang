"use client";

import dynamic from "next/dynamic";

// The QR enhancer only does something while an authenticator setup
// is on screen (it watches for the otpauth link the setup form
// renders), so it is excluded from the server render and its chunk
// loads on demand in the browser instead of shipping with the
// first paint of every visit to this page.
const TotpQrEnhancer = dynamic(() => import("./TotpQrEnhancer"), { ssr: false });

export default function TotpQrEnhancerLazy() {
  return <TotpQrEnhancer />;
}
