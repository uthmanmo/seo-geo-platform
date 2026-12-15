# Offline preview containment preflight

This test-only check verifies an empty local containment boundary. It does not build or start Rasad, a database, a package manager, a browser, a worker, or a crawler. It does not forward a port or provide a preview URL. No credentials or existing build are needed.

On a Linux test host with unprivileged namespaces, Bubblewrap, iproute2 and Python 3, use a private `/tmp/rasad-scratch` owned by your account (mode `700`). Make a fresh directory and run only this preflight:

```sh
run=$(mktemp -d /tmp/rasad-scratch/preview-preflight-XXXXXX) &&
  env -u BASH_ENV /bin/bash scripts/e2e-preview-containment.sh "$run"
```

The preflight refuses noncanonical, nonempty, nonprivate or differently named scratch. It checks a read-only root and OS mounts, one writable scratch mount, loopback-only networking and no extra open descriptors. It creates empty cache and temp directories inside that scratch only. It clears the inherited environment, does not mount the host home or sockets and has no fallback if containment cannot be verified. Do not run a package-manager version probe, download, install, or launch an app after a pass on the strength of this test alone. The preflight process has exited by then; a future launcher must establish and verify its own containment before doing any work.

All scratch from this check is retained. No removal is performed. A future database or cleanup step needs a separate disposable-run manifest and proof of retention or exact authorized cleanup. This check does not establish compatibility on GitHub Codespaces or authorize a hosted rehearsal.
