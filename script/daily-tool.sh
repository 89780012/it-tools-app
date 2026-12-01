#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
export GIT_TERMINAL_PROMPT=0
export GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh -o BatchMode=yes}"

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
STATE_DIR="${DAILY_TOOL_STATE_DIR:-/var/lib/it-tools-daily}"
RUN_TIMEZONE="${DAILY_TOOL_TIMEZONE:-Asia/Shanghai}"
MODE="${DAILY_TOOL_MODE:-deploy}"
CODEX_BIN="${DAILY_TOOL_CODEX_BIN:-/root/.local/bin/codex}"
RUN_SLOT="${DAILY_TOOL_RUN_ID:-$(TZ="$RUN_TIMEZONE" date +%F-%H)}"
[[ "$RUN_SLOT" =~ ^[a-zA-Z0-9][a-zA-Z0-9-]*$ ]] || { printf '非法任务编号。\n' >&2; exit 1; }
BRANCH="hourly/tool-$RUN_SLOT"
if [[ "$RUN_SLOT" == continuous-* ]]; then BRANCH="continuous/tool-$RUN_SLOT"; fi

fail() { printf '%s\n' "$*" >&2; exit 1; }
case "$MODE" in branch|deploy) ;; *) fail 'DAILY_TOOL_MODE 必须为 branch 或 deploy。' ;; esac
case "${1:-run}" in run|--check|--check-api) ;; *) fail '用法：bash script/daily-tool.sh [run|--check|--check-api]' ;; esac

for program in git npm docker python3 flock timeout; do
  command -v "$program" >/dev/null || fail "缺少命令：$program"
done
[[ -x "$CODEX_BIN" ]] || fail "Codex 不可执行：$CODEX_BIN"
if [[ "${1:-run}" == --check || "${1:-run}" == --check-api ]]; then
  printf '项目：%s\n模式：%s\n日期时区：%s\n日志目录：%s\n' "$PROJECT_DIR" "$MODE" "$RUN_TIMEZONE" "$STATE_DIR"
  "$CODEX_BIN" --version
  docker info >/dev/null
  docker compose version
  printf '沿用 Codex 当前模型和 API 配置，不要求 codex login。\n'
  if [[ "${1:-run}" == --check-api ]]; then
    CHECK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/it-tools-codex-check.XXXXXX")"
    CHECK_ARGS=(exec --ephemeral --sandbox read-only -c 'approval_policy="never"' --cd "$PROJECT_DIR" --json --output-last-message "$CHECK_DIR/reply.txt")
    if [[ -n "${DAILY_TOOL_MODEL:-}" ]]; then CHECK_ARGS+=(--model "$DAILY_TOOL_MODEL"); fi
    if ! timeout --signal=TERM --kill-after=10s 90s "$CODEX_BIN" "${CHECK_ARGS[@]}" 'Do not use tools, read files, or modify anything. Reply with exactly CODEX_API_OK.' < /dev/null > "$CHECK_DIR/events.jsonl" 2> "$CHECK_DIR/stderr.log"; then
      fail "Codex API 调用失败，请检查现有 API 配置、网络或额度。日志：$CHECK_DIR"
    fi
    [[ -f "$CHECK_DIR/reply.txt" && "$(cat "$CHECK_DIR/reply.txt")" == CODEX_API_OK ]] || fail "Codex 未返回预期响应。日志：$CHECK_DIR"
    printf 'Codex 非交互 API 调用成功。检查日志：%s\n' "$CHECK_DIR"
  fi
  exit 0
fi

mkdir -p "$STATE_DIR/runs" "$STATE_DIR/worktrees"
exec 9>"$STATE_DIR/run.lock"
flock -n 9 || fail '已有工具生成任务运行中，跳过此次执行。'
[[ ! -f "$STATE_DIR/$RUN_SLOT.done" ]] || { printf '本工具任务已完成。\n'; exit 0; }
RUN_DIR="$(mktemp -d "$STATE_DIR/runs/$RUN_SLOT.XXXXXX")"
exec > >(tee -a "$RUN_DIR/run.log") 2>&1
trap 'status=$?; if ((status != 0)); then printf "任务失败，退出码 %s。检查日志：%s\n" "$status" "$RUN_DIR"; fi' EXIT

docker info >/dev/null
[[ -z "$(git -C "$PROJECT_DIR" status --porcelain)" ]] || fail '项目存在未提交修改，停止以避免干扰人工工作。'
git -C "$PROJECT_DIR" fetch origin
BASE="$(git -C "$PROJECT_DIR" rev-parse origin/main)"
[[ "$(git -C "$PROJECT_DIR" branch --show-current)" == main ]] || fail '项目主工作目录必须位于 main。'
# A pending publish may have pushed before the local fast-forward; recover it below.

