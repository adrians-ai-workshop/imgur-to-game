# register-tbr.ps1 - one-time registry splice for Tampa Bay Rally // Turbo.
$ErrorActionPreference = "Stop"
$promptPath = "C:\vsc\tampa-rally\Qwen4-Turbo-ThreeJS-prompt.txt"
$gamesPath = "C:\vsc\test-area\imgur-to-game\games.js"

$text = [System.IO.File]::ReadAllText($gamesPath)
if ($text.Contains("tampa-rally-turbo")) { Write-Host "already registered"; exit 0 }

$prompt = [System.IO.File]::ReadAllText($promptPath)
$bt = [string][char]0x60
$dq = [string][char]0x22
$dollarBrace = [string][char]0x24 + [string][char]0x7B
if ($prompt.Contains($bt)) { throw "prompt contains a backtick" }
if ($prompt.Contains($dollarBrace)) { throw "prompt contains a template interpolation" }

$note = "`r`n`r`n[no attached image; the prompt was supplied as the text file C:/vsc/tampa-rally/Qwen4-Turbo-ThreeJS-prompt.txt]"
$full = $prompt.TrimEnd() + $note

$nl = "`r`n"
$titleLine = "    title: " + $dq + "Tampa Bay Rally // Turbo" + $dq + ","
$genreLine = "    genre: " + $dq + "3D ARCADE RACING" + $dq + ","
$entryLine = "    entry: " + $dq + "games/tampa-rally-turbo/index.html" + $dq + ","
$modelLine = "    model: " + $dq + "Claude (via Cline, VS Code)" + $dq + ","
$promptLine = "    prompt: " + $bt + $full + $bt

$entry = "  {" + $nl + $titleLine + $nl + $genreLine + $nl + $entryLine + $nl + $modelLine + $nl + $promptLine + $nl + "  }"

$idx = $text.LastIndexOf("];")
if ($idx -lt 0) { throw "registry end marker not found" }
$head = $text.Substring(0, $idx).TrimEnd()
$tail = $text.Substring($idx)
if (-not $head.EndsWith(",")) { $head += "," }
$new = $head + $nl + $entry + $nl + $tail
[System.IO.File]::WriteAllText($gamesPath, $new)
Write-Host "registered Tampa Bay Rally // Turbo"