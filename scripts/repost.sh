#!/bin/bash
# Usage: bash scripts/repost.sh 2026-10-28:cheongyak-noon 2026-10-28:jiwon-evening   (date:kind, Threads only)
# Re-posts missed Threads posts one at a time and prints each result.
cd "$(dirname "$0")/.."
T=$(printf "protocol=https\nhost=github.com\n\n" | git credential fill 2>/dev/null | sed -n 's/^password=//p')
API=https://api.github.com/repos/gyeun0630-arch/saenghwal-social
j() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const x=JSON.parse(s);console.log($1)})"; }
for item in "$@"; do
  date=${item%%:*}; kind=${item#*:}
  before=$(curl -s -H "Authorization: Bearer $T" "$API/actions/workflows/post.yml/runs?per_page=1&event=workflow_dispatch" | j 'x.workflow_runs[0]?.id')
  curl -s -X POST -H "Authorization: Bearer $T" "$API/actions/workflows/post.yml/dispatches" -d "{\"ref\":\"main\",\"inputs\":{\"kind\":\"$kind\",\"date\":\"$date\",\"only\":\"threads\"}}" -o /dev/null
  for i in $(seq 1 40); do
    sleep 15
    r=$(curl -s -H "Authorization: Bearer $T" "$API/actions/workflows/post.yml/runs?per_page=1&event=workflow_dispatch" | j '[x.workflow_runs[0].id,x.workflow_runs[0].status].join(" ")')
    set -- $r; [ "$1" != "$before" ] && [ "$2" = completed ] && break
  done
  J=$(curl -s -H "Authorization: Bearer $T" "$API/actions/runs/$1/jobs" | j 'x.jobs[0].id')
  echo "== $date $kind"
  curl -sL -H "Authorization: Bearer $T" "$API/actions/jobs/$J/logs" | grep -E "계정:|발행 완료|실패|건너뜁" | sed -E 's/^[0-9TZ:.-]+ //'
done
