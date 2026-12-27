#!/bin/bash
# A name for what a commit runs and tests, whatever its commit is called: the same after a merge, and after a change to words about the work only.
# usage: tools/code-id.sh [commit]
set -euo pipefail
git ls-tree -r --full-tree "${1:-HEAD}" | grep -vE $'\t(docs/|assets-src/|[A-Z_]+\\.md$)' | git hash-object --stdin
