#!/usr/bin/env bash
# Requires Linux user namespaces, iproute2, Python 3 and the existing built audit test app.
set -euo pipefail
cd "$(dirname "$0")/.."
export TMPDIR=/tmp/rasad-scratch
[[ "$(realpath "$TMPDIR")" == "$TMPDIR" ]]
exec unshare --map-user="$(id -u)" --map-group="$(id -g)" --keep-caps -nm bash -euc '
  mount --make-rprivate /
  ip link set lo up
  [[ "$(ip -o link show | wc -l)" -eq 1 ]]
  [[ -z "$(ip route show default)" && -z "$(ip -6 route show default)" ]]
  sysctl -qw net.ipv4.ip_unprivileged_port_start=0
  dir=$(mktemp -d "$TMPDIR/audit-browser-dns-XXXXXX")
  printf "nameserver 127.0.0.1\noptions timeout:1 attempts:1\n" > "$dir/resolv.conf"
  mount --bind "$dir/resolv.conf" /etc/resolv.conf
  : > "$dir/txt"
  python3 scripts/e2e-audit-local-dns.py "$dir" &
  dns_pid=$!
  trap '\''kill "$dns_pid"; wait "$dns_pid" || true'\'' EXIT
  for _ in {1..30}; do [[ ! -f "$dir/ready" ]] || break; sleep 0.1; done
  [[ -f "$dir/ready" ]]
  export AUDIT_PROOF_METHOD=dns_txt AUDIT_PROOF_BROWSER_DNS_DIR="$dir"
  node --import tsx scripts/e2e-audit-proof.ts
'
