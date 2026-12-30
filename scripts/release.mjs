import { readFileSync, existsSync, mkdirSync, readdirSync, statSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
const read = (path) => readFileSync(path, 'utf8')
const pkg = JSON.parse(read('package.json'))
const app = JSON.parse(read('src-tauri/tauri.conf.json'))
const cargo = read('src-tauri/Cargo.toml')
const version = pkg.version
const tag = 'v' + version
const [cmd, argument] = process.argv.slice(2)
function requireCheck(ok, message) {
  if (!ok) throw new Error(message)
}
function check() {
  requireCheck(/^\d+\.\d+\.\d+$/.test(version), 'Expected X.Y.Z')
  requireCheck(
    app.version === version &&
      cargo.match(/^version = "([^"]+)"/m)?.[1] === version &&
      read('src-tauri/Cargo.lock')
        .replaceAll('\r', '')
        .includes('name = "orange-mark"\nversion = "' + version + '"'),
    'Desktop and package versions differ',
  )
  requireCheck(
    read('CHANGELOG.md')
      .split(/\r?\n/)
      .some((l) => l === '## ' + version || l.startsWith('## ' + version + ' ')),
    'Missing changelog entry',
  )
  requireCheck(app.bundle.active, 'Bundling must be enabled')
  for (const file of [
    ...app.bundle.icon,
    ...Object.keys(app.bundle.resources),
    app.bundle.windows.nsis.installerHooks,
  ]) {
    requireCheck(existsSync(join('src-tauri', file)), 'Missing bundle file ' + file)
  }
  if (argument) requireCheck(argument === tag, 'Expected tag ' + tag)
  const files = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { encoding: 'utf8' },
  )
    .split('\0')
    .filter(Boolean)
  for (const file of files) {
    requireCheck(
      !/(^|\/)(node_modules|\.tools|\.pnpm-store|dist|target|release|artifacts|test-results|\.orangemark)(\/|$)|(^|\/)\.env(?!\.example$)|\.(pfx|p12|pem|key|exe|dll|sqlite3?|db|zip|dmg|deb|AppImage)$/i.test(
        file,
      ),
      'Remove private/generated file ' + file,
    )
    requireCheck(statSync(file).size < 50 * 1024 * 1024, 'Oversize file ' + file)
    if (/\.(png|jpg|gif|ico|icns|woff2?|webp)$/i.test(file)) continue
    const body = read(file)
    requireCheck(
      !/(?:gh[pousr]_[a-zA-Z0-9]{32,}|github_pat_[\w]{40,}|sk-[a-zA-Z0-9_-]{24,}|-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----)/.test(
        body,
      ),
      'Possible credential in ' + file,
    )
    if (file.endsWith('.md')) {
      for (const [, href] of body.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^(?:[a-z]+:|#)/i.test(href)) continue
        const path = decodeURIComponent(href.split('#')[0])
        requireCheck(existsSync(join(file, '..', path)), file + ' missing link ' + path)
      }
    }
  }
  console.log('Checked ' + files.length + ' files for ' + tag)
}
const bundles = {
  windows: ['x86_64-pc-windows-msvc', [['nsis', '-setup.exe', 'windows-x64-setup.exe']]],
  macos: ['universal-apple-darwin', [['dmg', '.dmg', 'macos-universal.dmg']]],
  linux: [
    'x86_64-unknown-linux-gnu',
    [
      ['deb', '.deb', 'linux-amd64.deb'],
      ['appimage', '.AppImage', 'linux-x86_64.AppImage'],
    ],
  ],
}
function collect(platform) {
  const [target, formats] = bundles[platform]
  const dir = join('src-tauri', 'target', target, 'release', 'bundle')
  mkdirSync('artifacts', { recursive: true })
  for (const [subdir, suffix, name] of formats) {
    const folder = join(dir, subdir)
    const matches = readdirSync(folder).filter((f) => f.endsWith(suffix))
    requireCheck(matches.length === 1, 'Expected exactly one ' + suffix + ' in ' + folder)
    const source = join(folder, matches[0])
    requireCheck(statSync(source).size > 0, 'Empty bundle ' + source)
    const output = join('artifacts', 'OrangeMark-' + version + '-' + name)
    copyFileSync(source, output)
    console.log(output)
  }
}
if (cmd === 'check') check()
else if (cmd === 'collect') collect(argument)
else throw Error('Use check [vX.Y.Z] or collect windows|macos|linux')
