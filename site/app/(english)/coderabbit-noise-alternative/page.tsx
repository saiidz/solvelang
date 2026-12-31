import type { Metadata } from "next";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/coderabbit-noise-alternative/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "CodeRabbit Too Noisy? Tune It First, Then Consider Verification",
  description: "CodeRabbit's own quiet profile cuts inline comments to critical and major findings. If review comments are still noise for your team, SolveLang Verification posts one graded receipt instead of a comment thread.",
  alternates: { canonical: "https://www.solve-lang.com/coderabbit-noise-alternative/" },
};

export default function Page() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-canvas via-panel to-canvas text-ink">
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-accent">SolveLang CodeRabbit Noise Alternative</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight sm:text-6xl">CodeRabbit too noisy? Tune it first. Then decide what you actually need.</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted sm:text-xl">This page is for teams whose complaint is volume, not quality: too many inline comments to read on every pull request. The honest first step is CodeRabbit&apos;s own setting, not a replacement. The second step is asking whether comments are the artifact your team needs at all.</p>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Step 1: turn CodeRabbit down (its own docs, read December 24, 2026)</h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-6 leading-7 text-muted">
          <li>The review profile controls inline volume. <code className="text-accent">quiet</code> posts inline comments only for critical and major findings and groups the rest in collapsed sections; <code className="text-accent">chill</code> is the default; <code className="text-accent">assertive</code> lets every severity appear inline.</li>
          <li>Set it in <code className="text-accent">.coderabbit.yaml</code> under <code className="text-accent">reviews.profile</code>, or in the app under Reviews, General. CodeRabbit&apos;s troubleshooting advice for too many comments is exactly this switch.</li>
          <li>Tone instructions change wording, not volume — CodeRabbit states this plainly, so do not expect a tone prompt to fix a volume problem.</li>
        </ul>
        <pre className="mt-4 max-w-3xl whitespace-pre-wrap break-all rounded-xl bg-canvas p-4 text-sm leading-6 text-accent">{`reviews:
  profile: quiet`}</pre>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Step 2: if the thread itself is the noise</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">Some teams do not want fewer comments; they want a different artifact. SolveLang Verification does not review the diff with opinions. It runs your repository&apos;s own checks against the combined tree the pull request lands as, and posts one check run plus one receipt comment: every finding graded verified, failed, or unverified, with the run evidence behind the grade. Report-only by default, so nothing blocks a merge until you switch a repository to enforce. There is no inline thread to triage because there are no inline comments.</p>
        <div className="mt-6 max-w-4xl overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm leading-6">
            <caption className="pb-3 text-left font-semibold text-ink">Noise shape, from each product&apos;s own published pages, read December 24, 2026</caption>
            <thead>
              <tr className="border-b border-line text-ink">
                <th scope="col" className="py-2 pr-4 font-semibold">Question</th>
                <th scope="col" className="py-2 pr-4 font-semibold">CodeRabbit</th>
                <th scope="col" className="py-2 font-semibold">SolveLang Verification</th>
              </tr>
            </thead>
            <tbody className="text-muted">
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">What lands on the PR</th><td className="py-2 pr-4">Summary, walkthrough and inline comments</td><td className="py-2">One check run and one graded receipt</td></tr>
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">Volume control</th><td className="py-2 pr-4">quiet / chill / assertive profile</td><td className="py-2">No inline comments to control</td></tr>
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">Runs your own test suite</th><td className="py-2 pr-4">No</td><td className="py-2">Yes, on the combined tree</td></tr>
              <tr className="border-b border-line"><th scope="row" className="py-2 pr-4 font-semibold text-ink">Current price shape</th><td className="py-2 pr-4">Pay per review in Carrots ($1 each; re-reviews count again), or existing seat plans from $24/dev/mo billed annually</td><td className="py-2">Free for public repositories; private repositories: $900 pilot up to 200 PR checks, then $100–$400/mo</td></tr>
            </tbody>
          </table>
        </div>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight sm:text-3xl">Which one fits</h2>
        <p className="mt-4 max-w-3xl leading-7 text-muted">If the findings are good and only the volume hurts, keep CodeRabbit and set <code className="text-accent">quiet</code> — that is a one-line fix and this page just gave it to you. If your team keeps asking a different question before merging — did the checks pass on the tree that lands, and what is still unverified? — that is verification, and it can run beside a reviewer rather than instead of one. The full side-by-side is on <a href="/vs/coderabbit/" className="font-semibold text-accent">Verification vs CodeRabbit</a>. Sources: <a href="https://docs.coderabbit.ai/pr-reviews/review-style" className="font-semibold text-accent">CodeRabbit review profile docs</a> and <a href="https://www.coderabbit.ai/pricing" className="font-semibold text-accent">CodeRabbit pricing</a>, read December 24, 2026.</p>
        <p className="mt-10 leading-7 text-muted">Try the receipt shape free: <a href="https://verify.solve-lang.com/install?utm_source=solve-lang.com&utm_medium=seo&utm_campaign=coderabbit-noise-alternative" className="font-semibold text-accent">install SolveLang Verification</a> — free for public repositories, report-only by default. Or read the public proof first: <a href="/verification/proof/" className="font-semibold text-accent">the graded proof page</a>.</p>
        <nav aria-label="Related pages" className="mt-12 border-t border-line pt-6">
          <h2 className="text-lg font-semibold">Keep comparing</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 leading-7">
            <li><a href="/vs/coderabbit/" className="font-semibold text-accent">Verification vs CodeRabbit</a></li>
            <li><a href="/ai-code-verification/" className="font-semibold text-accent">What AI code verification means</a></li>
            <li><a href="/pricing/" className="font-semibold text-accent">Verification pricing</a></li>
            <li><a href="/learn/" className="font-semibold text-accent">Learn guides</a></li>
          </ul>
        </nav>
      </section>
    </main>
  );
}
