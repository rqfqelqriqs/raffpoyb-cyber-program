# 08 — Tooling

## What's in the toolbox
Base image: `kalilinux/kali-rolling`, curated to a lean set (see
`toolbox/Dockerfile`):

| area | tools |
|---|---|
| recon / scan | `nmap`, `whatweb`, `dnsutils`, `ping` |
| web | `sqlmap`, `nikto`, `gobuster`, `dirb`, `wfuzz`, `ffuf` |
| password auditing | `hydra`, `john`, `hashid`, `hashcat` |
| fundamentals | `netcat`, `curl`, `wget`, `ssh`, `python3`, `git`, `jq`, `vim` |
| wordlists | `/usr/share/wordlists/` (incl. `rockyou.txt`, unpacked) |

> These are standard, dual-use security tools. In this lab they only ever point
> at the targets you host. See [`02-rules-of-engagement.md`](02-rules-of-engagement.md).

## Adding tools
The toolbox has **no internet at runtime** (by design). To add tools, edit
`toolbox/Dockerfile` and rebuild:

```dockerfile
RUN apt-get update && apt-get install -y --no-install-recommends \
      binwalk yara radare2 exiftool seclists && \
    rm -rf /var/lib/apt/lists/*
```
```bash
./bin/lab build && ./bin/lab restart toolbox
```

### Metasploit
Metasploit is large, so it's not installed by default. Add it when you need it:
```dockerfile
RUN apt-get update && apt-get install -y --no-install-recommends metasploit-framework \
    && rm -rf /var/lib/apt/lists/*
```
Rebuild, then inside the toolbox: `msfconsole`.

### Python packages
```dockerfile
RUN pipx install <tool>        # e.g. some recon/exploitation CLIs
```

### SecLists (big wordlist collection)
```dockerfile
RUN apt-get update && apt-get install -y --no-install-recommends seclists \
    && rm -rf /var/lib/apt/lists/*
# -> /usr/share/seclists/
```

## Persisting work
- `/loot` in the toolbox ↔ `./loot/` on your host (git-ignored). Save scan output,
  notes, and reports there.
- Prefer committing *tooling and docs*, never captured data or credentials.

## The web control panel
- `control-panel/server.py` — stdlib-only backend; binds `127.0.0.1` and runs a
  fixed whitelist of `docker compose` actions.
- `control-panel/static/` — the dashboard (no build step, no npm).
- Change the port: `./bin/lab ui --port 8088` or `LAB_UI_PORT=8088` in `.env`.
