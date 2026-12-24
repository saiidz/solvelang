import "../globals.css";

// Root layout for the embeddable tools (/embed/*).
//
// These pages are iframed by third-party blogs and newsletters, so
// they live outside the (english) route group, whose layout is the
// root layout for the English site, and must not gain the English
// site's header, footer, or theme machinery. The globals import
// carries the design tokens (bg-canvas, text-ink, text-body,
// text-accent) the checker is styled with. Framing for this segment
// is allowed by the /embed/* customHeaders block in customHttp.yml; the
// rest of the site keeps frame-ancestors 'none'.
export default function EmbedRootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" dir="ltr">
      <body>{children}</body>
    </html>
  );
}
