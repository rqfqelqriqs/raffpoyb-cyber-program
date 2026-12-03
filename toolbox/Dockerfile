# Attacker toolbox for the RAFFPOYB Cyber Lab.
# A lean, curated Kali image. These are standard, dual-use security tools —
# in this lab they are only ever pointed at the intentionally-vulnerable
# targets you host yourself. See ../docs/02-rules-of-engagement.md.
FROM kalilinux/kali-rolling

LABEL org.opencontainers.image.title="raffpoyb-lab-toolbox"
LABEL org.opencontainers.image.description="Curated Kali toolbox for an isolated, authorized security lab"

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
      # recon / scanning
      nmap whatweb dnsutils iputils-ping \
      # web testing
      sqlmap nikto gobuster dirb wfuzz ffuf \
      # password auditing (against YOUR OWN lab boxes only)
      hydra john hashid hashcat \
      # fundamentals
      netcat-traditional curl wget openssh-client \
      wordlists \
      python3 python3-pip python3-venv pipx \
      git vim less jq \
      ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    # unpack the classic wordlist so it's ready to use
    && if [ -f /usr/share/wordlists/rockyou.txt.gz ]; then \
         gunzip -kf /usr/share/wordlists/rockyou.txt.gz ; \
       fi

# Handy aliases + a reminder banner on every shell
RUN printf '%s\n' \
  'alias ll="ls -lah"' \
  'echo "[ RAFFPOYB LAB TOOLBOX ] isolated net — targets: dvwa juiceshop webgoat weak-target"' \
  'echo "Only test the lab targets. See /loot for saved findings."' \
  >> /root/.bashrc

WORKDIR /loot
CMD ["/bin/bash"]
