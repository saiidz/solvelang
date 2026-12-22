import type { ReactNode } from "react";
import { JetBrains_Mono, Manrope } from "next/font/google";

// Design-unity typography for the Live Center console (approved
// layout): Manrope for text, JetBrains Mono for mono. next/font
// self-hosts both at build time — no runtime request to Google,
// so the console renders in the approved faces offline too. The
// variables are scoped to this route; the rest of the site keeps
// Geist. --font-sans/--font-mono are re-pointed for the console
// subtree so Tailwind font-sans/font-mono resolve to the approved
// faces inside the Live Center only.
const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});
const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

export default function LiveCenterLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${manrope.variable} ${jetbrainsMono.variable}`}
      style={
        {
          "--font-sans": "var(--font-manrope)",
          "--font-mono": "var(--font-jetbrains-mono)",
          fontFamily: "var(--font-manrope), Manrope, Arial, Helvetica, sans-serif",
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}
