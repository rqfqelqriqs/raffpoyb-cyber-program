# 04 — Web application security

Targets: **DVWA** (`:8081`), **OWASP Juice Shop** (`:8082`), **WebGoat**
(`:8083`, enable with `--web-extra`).

## Setup
```bash
./bin/lab up --web-extra
```
- **DVWA:** browse http://127.0.0.1:8081 → login `admin` / `password` →
  *Setup/Reset DB* → *Create / Reset Database*. Set DVWA Security to **Low** to
  start, then work up to High.
- **Juice Shop:** http://127.0.0.1:8082 — start by finding the score board.
- **WebGoat:** http://127.0.0.1:8083/WebGoat — register a local account, work the
  lessons.

## A sane learning path (OWASP-ish)
1. **Recon** — map the app. From the toolbox:
   ```bash
   ./bin/lab shell
   whatweb http://dvwa/
   gobuster dir -u http://dvwa/ -w /usr/share/wordlists/dirb/common.txt
   ```
2. **Injection (SQLi)** — DVWA "SQL Injection". Try by hand first, then:
   ```bash
   sqlmap -u "http://dvwa/vulnerabilities/sqli/?id=1&Submit=Submit" \
          --cookie="PHPSESSID=<yours>; security=low" --batch --dbs
   ```
   (Grab your cookie from the browser devtools. Understand *why* it works before
   letting sqlmap do it for you.)
3. **XSS** — reflected/stored/DOM in DVWA + Juice Shop. Learn the difference and
   the fixes (output encoding, CSP).
4. **Broken auth / sessions** — weak passwords, predictable tokens, missing
   rate-limiting.
5. **Access control** — IDOR / forced browsing (Juice Shop is great for this).
6. **CSRF, SSRF, file upload, command injection** — DVWA has dedicated modules.

## Practice the write-up (this is the real skill)
For each finding, record in `loot/`:

```markdown
### Finding: <short title>
- **Target / location:** dvwa — /vulnerabilities/sqli (param `id`)
- **Severity:** High
- **Summary:** Unparameterized query allows UNION-based SQL injection.
- **Steps to reproduce:** 1) ... 2) ... 3) ...
- **Evidence:** <request/response, screenshot path>
- **Impact:** Full read of the application database (users, password hashes).
- **Remediation:** Parameterized queries / prepared statements; least-privilege DB user.
```

A clean, reproducible report with impact + remediation is what employers and
clients actually buy — not the exploit itself.

## Handy toolbox commands
```bash
nikto -h http://juiceshop:3000           # quick web server scan
ffuf -u http://dvwa/FUZZ -w /usr/share/wordlists/dirb/common.txt
curl -i http://juiceshop:3000/rest/products/search?q=test
```