WORK_DIR="$STATE_DIR/worktrees/$RUN_SLOT"
BASE_FILE="$STATE_DIR/$RUN_SLOT.base"
SESSION_FILE="$STATE_DIR/$RUN_SLOT.session"
if git -C "$PROJECT_DIR" show-ref --verify --quiet "refs/heads/$BRANCH"; then
  [[ -f "$BASE_FILE" && -d "$WORK_DIR" ]] || fail "已有分支缺少恢复记录：$BRANCH。请检查原运行后登记基线，勿删除工作目录。"
  [[ "$(git -C "$WORK_DIR" branch --show-current)" == "$BRANCH" ]] || fail '恢复目录与本工具分支不匹配。'
  SAVED_BASE="$(cat "$BASE_FILE")"
  WORK_HEAD="$(git -C "$WORK_DIR" rev-parse HEAD)"
  if [[ "$WORK_HEAD" == "$SAVED_BASE" && "$SAVED_BASE" != "$BASE" ]]; then
    [[ -z "$(git -C "$WORK_DIR" status --porcelain)" ]] || fail '主分支已更新且生成目录有修改，请先合并后再恢复。'
    git -C "$WORK_DIR" merge --ff-only "$BASE"
    printf '%s\n' "$BASE" > "$BASE_FILE"
  fi
  BASE="$(cat "$BASE_FILE")"
  git -C "$WORK_DIR" merge-base --is-ancestor "$BASE" HEAD || fail '恢复分支与原基线无关。'
  [[ "$(git -C "$WORK_DIR" rev-list --count "$BASE..HEAD")" -le 1 ]] || fail '恢复分支存在多个提交，请检查。'
  printf '继续已有工具工作目录：%s\n' "$WORK_DIR"
elif git -C "$PROJECT_DIR" show-ref --verify --quiet "refs/remotes/origin/$BRANCH"; then
  fail "远端本工具分支已存在：$BRANCH，请先检查已发布结果。"
else
  [[ "$(git -C "$PROJECT_DIR" rev-parse HEAD)" == "$BASE" ]] || fail '本地 main 与远端不同，请先同步。'
  git -C "$PROJECT_DIR" worktree add -b "$BRANCH" "$WORK_DIR" "$BASE"
  printf '%s\n' "$BASE" > "$BASE_FILE"
fi
cd "$WORK_DIR"
if [[ "$(git rev-parse HEAD)" == "$BASE" ]]; then
  npm ci --no-audit --no-fund
  printf '任务编号：%s\n目标：站点共 %s 个工具\n工作目录：%s\n\n' "$RUN_SLOT" "${DAILY_TOOL_TARGET:-10000}" "$WORK_DIR" > "$RUN_DIR/prompt.md"
  cat "$PROJECT_DIR/script/daily-tool-prompt.md" >> "$RUN_DIR/prompt.md"
  if [[ -f "$STATE_DIR/$RUN_SLOT.last-run" ]]; then
    PREVIOUS_RUN="$(cat "$STATE_DIR/$RUN_SLOT.last-run")"
    printf '\n上轮日志（先检查失败原因并修复同一工具）：%s/run.log\n' "$PREVIOUS_RUN" >> "$RUN_DIR/prompt.md"
  fi
  printf '%s\n' "$RUN_DIR" > "$STATE_DIR/$RUN_SLOT.last-run"
  python3 "$PROJECT_DIR/script/daily-tool-codex.py" --codex "$CODEX_BIN" --work-dir "$WORK_DIR" --run-dir "$RUN_DIR" --session-file "$SESSION_FILE"
  [[ "$(git rev-parse HEAD)" == "$BASE" ]] || fail '代理意外创建了提交，停止自动发布并保留现场。'
  [[ -n "$(git status --porcelain)" ]] || fail '代理没有产生修改。'
else
  [[ -z "$(git status --porcelain)" ]] || fail '已提交的恢复目录存在额外修改，停止发布。'
  printf '恢复已提交工具，只继续验证和发布，不生成第二个工具。\n'
fi
git diff --check
# Check the actual new page, not the agent's completion claim.
TOOL_ID="$(python3 - "$BASE" <<'PY'
from pathlib import Path
import subprocess,sys
prefix='src/app/[locale]/tools/'
before=set(subprocess.check_output(['git','ls-tree','-r','--name-only',sys.argv[1]],text=True).splitlines())
before={p[len(prefix):].split('/')[0] for p in before if p.startswith(prefix) and p.endswith('/page.tsx')}
after={p.parent.name for p in Path(prefix).glob('*/page.tsx')}
added=after-before
if len(added)!=1 or before-after:
    raise SystemExit('必须恰好新增一个工具页面，且不能移除现有工具。')
print(added.pop())
PY
)"
# Every tool must include a concrete layout assessment and executable browser coverage.
python3 - "$RUN_SLOT" <<'PYREVIEW'
import json, sys
from pathlib import Path
review=json.loads(Path(f'docs/tool-reviews/{sys.argv[1]}.json').read_text())
for key in ('navigation', 'search', 'mobile', 'performance', 'accessibility', 'conclusion'):
    if not isinstance(review.get(key),str) or not review[key].strip():
        raise SystemExit(f'布局评估缺少有效字段：{key}')
