#!/usr/bin/env python3
"""Generate, verify and deploy one tool at a time until the catalog target is met."""
import argparse
from datetime import datetime
import fcntl
import json
import os
from pathlib import Path
import signal
import subprocess
import time
from zoneinfo import ZoneInfo


def save(path, value):
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
    temporary.replace(path)


def tool_count(project):
    files = subprocess.check_output(['git', '-C', str(project), 'ls-tree', '-r', '--name-only', 'HEAD', 'src/app/[locale]/tools/'], text=True)
    return sum(name.endswith('/page.tsx') for name in files.splitlines())


def execute(command, env, timeout):
    process = subprocess.Popen(command, env=env, start_new_session=True)
    try:
        return process.wait(timeout=timeout)
    except subprocess.TimeoutExpired:
        print('本工具执行超时，保留进度后重试同一工具。', flush=True)
        os.killpg(process.pid, signal.SIGTERM)
        try:
            process.wait(timeout=15)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
        return 124


def cleanup(project, state, slot):
    work = state / 'worktrees' / slot
    if work.exists():
        dirty = subprocess.check_output(['git', '-C', str(work), 'status', '--porcelain'], text=True)
        if dirty:
            print(f'保留存在修改的成功目录：{work}', flush=True)
            return
        # --force removes ignored build output and node_modules only after checking cleanliness.
        result = subprocess.run(['git', '-C', str(project), 'worktree', 'remove', '--force', str(work)])
        if result.returncode:
            return
    subprocess.run(['git', '-C', str(project), 'branch', '-d', f'continuous/tool-{slot}'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def completed_today(state, timezone):
    today = datetime.now(timezone).date()
    return sum(datetime.fromtimestamp(marker.stat().st_mtime, timezone).date() == today
               for marker in state.glob('*.done'))


def run(project, state, target, retry_delay, timeout, daily_limit=0):
    progress_file = state / 'continuous.json'
    progress = json.loads(progress_file.read_text()) if progress_file.exists() else {}
    timezone = ZoneInfo(os.environ.get('DAILY_TOOL_TIMEZONE', 'Asia/Shanghai'))
    while True:
        slot = progress.get('active')
        if slot and (state / f'{slot}.done').exists():
            progress['last_completed'] = slot
            cleanup(project, state, slot)
            progress['active'] = None
            save(progress_file, progress)
            slot = None
        count = tool_count(project)
        progress.update(target=target, total=count, updated_at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()))
        if daily_limit:
            completed = completed_today(state, timezone)
            progress.update(daily_limit=daily_limit, completed_today=completed,
                            day=datetime.now(timezone).date().isoformat())
            if completed >= daily_limit:
                progress['status'] = 'daily_complete'
                save(progress_file, progress)
                print(f'今日已成功上线 {completed} 个工具，每日额度 {daily_limit} 个；等待下次定时执行。', flush=True)
                return 0
        # Always finish a pending deployment, even if its commit already raises the count to target.
        if not slot and count >= target:
            progress.update(status='complete', active=None)
            save(progress_file, progress)
            print(f'目标已完成：{count}/{target} 个工具。', flush=True)
            return 0
        if not slot:
            sequence = max(int(progress.get('sequence', 0)) + 1, count + 1)
            slot = f'continuous-{sequence:06d}'
            progress.update(active=slot, sequence=sequence)
        progress['status'] = 'running'
        save(progress_file, progress)
        print(f'当前工具数 {count}/{target}；执行 {slot}，成功上线后检查每日额度。', flush=True)
        env = dict(os.environ, DAILY_TOOL_STATE_DIR=str(state), DAILY_TOOL_MODE='deploy', DAILY_TOOL_RUN_ID=slot, DAILY_TOOL_TARGET=str(target))
        status = execute(['bash', str(project / 'script/daily-tool.sh')], env, timeout)
        if status == 0 and (state / f'{slot}.done').exists():
            progress['last_completed'] = slot
            # Persist completion before cleanup; a restart can safely repeat cleanup.
            save(progress_file, progress)
            continue
        progress.update(status='retrying', last_exit_code=status)
        save(progress_file, progress)
        print(f'{slot} 尚未完成，{retry_delay} 秒后继续同一工具。', flush=True)
        time.sleep(retry_delay)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--project-dir', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--status', action='store_true')
    parser.add_argument('--daily-limit', type=int, default=0, help='Maximum successful releases per local calendar day; 0 is unlimited')
    args = parser.parse_args()
    target = int(os.environ.get('DAILY_TOOL_TARGET', '10000'))
    retry_delay = int(os.environ.get('DAILY_TOOL_LOOP_RETRY_SECONDS', '60'))
    timeout = int(os.environ.get('DAILY_TOOL_CYCLE_TIMEOUT_SECONDS', '10800'))
    if target < 1 or retry_delay < 1 or timeout < 1 or args.daily_limit < 0:
        parser.error('目标、重试间隔和单工具超时必须为正整数')
    state = Path(os.environ.get('DAILY_TOOL_STATE_DIR', '/var/lib/it-tools-daily'))
    if args.status:
        progress = state / 'continuous.json'
        print(progress.read_text() if progress.exists() else json.dumps({'target': target, 'total': tool_count(args.project_dir), 'status': 'not_started'}))
        return 0
    state.mkdir(parents=True, exist_ok=True)
    with (state / 'continuous.lock').open('w') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print('连续生成服务已经运行。', flush=True)
            return 1
        return run(args.project_dir, state, target, retry_delay, timeout, args.daily_limit)


if __name__ == '__main__':
    raise SystemExit(main())
