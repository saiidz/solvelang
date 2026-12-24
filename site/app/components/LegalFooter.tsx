import Link from "next/link";
import legalContent from "../legal-content.json";

export function LegalFooter() {
  return <footer className="border-t border-white/10 bg-[#0a0e1a] px-6 py-4 text-sm leading-6 text-slate-300 sm:py-6 sm:leading-7">
    <div className="mx-auto mb-6 grid max-w-6xl gap-6 sm:grid-cols-2">
      <nav aria-label="Products">
        <p className="mb-2 font-semibold text-white">Products</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 sm:gap-x-5 sm:gap-y-2">
          <Link href="/services/">Runner Minutes</Link><Link href="/ai-code-verification/">Verification</Link>
          <Link href="/process-solution/">Merge Governance</Link><Link href="/ci-bill-check/">CI Bill Check</Link>
          <Link href="/pricing/">Pricing</Link>
        </div>
      </nav>
      <nav aria-label="More from SolveLang">
        <p className="mb-2 font-semibold text-white">More from SolveLang</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 sm:gap-x-5 sm:gap-y-2">
          <Link href="/services/">Team Context</Link><Link href="/mcp/">API Access &amp; MCP</Link>
          <Link href="/repo-fix-audit/">Repo Fix Audit</Link><Link href="/services/">Services</Link>
          <Link href="/studio/">Studio &amp; Language</Link><Link href="/docs/">Docs</Link>
        </div>
      </nav>
    </div>
    <nav aria-label="Policies and business contact" className="mx-auto flex max-w-6xl flex-wrap gap-x-4 gap-y-1 sm:gap-x-5 sm:gap-y-2">
      <Link href="/privacy-policy/">Privacy policy</Link><Link href="/cookie-policy/">Cookie policy</Link>
      <Link href="/terms/">Terms of use</Link><Link href="/refund-policy/">Refund policy</Link><Link href="/data-processing/">Data processing</Link><Link href="/subprocessors/">Subprocessors</Link><Link href="/acceptable-use/">Acceptable use</Link><Link href="/withdraw/">Withdrawal</Link>
      <a href={`mailto:${legalContent.supportEmail}`}>{legalContent.supportEmail}</a>
    </nav><nav aria-label="Social profiles" className="mx-auto mt-2 flex max-w-6xl flex-wrap gap-x-4 gap-y-1 sm:gap-x-5 sm:gap-y-2"><a href="https://github.com/saiidz/solvelang" target="_blank" rel="noreferrer">GitHub</a><a href="https://x.com/solve_lang" target="_blank" rel="noreferrer">X (@solve_lang)</a></nav><p className="mx-auto mt-2 max-w-6xl text-slate-400">Operator: {legalContent.operator}.</p>
  </footer>;
}
