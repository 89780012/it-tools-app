#!/usr/bin/env python3
"""Record a verified new tool before building its release, preserving retry dates."""
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys


def update(project, tool_id):
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', tool_id):
        raise ValueError('Invalid tool ID')
    if not (project / 'src/app/[locale]/tools' / tool_id / 'page.tsx').is_file():
        raise ValueError('Tool page does not exist')
    path = project / 'src/lib/tool-releases.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    releases = json.loads(path.read_text()) if path.exists() else []
    if any(release['id'] == tool_id for release in releases):
        return
    releases.insert(0, {'id': tool_id, 'releasedAt': datetime.now(timezone.utc).isoformat()})
    path.write_text(json.dumps(releases, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    update(Path.cwd(), sys.argv[1])
