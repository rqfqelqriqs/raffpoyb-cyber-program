# RAFFPOYB Cyber Lab

A **professional, isolated sandbox for authorized cybersecurity experiments.**
Spin up intentionally-vulnerable targets you host yourself, attack them from a
curated toolbox, and learn — all on a network with **no internet access**, driven
by either a **terminal CLI** or a **web control panel**.

> ⚠️ **Authorized, isolated use only.** Every target here is a container *you*
> run and own. Never point these tools at systems you don't own or aren't
> explicitly authorized to test. See [`AUTHORIZATION.md`](AUTHORIZATION.md) and
> [`docs/02-rules-of-engagement.md`](docs/02-rules-of-engagement.md).

---

## Why it's a "sandbox"

- **Isolated network.** The lab runs on a Docker network marked `internal: true`
  — the targets have **no route to the internet**. A compromised box can't call
  home or pivot onto your real network.
- **Localhost only.** Web UIs are published to `127.0.0.1` exclusively, so nothing
  is reachable from your LAN or the internet.
- **You own everything.** Targets are standard, deliberately-vulnerable training
  apps (DVWA, OWASP Juice Shop, WebGoat) plus a weak host box for network practice.
- **Reproducible & disposable.** One command up, one command down. Break a box?
  `./bin/lab down && ./bin/lab up`.

## Requirements

- Docker Engine + the `docker compose` v2 plugin (Docker Desktop includes both)
- Python 3 (stdlib only — used by the web control panel; no `pip install` needed)
- ~6–8 GB free disk for images on first build

## Quick start

```bash
git clone <this-repo> raffpoyb-cyber-program
cd raffpoyb-cyber-program

./bin/lab check      # verify docker + the containment safety checks
./bin/lab up         # build + start the core lab (first run takes a while)
./bin/lab status     # see what's running and where to reach it
```

Then pick your interface:

```bash
./bin/lab shell      # terminal: drop into the Kali attacker toolbox
./bin/lab ui         # web: open the control panel at http://127.0.0.1:7474
```

`make up`, `make ui`, `make down` … work too.

## The two interfaces

### 1. Terminal CLI  (`./bin/lab`)
Terminal-friendly and SSH-friendly — colored status tables, subcommands, and an
interactive menu if you run it with no arguments.

| command | what it does |
|---|---|
| `lab up [--all\|--web-extra\|--net]` | start the lab (core, or with extra targets) |
| `lab down` | stop & remove the lab |
| `lab status` | each target's state + access URL |
| `lab shell [svc]` | shell into a container (default: `toolbox`) |
| `lab ui [--port N]` | launch the web control panel |
| `lab logs [svc]` / `lab restart [svc]` | follow logs / restart |
| `lab check` | docker + containment safety checks |
| `lab clean` | remove containers, networks, images |

### 2. Web control panel  (`./bin/lab ui`)
A dependency-free dashboard (Python stdlib) at `http://127.0.0.1:7474`:
live target status, start/stop per target, start-all / stop-all, one-click links
to each vulnerable app, a containment indicator, and a command-output console.
It binds to localhost only and only runs a fixed whitelist of compose actions.

## Targets

| target | category | access | notes |
|---|---|---|---|
| `toolbox` | tools | `lab shell` | Kali toolbox: nmap, sqlmap, nikto, hydra, gobuster, ffuf, john… |
| `dvwa` | web | http://127.0.0.1:8081 | Damn Vulnerable Web App (login `admin` / `password`) |
| `juiceshop` | web | http://127.0.0.1:8082 | OWASP Juice Shop |
| `webgoat` | web | http://127.0.0.1:8083/WebGoat | OWASP WebGoat — enable with `--web-extra` |
| `weak-target` | net | internal (`nmap weak-target`) | weak SSH/FTP box — enable with `--net` |

## Docs

- [`docs/01-getting-started.md`](docs/01-getting-started.md)
- [`docs/02-rules-of-engagement.md`](docs/02-rules-of-engagement.md) — **read this**
- [`docs/03-architecture.md`](docs/03-architecture.md) — how isolation works
- [`docs/04-web-app-security.md`](docs/04-web-app-security.md)
- [`docs/05-network-pentesting.md`](docs/05-network-pentesting.md)
- [`docs/06-ctf-practice.md`](docs/06-ctf-practice.md)
- [`docs/07-malware-analysis-vm.md`](docs/07-malware-analysis-vm.md) — why this goes in a VM, not a container
- [`docs/08-tooling.md`](docs/08-tooling.md)

## Layout

```
.
├── bin/lab                 # terminal CLI / TUI
├── control-panel/          # web UI (stdlib Python backend + static dashboard)
├── docker-compose.yml      # the isolated lab definition
├── toolbox/                # Kali attacker toolbox image
├── targets/weak-target/    # intentionally-weak network box
├── loot/                   # your findings (git-ignored)
├── docs/                   # guides + rules of engagement
└── AUTHORIZATION.md        # scope template — fill in before you start
```

---
_This repository is for education and authorized security testing only.
Unauthorized access to computer systems is illegal._
