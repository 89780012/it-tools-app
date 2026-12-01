"""Exercise real Git/worker/controller transitions with local model/test/deploy stand-ins."""
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('continuous_tools', SCRIPTS / 'continuous-tools.py')
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


class PipelineTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.project = self.root / 'project'
        self.state = self.root / 'state'
        self.bin = self.root / 'bin'
        self.bin.mkdir()
        self.state.mkdir()
        self.project.mkdir()
        self.git('init', '-b', 'main')
        self.git('config', 'user.email', 'fixture@example.test')
        self.git('config', 'user.name', 'Fixture')
        (self.project / 'script').mkdir()
        for name in ['daily-tool.sh', 'daily-tool-codex.py', 'daily-tool-prompt.md', 'continuous-tools.py', 'update-tool-releases.py']:
            shutil.copy(SCRIPTS / name, self.project / 'script' / name)
        (self.project / 'script/check-tool-seo.py').write_text('print("fixture SEO check")')
        self.page('existing', self.project)
        (self.project / 'src/lib').mkdir()
        (self.project / '.gitignore').write_text('node_modules/\n')
        (self.project / 'deploy.sh').write_text('''#!/bin/bash
set -e
printf 'deploy:%s\\n' "$DAILY_TOOL_RUN_ID" >> "$FIXTURE_LOG"
if [ -f "$FIXTURE_STATE/fail-deploy" ]; then rm "$FIXTURE_STATE/fail-deploy"; exit 1; fi
''')
        self.git('add', '.')
        self.git('commit', '-m', 'baseline')
        origin = self.root / 'origin.git'
        subprocess.run(['git', 'init', '--bare', str(origin)], check=True, capture_output=True)
        self.git('remote', 'add', 'origin', str(origin))
        self.git('push', 'origin', 'main')
        standin = '''#!/usr/bin/env python3
import json,os,sys
from pathlib import Path
state=Path(os.environ['FIXTURE_STATE'])
name=Path(sys.argv[0]).name
slot=os.environ.get('DAILY_TOOL_RUN_ID','')
with open(os.environ['FIXTURE_LOG'],'a') as log: log.write(name+':'+slot+':'+ ' '.join(sys.argv[1:])+'\\n')
if name=='codex':
    tool='fixture-'+slot
    page=Path('src/app/[locale]/tools')/tool/'page.tsx'
    page.parent.mkdir(parents=True,exist_ok=True)
    page.write_text('export default function Tool() {}')
    review=Path('docs/tool-reviews')/(slot+'.json')
    review.parent.mkdir(parents=True,exist_ok=True)
    review.write_text(json.dumps(dict.fromkeys(['navigation','search','mobile','performance','accessibility','conclusion'],'fixture checked')|{'layout_changed':False,'changes':[]}))
    browser=Path('e2e')/(tool+'.spec.ts')
    browser.parent.mkdir(exist_ok=True)
    browser.write_text('fixture browser spec')
    Path(sys.argv[sys.argv.index('--output-last-message')+1]).write_text('fixture summary')
    print(json.dumps({'type':'thread.started','thread_id':'01a21732-ecb1-78a1-a622-3e32dc0a6299'}))
    print(json.dumps({'type':'turn.completed'}))
if name=='npm' and sys.argv[1:]==['run','test:run'] and (state/'fail-test').exists():
    (state/'fail-test').unlink()
    sys.exit(1)
if name=='npx' and '--grep' in sys.argv and (state/'fail-public-noticeboard').exists():
    sys.exit(1)
'''
        for name in ['codex', 'npm', 'npx', 'docker']:
            path = self.bin / name
            path.write_text(standin)
            path.chmod(0o755)
        self.env = dict(os.environ, PATH=str(self.bin) + ':' + os.environ['PATH'], DAILY_TOOL_STATE_DIR=str(self.state), DAILY_TOOL_CODEX_BIN=str(self.bin / 'codex'), DAILY_TOOL_RUN_ID='continuous-000002', DAILY_TOOL_TARGET='2', DAILY_TOOL_LOOP_RETRY_SECONDS='1', FIXTURE_LOG=str(self.root / 'calls.log'), FIXTURE_STATE=str(self.state))

    def git(self, *args):
        return subprocess.check_output(['git', '-C', str(self.project), *args], stderr=subprocess.DEVNULL, text=True).strip()

    def page(self, name, root):
        page = root / 'src/app/[locale]/tools' / name / 'page.tsx'
        page.parent.mkdir(parents=True)
        page.write_text('fixture')

    def worker(self):
        return subprocess.run(['bash', str(self.project / 'script/daily-tool.sh')], env=self.env, capture_output=True, text=True, timeout=25)

    def calls(self):
        return (self.root / 'calls.log').read_text().splitlines()

    def test_failed_tests_do_not_publish_and_retry_same_tool(self):
        (self.state / 'fail-test').touch()
        base = self.git('rev-parse', 'HEAD')
        first = self.worker()
        self.assertNotEqual(first.returncode, 0, first.stdout)
        self.assertEqual(self.git('rev-parse', 'origin/main'), base)
        self.assertFalse(any(call.startswith('deploy:') for call in self.calls()))
        second = self.worker()
        self.assertEqual(second.returncode, 0, second.stdout + second.stderr)
        self.assertEqual(runner.tool_count(self.project), 2)
        self.assertTrue((self.state / 'continuous-000002.done').exists())
        self.assertEqual(sum(call.startswith('codex:') for call in self.calls()), 2)
        self.assertTrue(any('exec resume' in call for call in self.calls()))

    def test_pushed_commit_and_failed_deployment_resume_without_generation(self):
        (self.state / 'fail-deploy').touch()
        first = self.worker()
        self.assertNotEqual(first.returncode, 0, first.stdout)
        self.assertEqual(runner.tool_count(self.project), 2)
        self.assertFalse((self.state / 'continuous-000002.done').exists())
        # Also simulate a crash after push but before the local fast-forward.
        base = (self.state / 'continuous-000002.base').read_text().strip()
        self.git('update-ref', 'refs/heads/main', base)
        self.git('restore', '--source=HEAD', '--staged', '--worktree', '.')
        second = self.worker()
        self.assertEqual(second.returncode, 0, second.stdout + second.stderr)
        self.assertEqual(runner.tool_count(self.project), 2)
        self.assertEqual(sum(call.startswith('codex:') for call in self.calls()), 1)
        self.assertEqual(sum(call.startswith('deploy:') for call in self.calls()), 2)

    def test_noticeboard_checks_run_before_and_after_deploy(self):
        (self.state / 'fail-public-noticeboard').touch()
        result = self.worker()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        preflight, public = [i for i, call in enumerate(self.calls()) if 'e2e/new-arrivals.spec.ts' in call]
        deploy = self.calls().index('deploy:continuous-000002')
        self.assertLess(preflight, deploy)
        self.assertLess(deploy, public)
        self.assertIn('公网小猫告示牌核对失败', result.stdout + result.stderr)
        self.assertTrue((self.state / 'continuous-000002.done').exists())

    def test_controller_serial_order_target_and_cleanup(self):
        self.env['DAILY_TOOL_TARGET'] = '3'
        (self.state / 'fail-deploy').touch()
        result = subprocess.run(['python3', str(self.project / 'script/continuous-tools.py')], env=self.env, capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(runner.tool_count(self.project), 3)
        progress = json.loads((self.state / 'continuous.json').read_text())
        self.assertEqual(progress['status'], 'complete')
        self.assertIsNone(progress['active'])
        self.assertEqual(list((self.state / 'worktrees').iterdir()), [])
        calls = self.calls()
        models = [i for i, call in enumerate(calls) if call.startswith('codex:')]
        deploys = [i for i, call in enumerate(calls) if call.startswith('deploy:')]
        self.assertEqual(len(models), 2)
        self.assertEqual(len(deploys), 3)
        self.assertLess(deploys[1], models[1])

    def test_pending_final_deployment_is_finished_even_when_count_reaches_target(self):
        (self.state / 'fail-deploy').touch()
        self.assertNotEqual(self.worker().returncode, 0)
        runner.save(self.state / 'continuous.json', {'active': 'continuous-000002', 'sequence': 2})
        result = subprocess.run(['python3', str(self.project / 'script/continuous-tools.py')], env=self.env, capture_output=True, text=True, timeout=25)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(sum(call.startswith('codex:') for call in self.calls()), 1)
        self.assertTrue((self.state / 'continuous-000002.done').exists())

    def test_daily_quota_survives_restart_and_failed_deploy(self):
        self.env['DAILY_TOOL_TARGET'] = '100'
        (self.state / 'fail-deploy').touch()
        command = ['python3', str(self.project / 'script/continuous-tools.py'), '--daily-limit', '3']
        first = subprocess.run(command, env=self.env, capture_output=True, text=True, timeout=45)
        self.assertEqual(first.returncode, 0, first.stdout + first.stderr)
        self.assertEqual(runner.tool_count(self.project), 4)
        self.assertEqual(len(list(self.state.glob('*.done'))), 3)
        self.assertEqual(sum(call.startswith('deploy:') for call in self.calls()), 4)
        releases = json.loads((self.project / 'src/lib/tool-releases.json').read_text())
        self.assertEqual(len(releases), 3)
        calls = self.calls()
        second = subprocess.run(command, env=self.env, capture_output=True, text=True, timeout=10)
        self.assertEqual(second.returncode, 0, second.stdout + second.stderr)
        self.assertEqual(self.calls(), calls)
        self.assertEqual(json.loads((self.state / 'continuous.json').read_text())['status'], 'daily_complete')

    def test_daily_quota_uses_beijing_calendar_day(self):
        from datetime import datetime
        from unittest.mock import patch
        from zoneinfo import ZoneInfo
        marker = self.state / 'previous.done'
        marker.touch()
        tz = ZoneInfo('Asia/Shanghai')
        boundary = datetime(2026, 11, 30, 0, 0, tzinfo=tz).timestamp()
        with patch.object(runner, 'datetime') as clock:
            clock.now.return_value = datetime(2026, 11, 30, 9, 0, tzinfo=tz)
            clock.fromtimestamp.side_effect = datetime.fromtimestamp
            os.utime(marker, (boundary - 1, boundary - 1))
            self.assertEqual(runner.completed_today(self.state, tz), 0)
            os.utime(marker, (boundary, boundary))
            self.assertEqual(runner.completed_today(self.state, tz), 1)


if __name__ == '__main__':
    unittest.main()
