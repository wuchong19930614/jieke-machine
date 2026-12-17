# Run explicitly after the first verified manual report. Uses the current user's environment.
[CmdletBinding(SupportsShouldProcess)]
param()
$ErrorActionPreference = 'Stop'
if (!$env:GOOGLE_APPLICATION_CREDENTIALS -or !($env:GSC_SITE_URL -or $env:GA4_PROPERTY_ID)) {
  throw 'Configure Google read-only access first'
}
$scriptPath = Join-Path $PSScriptRoot 'collect.mjs'
$node = (Get-Command node.exe).Source
$action = New-ScheduledTaskAction -Execute $node -Argument ('"' + $scriptPath + '"')
$trigger = New-ScheduledTaskTrigger -Daily -At '18:00'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew
$name = 'Jieke-Search-Leads'
if ($PSCmdlet.ShouldProcess($name,'Register daily report for the signed-in user')) {
  Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings
}