if type(review.get('layout_changed')) is not bool or not isinstance(review.get('changes'),list) or not all(isinstance(v,str) and v.strip() for v in review['changes']):
    raise SystemExit('布局评估必须记录 layout_changed 和有效的 changes 字符串数组。')
if review['layout_changed'] and not review['changes']:
    raise SystemExit('修改布局后必须记录具体改动。')
PYREVIEW
[[ -f "e2e/$TOOL_ID.spec.ts" ]] || fail "缺少新工具浏览器测试：e2e/$TOOL_ID.spec.ts"
VALIDATED_FILE="$STATE_DIR/$RUN_SLOT.validated"
if [[ "$(git rev-parse HEAD)" == "$BASE" ]]; then
  python3 "$PROJECT_DIR/script/update-tool-releases.py" "$TOOL_ID"
fi
if [[ "$(git rev-parse HEAD)" == "$BASE" || ! -f "$VALIDATED_FILE" || "$(cat "$VALIDATED_FILE")" != "$(git rev-parse HEAD)" ]]; then
  [[ -d node_modules ]] || npm ci --no-audit --no-fund
  npm run build
  python3 "$PROJECT_DIR/script/check-tool-seo.py" "$TOOL_ID"
  npm run test:run
  BROWSER_BASE_URL= DAILY_TOOL_RELEASE_ID="$TOOL_ID" npx playwright test --config playwright.automation.config.ts \
    "e2e/$TOOL_ID.spec.ts" e2e/catalog-navigation.spec.ts e2e/new-arrivals.spec.ts
  docker run --rm -e GOPROXY="${DAILY_TOOL_GOPROXY:-https://goproxy.cn}" \
    -v "$WORK_DIR/backend:/src" -v it-tools-go-test-cache:/root/.cache/go-build \
    -v it-tools-go-test-modules:/go/pkg/mod -w /src golang:1.25-alpine \
    sh -c 'go test ./... && go vet ./...'
  if [[ "$(git rev-parse HEAD)" == "$BASE" ]]; then
    git add --all
    git commit -m "新增工具：$TOOL_ID（$RUN_SLOT）"
  fi
  git rev-parse HEAD > "$VALIDATED_FILE"
fi

if [[ "$MODE" == branch ]]; then
  git push origin "HEAD:refs/heads/$BRANCH"
else
  # Recheck after generation so concurrent work is never overwritten.
  git -C "$PROJECT_DIR" fetch origin
  PUBLISH_HEAD="$(git rev-parse HEAD)"
  REMOTE_HEAD="$(git -C "$PROJECT_DIR" rev-parse origin/main)"
  LOCAL_HEAD="$(git -C "$PROJECT_DIR" rev-parse HEAD)"
  [[ "$REMOTE_HEAD" == "$BASE" || "$REMOTE_HEAD" == "$PUBLISH_HEAD" ]] || fail '生成期间远端 main 已更新，保留分支等待处理。'
  [[ ( "$LOCAL_HEAD" == "$BASE" || "$LOCAL_HEAD" == "$PUBLISH_HEAD" ) && -z "$(git -C "$PROJECT_DIR" status --porcelain)" ]] || fail '主工作目录已变更，停止发布。'
  if [[ "$REMOTE_HEAD" != "$PUBLISH_HEAD" ]]; then git push origin HEAD:main; fi
  git -C "$PROJECT_DIR" merge --ff-only "$BRANCH"
  PREVIOUS_IMAGE="$(docker image inspect it-tools-app:local --format '{{.Id}}' 2>/dev/null || true)"
  (cd "$PROJECT_DIR" && bash deploy.sh)
  if ! BROWSER_BASE_URL="${DAILY_TOOL_PUBLIC_URL:-https://www.toolkitpub.com}" DAILY_TOOL_RELEASE_ID="$TOOL_ID" \
    npx playwright test --config playwright.automation.config.ts e2e/new-arrivals.spec.ts \
    --grep 'homepage noticeboard lists the latest tools' --reporter=line --output "$RUN_DIR/public-browser"; then
    printf '公网小猫告示牌核对失败：%s。请检查浏览器测试日志及 Cloudflare 的 HTML 缓存。\n' "$TOOL_ID" >&2
  fi
  CURRENT_IMAGE="$(docker image inspect it-tools-app:local --format '{{.Id}}' 2>/dev/null || true)"
  # Limit accumulation to this app's previous untagged image; never prune shared Docker resources.
  if [[ "$PREVIOUS_IMAGE" == sha256:* && "$PREVIOUS_IMAGE" != "$CURRENT_IMAGE" && "$(docker image inspect "$PREVIOUS_IMAGE" --format '{{len .RepoTags}}' 2>/dev/null || true)" == 0 ]]; then
    docker image rm "$PREVIOUS_IMAGE" || true
  fi
fi
git rev-parse HEAD > "$STATE_DIR/$RUN_SLOT.done"
printf '完成：%s，模式：%s，报告：%s/summary.md\n' "$TOOL_ID" "$MODE" "$RUN_DIR"
