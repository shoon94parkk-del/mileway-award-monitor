# Read only the already displayed official public monthly result in Chrome/Edge.
# Never click, navigate, start a browser, or read browser storage/network state.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
function Stop-Capture([string]$Code) { throw $Code }
try {
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  $desktop = [System.Windows.Automation.AutomationElement]::RootElement
  $condition = [System.Windows.Automation.Condition]::TrueCondition
  $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
  $candidates = @()
  foreach ($window in $desktop.FindAll([System.Windows.Automation.TreeScope]::Children, $condition)) {
    if ($window.Current.Name -notmatch '대한항공|Korean Air') { continue }
    $process = Get-Process -Id $window.Current.ProcessId -ErrorAction SilentlyContinue
    if ($process -and $process.ProcessName -in @('chrome','msedge') -and -not $window.Current.IsOffscreen) {
      $candidates += [pscustomobject]@{ Element=$window; Browser=$process.ProcessName }
    }
  }
  if ($candidates.Count -ne 1) { Stop-Capture 'AMBIGUOUS_OR_MISSING_BROWSER_WINDOW' }
  $window = $candidates[0].Element
  function Is-InDocument($Element) {
    $current = $walker.GetParent($Element)
    for ($depth=0; $current -and $depth -lt 40; $depth++) {
      if ($current.Current.ControlType -eq [System.Windows.Automation.ControlType]::Document) { return $true }
      if ($current.Current.ControlType -eq [System.Windows.Automation.ControlType]::Window) { return $false }
      $current = $walker.GetParent($current)
    }
    return $false
  }
  function Read-OfficialAddress {
    $addresses = @()
    foreach ($element in $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condition)) {
      if ($element.Current.ControlType -ne [System.Windows.Automation.ControlType]::Edit -or $element.Current.IsOffscreen) { continue }
      if ($element.Current.Name -notmatch '(?i)주소.*검색|검색.*주소|주소 표시줄|address.*search|search.*address|address bar') { continue }
      if (Is-InDocument $element) { continue }
      $pattern = $null
      if ($element.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$pattern)) {
        $addresses += [string]$pattern.Current.Value
      }
    }
    if ($addresses.Count -ne 1) { Stop-Capture 'ADDRESS_UNVERIFIED' }
    $uri = $null
    if (-not [Uri]::TryCreate($addresses[0], [UriKind]::Absolute, [ref]$uri)) { Stop-Capture 'ADDRESS_UNVERIFIED' }
    $allowed = 'https://www.koreanair.com/booking/book-and-manage/award-seat-availability'
    $canonical=$uri.GetLeftPart([UriPartial]::Path)
    if ($uri.UserInfo -or $uri.Fragment -or -not $uri.IsDefaultPort -or
        $uri.Query -notin @('','?hl=ko') -or
        ($canonical -ne $allowed -and $canonical -ne ($allowed+'/'))) { Stop-Capture 'WRONG_OFFICIAL_PAGE' }
    return $allowed
  }
  $url = Read-OfficialAddress
  $documents = @()
  foreach ($element in $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condition)) {
    if ($element.Current.ControlType -eq [System.Windows.Automation.ControlType]::Document -and
        -not $element.Current.IsOffscreen -and -not (Is-InDocument $element)) { $documents += $element }
  }
  if ($documents.Count -ne 1) { Stop-Capture 'DOCUMENT_UNVERIFIED' }
  $all = $documents[0].FindAll([System.Windows.Automation.TreeScope]::Descendants, $condition)
  if ($all.Count -gt 12000) { Stop-Capture 'UIA_DOCUMENT_TOO_LARGE' }
  $items = [System.Collections.Generic.List[object]]::new()
  for ($index=0; $index -lt $all.Count; $index++) {
    $element = $all.Item($index)
    if ($element.Current.IsOffscreen) { continue }
    $name = [string]$element.Current.Name
    if ($name.Length -gt 512) { continue }
    $name = ($name -replace '\s+',' ').Trim()
    if ($name -match '(?i)검색하신 여정은 조회가 불가|Access Denied|403 Forbidden|접근이 제한|로봇이 아닙니다|captcha') {
      Stop-Capture 'OFFICIAL_RESULT_UNAVAILABLE'
    }
    $type = $element.Current.ControlType.ProgrammaticName -replace '^ControlType\.',''
    if ($type -notin @('Text','Button','Group','Pane','Custom','Header')) { continue }
    $allowedName = $name -eq '보너스 좌석 상황' -or $name -eq '가는 여정' -or
      $name -match '^(출발지|도착지)(\s|$)' -or $name -match '^[A-Z]{3}$' -or
      $name -match '^20\d{2}년\s*\d{1,2}월(\s|$)' -or $name -match '^\d{1,2}일,' -or
      $name -match '(대한민국|한국)\s*시간' -or
      $name -match '^\(?\s*20\d{2}년\s*\d{1,2}월\s*\d{1,2}일\s*\d{1,2}:\d{2}\s*\)?$' -or
      $name -match '^(일반석 보너스|프레스티지석 보너스|프레스티지석 좌석승급|일등석 보너스(/좌석승급)?|일등석 좌석승급)$'
    if (-not $allowedName) { continue }
    $inTrip = $false
    $parent = $walker.GetParent($element)
    for ($depth=0; $parent -and $depth -lt 12; $depth++) {
      if ($parent.Current.Name -eq '가는 여정') { $inTrip=$true; break }
      if ($parent.Current.ControlType -eq [System.Windows.Automation.ControlType]::Document) { break }
      $parent = $walker.GetParent($parent)
    }
    $items.Add([ordered]@{ordinal=$index;control_type=$type;name=$name;
      enabled=[bool]$element.Current.IsEnabled;in_trip_navigation=$inTrip})
    if ($items.Count -gt 300) { Stop-Capture 'AMBIGUOUS_RESULT_ELEMENTS' }
  }
  if ((Read-OfficialAddress) -ne $url) { Stop-Capture 'PAGE_CHANGED' }
  [ordered]@{schema_version=1;capture_kind='KOREAN_AIR_PUBLIC_VISIBLE_UIA';
    captured_at=[DateTime]::UtcNow.ToString('o');browser=$candidates[0].Browser;
    matching_windows=1;document_count=1;window_id=[string]$window.Current.NativeWindowHandle;
    url=$url;elements=$items.ToArray()} | ConvertTo-Json -Depth 6 -Compress
} catch {
  $code=[string]$_.Exception.Message
  if ($code -notmatch '^[A-Z_]{1,60}$') { $code='UIA_STRUCTURE_UNSUPPORTED' }
  # A fixed diagnostic code only; never dump titles, unrelated controls or exceptions.
  [ordered]@{status='unverified';code=$code} | ConvertTo-Json -Compress
}
