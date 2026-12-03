# 02 — Rules of engagement

This is what separates a *professional* lab from a liability. Read it once;
live by it.

## The one rule
**Only ever attack the targets in this lab, which you own and run yourself.**

Everything downstream follows from that.

## Do
- Keep the lab isolated. The `labnet` network is `internal: true` — leave it that way.
- Keep UI ports bound to `127.0.0.1`. `./bin/lab check` warns if that changes.
- Fill in [`../AUTHORIZATION.md`](../AUTHORIZATION.md) — build the habit of defining
  scope before you touch anything, even when the scope is "my own containers."
- Keep findings local, in `loot/` (git-ignored).
- Reset a target instead of leaving it in a weird state: `./bin/lab restart <svc>`.

## Don't
- Don't point any tool here at a system you don't own or aren't explicitly
  authorized to test — not a website, not an IP you found, not someone's account.
- Don't remove the network isolation to reach the internet or a real host.
- Don't store anyone's real personal data in this lab.
- Don't use what you learn to access accounts, devices, or data without permission.

## The law (short version)
Accessing or attacking computers, accounts, or data without authorization is a
crime in most places regardless of intent or whether damage occurs — e.g. the
**US Computer Fraud and Abuse Act**, the **UK Computer Misuse Act 1990**, the EU
directive on attacks against information systems. "I was just learning" is not a
defense. This lab exists precisely so you can learn the real skills without ever
going near that line.

## Want to practice on "real" targets, legally?
Use sanctioned platforms with built-in authorization:
- **PortSwigger Web Security Academy** (free, web-focused)
- **TryHackMe**, **Hack The Box** (guided + CTF machines)
- **VulnHub** (downloadable vulnerable VMs — like this lab, but as full VMs)
- A **bug-bounty program** with a published scope, or a client engagement with a
  signed statement of work.

## Reporting mindset
Even here, practice writing up what you find: the vulnerability, where it is, how
you verified it, impact, and a remediation. That write-up — not the exploit — is
the deliverable clients and employers actually pay for. See
[`04-web-app-security.md`](04-web-app-security.md) for a template.
