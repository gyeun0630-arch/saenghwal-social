# Saturday 09:00 KST (Windows Task Scheduler "생활건강 주간 카드 예약"): prepare the next 8 days of posts for 생활건강, 생활청약 and 생활지원,
# refresh the OneDrive preview folder, and push content/ so the scheduled uploads use it.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location $PSScriptRoot\..
$log = Join-Path $PSScriptRoot '..\..\생활건강_업로드예약\주간생성_기록.txt'
"$(Get-Date -Format 'yyyy-MM-dd HH:mm') 시작" | Out-File $log -Append -Encoding utf8
git pull -q --rebase
foreach ($account in 'health','cheongyak','jiwon') { npm.cmd run plan -- --account=$account --days=8 2>&1 | Out-File $log -Append -Encoding utf8 }
git add content
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
  git -c user.email=344261786+gyeun0630-arch@users.noreply.github.com -c user.name=gyeun0630-arch commit -qm "Weekly prepared posts"
  git push -q origin main
}
"$(Get-Date -Format 'yyyy-MM-dd HH:mm') 완료" | Out-File $log -Append -Encoding utf8
