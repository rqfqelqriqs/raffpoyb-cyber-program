# 01 — Getting started

## 1. Prerequisites
- Docker Engine + `docker compose` v2 (Docker Desktop on Mac/Windows includes both).
- Python 3 (for the web control panel — stdlib only).
- Verify everything and the containment posture:
  ```bash
  ./bin/lab check
  ```

## 2. Start the lab
```bash
./bin/lab up            # core: toolbox + dvwa + juiceshop
./bin/lab up --all      # also build/start webgoat + weak-target
```
The **first** run builds the Kali toolbox and pulls the target images — expect
several minutes and a few GB of downloads. After that, `up`/`down` are quick.

## 3. See what's running
```bash
./bin/lab status
```
```
● dvwa         up    web        http://127.0.0.1:8081
● juiceshop    up    web        http://127.0.0.1:8082
○ webgoat      down  web        http://127.0.0.1:8083/WebGoat
● toolbox      up    tools      attacker shell (docker compose exec toolbox bash)
```

## 4. Attack from the toolbox (terminal)
```bash
./bin/lab shell
# inside the toolbox:
nmap -sV dvwa juiceshop
curl -s http://dvwa/ | head
```
Note: inside the lab network you reach targets by **service name** (`dvwa`,
`juiceshop`, `weak-target`). From your host browser you use `127.0.0.1:<port>`.

## 5. Or use the web control panel
```bash
./bin/lab ui
# open http://127.0.0.1:7474
```
Start/stop targets, watch status, and click through to each app.

## 6. Save findings
Anything you drop in `/loot` inside the toolbox shows up in `./loot/` on your
host (and is git-ignored). Good place for nmap output, notes, screenshots.

## 7. Tear down
```bash
./bin/lab down          # stop & remove containers + network
./bin/lab clean         # also remove the built images (frees disk)
```

Next: **[02 — Rules of engagement](02-rules-of-engagement.md)**.
