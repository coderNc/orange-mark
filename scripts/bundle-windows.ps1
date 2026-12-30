# Run after build-local.ps1 and staging the portable release with its notices.
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $root
try{
  $version=(Get-Content src-tauri/tauri.conf.json -Raw -Encoding utf8|ConvertFrom-Json).version
  $dir="release/OrangeMark-$version-win-x64"
  $resources=@{}
  foreach($file in '使用说明.txt'){
    $resources[(Resolve-Path -LiteralPath "$dir/$file").Path]=$file
  }
  $config=@{bundle=@{resources=$resources;windows=@{nsis=@{
    languages=@('SimpChinese','English')
    installMode='currentUser'
    installerIcon='icons/icon.ico'
    installerHooks='open-with.nsh'
  }}}}
  $config|ConvertTo-Json -Depth 8|Set-Content src-tauri/target/bundle-windows.json -Encoding utf8
  & .\node_modules\.bin\tauri.cmd bundle --bundles nsis --ci --config src-tauri/target/bundle-windows.json
  if($LASTEXITCODE){throw 'NSIS bundle failed'}
  Copy-Item -LiteralPath "src-tauri/target/release/bundle/nsis/OrangeMark_$($version)_x64-setup.exe" -Destination "$dir-setup.exe"
  Get-FileHash -LiteralPath "$dir-setup.exe" -Algorithm SHA256
}finally{Pop-Location}
