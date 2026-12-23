// Shows a Windows notification that opens detector.html when clicked. Returns true if Windows accepted it.
// Try it: node notify.mjs
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const SCRIPT = `
$ErrorActionPreference = 'Stop'
[void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
[void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
$e = { param($t) [Security.SecurityElement]::Escape($t) }
$x = New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml("<toast activationType='protocol' launch='$(& $e $env:TOAST_URL)'><visual><binding template='ToastGeneric'><text>$(& $e $env:TOAST_TITLE)</text><text>$(& $e $env:TOAST_TEXT)</text></binding></visual></toast>")
$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show((New-Object Windows.UI.Notifications.ToastNotification $x))`;

export function notify(title, text) {
  if (process.platform !== 'win32') return false;
  const env = { ...process.env, TOAST_TITLE: title, TOAST_TEXT: text, TOAST_URL: pathToFileURL('detector.html').href };
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { env, timeout: 20000, windowsHide: true, encoding: 'utf8' });
  if (r.status !== 0) console.error(`Notification failed: ${(r.stderr || r.error?.message || 'timed out').trim().slice(0, 200)}`);
  return r.status === 0;
}

if (import.meta.filename === process.argv[1]) console.log(notify('Steel mill detector: test', 'Notifications work. No mill has gone dark.') ? 'Sent' : 'Not sent');
