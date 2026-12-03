# 06 — CTF / general practice

The toolbox + isolated network make a solid base for CTF-style practice.

## Use the toolbox as your CTF box
```bash
./bin/lab up
./bin/lab shell
```
You get nmap, sqlmap, nikto, gobuster/ffuf, hydra, john, hashid, netcat, python3,
git, and the classic wordlists under `/usr/share/wordlists/`. Everything you save
to `/loot` persists on your host in `./loot/`.

## Grab the built-in flag
`weak-target` hides a flag once you get in:
```bash
./bin/lab up --net
./bin/lab shell
hydra -l labuser -P <(echo password123) ssh://weak-target
ssh labuser@weak-target 'cat /root/flag.txt'   # after you've "earned" it
```

## Add your own challenges
Two easy patterns:

**A. A challenge container.** Create `targets/<name>/Dockerfile`, then add a
service to `docker-compose.yml` on `labnet` under a profile:
```yaml
  mychallenge:
    build: ./targets/mychallenge
    networks: [labnet]
    profiles: ["ctf"]
```
Start it with `docker compose --profile ctf up -d mychallenge`.

**B. Static files / binaries.** Drop pwn/crypto/forensics artifacts into `loot/`
(host) → they appear in `/loot` inside the toolbox for analysis with `python3`,
`john`, `binwalk` (add via `pip`/apt in the toolbox), etc.

## Offline-friendly
Because `labnet` has no egress, this works fully offline once images are built —
handy for a plane, a locked-down network, or a CTF venue.

## Hashes & crypto
```bash
hashid '$1$abc$...'                 # identify a hash type
john --wordlist=/usr/share/wordlists/rockyou.txt hashes.txt
```

## Good public ladders
PicoCTF, OverTheWire (Bandit → Natas → Leviathan), PortSwigger Web Security
Academy, TryHackMe, Hack The Box. All sanctioned and legal to practice on.
