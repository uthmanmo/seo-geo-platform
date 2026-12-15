#!/bin/bash
# Offline preflight only. This script cannot start an app, package manager, database or crawler.
set -euo pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin

fail() { printf 'Containment refused: %s\n' "$1" >&2; exit 1; }
[[ $# == 1 ]] || fail 'provide exactly one new, empty scratch directory'
root=/tmp/rasad-scratch
run=$1
[[ "$run" =~ ^/tmp/rasad-scratch/preview-preflight-[a-zA-Z0-9]+$ ]] || fail 'invalid scratch path'
[[ -d "$run" && -O "$run" && ! -L "$run" ]] || fail 'scratch must be your own directory, not a symlink'
[[ $(realpath -e "$root") == "$root" && $(realpath -e "$run") == "$run" ]] || fail 'noncanonical scratch path'
[[ $(stat -c %a "$root") == 700 && $(stat -c %a "$run") == 700 && -O "$root" ]] || fail 'scratch must be private'
shopt -s nullglob dotglob
entries=("$run"/*)
(( ${#entries[@]} == 0 )) || fail 'scratch directory is not empty; leave it intact'
[[ -x /usr/bin/bwrap && -x /usr/sbin/ip && -x /usr/bin/python3 ]] || fail 'Linux Bubblewrap, iproute2 and Python 3 are required; no fallback'

# Close inherited host descriptors before the namespace starts, preserving only console output.
exec /usr/bin/python3 -I -B -S -c '
import os
import sys
for entry in os.listdir("/proc/self/fd"):
    fd = int(entry)
    if fd > 2:
        try:
            os.close(fd)
        except OSError as error:
            if error.errno != 9:
                raise
run = sys.argv[1]
fd = os.open(run, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
opened = os.fstat(fd)
if opened.st_uid != os.getuid() or opened.st_mode & 0o777 != 0o700 or os.listdir(fd):
    raise SystemExit("Containment refused: invalid or nonempty open scratch directory")
os.set_inheritable(fd, True)
argv = [str(fd) if arg == "@RUN_FD@" else arg for arg in sys.argv[2:]]
os.execv(argv[0], argv)
' "$run" /usr/bin/bwrap --unshare-user --unshare-net --unshare-pid --unshare-ipc --unshare-uts \
  --clearenv --new-session --die-with-parent \
  --ro-bind /usr /usr --ro-bind /bin /bin --ro-bind /lib /lib --ro-bind-try /lib64 /lib64 \
  --proc /proc --remount-ro /proc --bind-fd @RUN_FD@ /tmp/rasad-scratch --remount-ro / \
  --chdir /tmp/rasad-scratch --setenv PATH /usr/bin:/bin:/usr/sbin:/sbin \
  --setenv HOME /tmp/rasad-scratch/home --setenv TMPDIR /tmp/rasad-scratch/tmp \
  --setenv XDG_CACHE_HOME /tmp/rasad-scratch/cache --setenv XDG_CONFIG_HOME /tmp/rasad-scratch/config \
  --setenv XDG_DATA_HOME /tmp/rasad-scratch/data --setenv XDG_STATE_HOME /tmp/rasad-scratch/state \
  --setenv COREPACK_HOME /tmp/rasad-scratch/corepack --setenv COREPACK_DEFAULT_TO_LATEST 0 \
  --setenv COREPACK_ENABLE_NETWORK 0 /bin/bash --noprofile --norc -ec '
  fail() { printf "Containment refused: %s\n" "$1" >&2; exit 1; }
  root=0 scratch=0
  while read -r _ _ _ _ path flags _; do
    case "$path:$flags" in
      /:ro,*) root=1 ;;
      /tmp/rasad-scratch:rw,*) scratch=1 ;;
      *:ro,*) ;;
      *) fail "unexpected writable mount" ;;
    esac
  done </proc/self/mountinfo
  (( root == 1 && scratch == 1 )) || fail "required mount missing"
  links=$(/usr/sbin/ip -o link show)
  [[ "$links" == "1: lo:"* && "$links" != *$'\''\n'\''* ]] || fail "non-loopback interface"
  v4=$(/usr/sbin/ip route show)
  v6=$(/usr/sbin/ip -6 route show default)
  [[ -z "$v4" && -z "$v6" ]] || fail "network route present"
  for fd in /proc/$$/fd/*; do
    case "${fd##*/}" in 0|1|2) ;; *) [[ ! -e "$fd" && ! -L "$fd" ]] || fail "unexpected open descriptor";; esac
  done
  mkdir -m 700 -- "$HOME" "$TMPDIR" "$XDG_CACHE_HOME" "$XDG_CONFIG_HOME" "$XDG_DATA_HOME" "$XDG_STATE_HOME" "$COREPACK_HOME" /tmp/rasad-scratch/pnpm-store
  printf "Containment preflight passed; scratch retained; no app, database, package manager or crawler run.\n"
'
