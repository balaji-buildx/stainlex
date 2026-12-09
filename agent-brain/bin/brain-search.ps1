# brain-search (PowerShell): zero-install fallback search over agent-brain/memories.
#   pwsh agent-brain/bin/brain-search.ps1 push policy
# Ranks memory files by how many query words they contain (title and tag hits count double).
param([Parameter(Mandatory = $true, ValueFromRemainingArguments = $true)][string[]]$Words)
$dir = Join-Path (Split-Path -Parent $PSScriptRoot) 'memories'
$limit = 8
if ($env:BRAIN_SEARCH_LIMIT) { $limit = [int]$env:BRAIN_SEARCH_LIMIT }
$scores = @{}
foreach ($file in Get-ChildItem -Path $dir -Recurse -Filter *.md) {
  $text = Get-Content -Raw -Path $file.FullName
  $head = ($text -split "`n" | Where-Object { $_ -match '^(title|tags):' }) -join "`n"
  $score = 0
  foreach ($w in $Words) {
    if ($text -match [regex]::Escape($w)) { $score += 1 }
    if ($head -match [regex]::Escape($w)) { $score += 1 }
  }
  if ($score -gt 0) { $scores[$file.FullName] = $score }
}
$scores.GetEnumerator() | Sort-Object -Property Value -Descending | Select-Object -First $limit | ForEach-Object {
  $title = (Select-String -Path $_.Key -Pattern '^title: (.*)$' | Select-Object -First 1).Matches.Groups[1].Value
  $rel = $_.Key.Substring($dir.Length + 1)
  Write-Output ("[{0}] {1}  -  {2}" -f $_.Value, $rel, $title)
}
