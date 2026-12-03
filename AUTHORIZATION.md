# Authorization & Scope

> Fill this in before you run anything. A professional security practitioner
> never touches a system they are not explicitly authorized to test. In this
> lab the authorization is simple — **you own every target** — but keeping the
> habit is the point.

## Scope statement

- **Operator:** _your name_
- **Date:** _YYYY-MM-DD_
- **Environment:** RAFFPOYB Cyber Lab (local Docker, isolated `labnet`)
- **Authorized targets (in scope):**
  - `dvwa`         — 127.0.0.1:8081
  - `juiceshop`    — 127.0.0.1:8082
  - `webgoat`      — 127.0.0.1:8083 (when enabled)
  - `weak-target`  — internal only, reachable from the toolbox (when enabled)
- **Out of scope:** everything else. Any host, IP, domain, account, or person
  that is not a container in this lab. No exceptions.

## Rules

1. Only the targets listed above. Never point lab tools at third-party
   systems, public websites, or any account you do not own.
2. The lab network has no internet egress by design. Do not remove that
   containment to "make an exploit work" against something external.
3. Findings and captured data stay in `loot/` on your machine. Don't exfiltrate
   anyone's personal data — there isn't any here, and there never should be.
4. If you want to practice against real systems, use a formal engagement with
   written authorization (a signed statement of work / bug-bounty scope), or a
   sanctioned platform (HackTheBox, TryHackMe, PortSwigger Web Security Academy).

Doing security work against systems you don't own or aren't authorized to test
is illegal in most jurisdictions (e.g. the US CFAA, the UK Computer Misuse Act)
regardless of intent. This lab exists so you never have to.
