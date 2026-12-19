import type { Metadata } from "next";
import { MergeGovernanceAccount } from "@/app/account/merge-governance/MergeGovernanceAccount";

export const metadata: Metadata = {
  title: "Merge Governance — SolveLang account",
  description:
    "Connect GitHub, pick the repositories to govern, enable merge governance with one click, and work your queue from your own account.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <MergeGovernanceAccount />;
}
