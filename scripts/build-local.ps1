# Rebuild the Windows GNU preview with this workspace's isolated tools.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$prior = @{}
foreach ($key in 'Path','CARGO_HOME','CARGO_NET_OFFLINE','CARGO_PROFILE_RELEASE_LTO','CARGO_PROFILE_RELEASE_OPT_LEVEL','CARGO_BUILD_JOBS') {
  $prior[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
}
Push-Location -LiteralPath $root
try {
  foreach ($file in '.tools/local/bin/cargo.exe','.tools/mingw64/bin/gcc.exe','node_modules/.bin/vite.cmd') {
    if (!(Test-Path -LiteralPath $file)) { throw "Missing $file. See docs/development/setup.md" }
  }
  $env:Path = "$root\.tools\mingw64\bin;$root\.tools\local\bin;$root\.tools\local\lib\rustlib\x86_64-pc-windows-gnu\bin;$env:Path"
  $env:CARGO_HOME = "$root\.tools\cargo"
  $env:CARGO_NET_OFFLINE = 'true'
  $env:CARGO_PROFILE_RELEASE_LTO = 'false'
  $env:CARGO_PROFILE_RELEASE_OPT_LEVEL = '1'
  $env:CARGO_BUILD_JOBS = '6'
  & .\node_modules\.bin\vue-tsc.cmd --noEmit
  if ($LASTEXITCODE) { throw 'Type check failed' }
  & .\node_modules\.bin\vite.cmd build
  if ($LASTEXITCODE) { throw 'Frontend build failed' }
  cargo build --manifest-path src-tauri/Cargo.toml --release --features tauri/custom-protocol --locked
  if ($LASTEXITCODE) { throw 'Desktop build failed' }
  Get-Item -LiteralPath 'src-tauri/target/release/orange-mark.exe','src-tauri/target/release/WebView2Loader.dll'
} finally {
  Pop-Location
  foreach ($key in $prior.Keys) { [Environment]::SetEnvironmentVariable($key, $prior[$key], 'Process') }
}
