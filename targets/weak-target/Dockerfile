# Intentionally-vulnerable NETWORK target for the RAFFPOYB Cyber Lab.
#
# Purpose: a self-contained box with weak credentials and legacy services so
# you can practice nmap scanning, service enumeration, and password auditing
# against a machine YOU OWN, on an isolated network with no internet egress.
#
# It is deliberately insecure. NEVER expose this to a real network. It is not
# published to the host — reach it only from the toolbox container.
FROM debian:12-slim

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
      openssh-server vsftpd netcat-traditional procps \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /run/sshd \
    # --- deliberately weak accounts (lab only) ---
    && useradd -m -s /bin/bash labuser  && echo 'labuser:password123' | chpasswd \
    && useradd -m -s /bin/bash operator && echo 'operator:operator'   | chpasswd \
    && echo 'root:toor' | chpasswd \
    # --- deliberately weak SSH config (lab only) ---
    && sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin yes/'        /etc/ssh/sshd_config \
    && sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication yes/' /etc/ssh/sshd_config \
    # a flag to grab once you get in (CTF-style)
    && echo 'FLAG{raffpoyb_weak_creds_are_easy}' > /root/flag.txt

EXPOSE 21 22

# start FTP then SSH in the foreground
CMD ["/bin/sh", "-c", "service vsftpd start >/dev/null 2>&1 || true; exec /usr/sbin/sshd -D -e"]
