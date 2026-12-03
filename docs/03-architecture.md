# 03 — Architecture & how isolation works

```
                    your host (browser)
                           │  127.0.0.1:8081/8082/8083  (localhost only)
                           ▼
   ┌───────────────────────────────────────────────────────────┐
   │  labnet   (docker bridge, internal: true  →  NO internet)   │
   │                                                             │
   │   ┌──────────┐   ┌──────┐ ┌───────────┐ ┌─────────┐         │
   │   │ toolbox  │──▶│ dvwa │ │ juiceshop │ │ webgoat │  ...    │
   │   │ (Kali)   │   └──────┘ └───────────┘ └─────────┘         │
   │   │          │──▶┌─────────────┐                            │
   │   └──────────┘   │ weak-target │  (internal only)           │
   │                  └─────────────┘                            │
   └───────────────────────────────────────────────────────────┘
                 ▲ no egress — targets cannot reach the internet
```

## Containment, concretely

### 1. No internet egress
`labnet` is declared `internal: true` in `docker-compose.yml`. Docker does not
attach an external gateway to an internal network, so **containers on it can't
reach the internet**. Why it matters:
- A vulnerable app you're poking at can't be turned into a launchpad against
  real hosts.
- Exploits that try to "call home" (reverse shells to the internet, data
  exfil) simply fail — so your experiments can't leak out.
- Reverse shells *within the lab* (toolbox ⇄ target) still work, because those
  stay on `labnet`.

Published host ports still work on an internal network — that's host→container
port forwarding handled by Docker on your machine, independent of the network's
(missing) internet route.

### 2. Localhost-only exposure
Every published port is written as `127.0.0.1:<host>:<container>`. That binds the
port to the loopback interface, so the vulnerable apps are reachable from *your
machine's browser* but **not** from other devices on your Wi-Fi/LAN or the
internet. `./bin/lab check` flags any port that isn't pinned to `127.0.0.1`.

### 3. Service-name networking
Inside `labnet`, Docker's embedded DNS resolves service names. From the toolbox:
`nmap dvwa`, `curl http://juiceshop:3000`, `hydra ... ssh://weak-target`.
Container-internal ports (e.g. Juice Shop's `3000`) are used *inside* the lab;
the `127.0.0.1:8082` mapping is only for your host browser.

### 4. Reset-ability
Containers are disposable. Targets keep state only while running; `./bin/lab
down` removes them and the network. Nothing from the lab is written outside the
project except what you deliberately save to `loot/`.

## Trust boundaries (know the limits)
- Containers share the host kernel. Isolation here is for **network containment
  and convenience**, not a guarantee against a container escape.
- Therefore: **do not detonate real malware in these containers.** For that, use
  a disposable VM with no network — see
  [`07-malware-analysis-vm.md`](07-malware-analysis-vm.md).
- The `weak-target` and `toolbox` images are intentionally insecure / powerful.
  Keep them off any real network.
