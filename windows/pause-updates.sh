#!/usr/bin/env bash
# Registers a scheduled task that pauses Windows Update for the next 3 hours.
# claude-keep-awake starts it every hour while Claude Code works, so updates
# can't restart Windows then, and they resume by themselves afterwards.
#
# Pausing writes to HKLM, which needs administrator rights. This script asks for
# them once (UAC); the registered task then runs without asking. What it runs is
# fixed here, so starting it can do nothing but pause updates.
#
#   ./pause-updates.sh           # register
#   ./pause-updates.sh remove    # unregister
set -euo pipefail

encode() {
  iconv -t UTF-16LE | base64 -w0
}

# The same values that the pause button in Windows Settings writes. A longer
# pause set there stays.
pause=$(
  encode <<'EOF'
$key = 'HKLM:\SOFTWARE\Microsoft\WindowsUpdate\UX\Settings'
$format = 'yyyy-MM-ddTHH:mm:ssZ'
$now = [DateTime]::UtcNow.ToString($format)
$until = [DateTime]::UtcNow.AddHours(3).ToString($format)
$current = (Get-ItemProperty $key).PauseUpdatesExpiryTime
if ($current -and [string]::CompareOrdinal($current, $until) -ge 0) { exit }
foreach ($name in 'PauseUpdatesStartTime', 'PauseFeatureUpdatesStartTime', 'PauseQualityUpdatesStartTime') {
  Set-ItemProperty $key $name $now
}
foreach ($name in 'PauseUpdatesExpiryTime', 'PauseFeatureUpdatesEndTime', 'PauseQualityUpdatesEndTime') {
  Set-ItemProperty $key $name $until
}
EOF
)

# conhost --headless keeps a console window from flashing up every hour
register=$(
  encode <<EOF
\$action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument '--headless powershell.exe -NoProfile -NonInteractive -EncodedCommand $pause'
\$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
\$principal = New-ScheduledTaskPrincipal -UserId \$user -LogonType Interactive -RunLevel Highest
\$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -Force -TaskPath '\\dotfiles\\' -TaskName 'PauseUpdates' -Action \$action -Principal \$principal -Settings \$settings
EOF
)
unregister=$(
  encode <<'EOF'
Unregister-ScheduledTask -TaskPath '\dotfiles\' -TaskName 'PauseUpdates' -Confirm:$false
EOF
)

case "${1:-}" in
"") command=$register ;;
remove) command=$unregister ;;
*)
  echo "Usage: $0 [remove]" >&2
  exit 1
  ;;
esac

# Windows programs can't start in a WSL directory without a warning
cd /mnt/c
powershell.exe -NoProfile -Command \
  "exit (Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList '-NoProfile','-EncodedCommand','$command').ExitCode"
echo "Done"
