#!/bin/sh
# Puts the real current time on PROGRESS.md. Run after editing it.
cd "$(dirname "$0")/.." && sed -i '' "s/^Last updated: .*/Last updated: $(date '+%-d %B %Y, %H:%M')/" PROGRESS.md && grep '^Last updated' PROGRESS.md
