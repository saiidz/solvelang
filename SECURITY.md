# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.5.x   | Yes       |
| < 0.5   | No        |

## Reporting a vulnerability

Please report vulnerabilities privately. Do not open a public issue for a
security problem.

Email **hello@solve-lang.com** with:

- the affected component and version,
- a description of the issue and its impact,
- reproduction steps or a proof of concept, if you have one.

We aim to acknowledge reports within 3 business days and to provide an
initial assessment within 7 business days. We will keep you updated as we
work on a fix, and we will credit you on disclosure unless you prefer to
remain anonymous.

## Scope notes

The SolveLang MCP server is read-only by design: it never executes
workflows or repository code and never mutates repositories. Reports
about the hosted SolveLang services (Verification, Runner Minutes, Team
Context) are in scope at the same address.

## Security in the hosted services

- Runner jobs run on fresh, single-job machines, destroyed when the job ends.
- Merge Governance writes every decision to an audit log with its reason, lands
  batches only on a fully green combined tree, and can be halted by kill switch.
- Verification findings are graded verified / failed / unverified; unverified
  findings are published as unverified, never upgraded.
- The MCP server is read-only by design; the hosted anonymous tier exposes only
  the read-only tools, and an invalid presented credential is refused outright.
- The admin console requires a password plus a TOTP second factor.
