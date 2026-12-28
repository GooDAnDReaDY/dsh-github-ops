/**
 * Host-side one-click updater for @goodandready/dsh-github-ops.
 * Conforms to the DSH authoring reference implementation.
 */

import { spawn } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validProfileName, resolveProfileDir, resolveDshHome } from './kit/dsh-home.js'

const UPDATE_HEADER = 'x-dsh-plugin-update'
const UPDATE_TIMEOUT_MS = 10 * 60_000
const VERSION_CACHE_MS = 5 * 60_000
let latestCache = undefined

function header(request, name) {
  const value = request?.headers?.[name]
  return Array.isArray(value) ? value[0] : value
}

function isLoopback(value) {
  const address = value?.toLowerCase().replace(/^\[|\]$/g, '')
  return address === 'localhost' || address === 'localhost.' || address === '::1'
    || address?.startsWith('127.') === true
    || address?.startsWith('::ffff:127.') === true
}

function ownerPeer(peer) {
  return Boolean(peer) && peer.principal?.kind === 'owner'
}

export function isTrustedUpdateRequest(request, peer = undefined) {
  if (header(request, UPDATE_HEADER) !== '1') return false
  if (!isLoopback(request?.socket?.remoteAddress)) return false
  if (peer !== undefined) return ownerPeer(peer)
  const site = header(request, 'sec-fetch-site')
  if (site !== undefined && site !== 'same-origin') return false
  const origin = header(request, 'origin')
  const host = header(request, 'host')
  if (origin === undefined || host === undefined) return false
  try {
    const url = new URL(origin)
    return (url.protocol === 'http:' || url.protocol === 'https:')
      && isLoopback(url.hostname) && url.host === host
  } catch {
    return false
  }
}

function explicitProfileArg(argv) {
  if (!Array.isArray(argv)) return { present: false, value: '' }
  for (let index = 2; index < argv.length; index += 1) {
    if (argv[index] === '--profile') {
      return { present: true, value: typeof argv[index + 1] === 'string' ? argv[index + 1] : '' }
    }
    if (typeof argv[index] === 'string' && argv[index].startsWith('--profile=')) {
      return { present: true, value: argv[index].slice('--profile='.length) }
    }
  }
  return { present: false, value: '' }
}

export function findDshCliEntry(argv = process.argv, cwd = process.cwd()) {
  const value = argv[1]
  if (value === undefined || value === '') return undefined
  const given = value.startsWith('file:') ? fileURLToPath(value) : resolve(cwd, value)
  if (!existsSync(given)) return undefined
  let entry = given
  try {
    entry = realpathSync(given)
  } catch (err) { void err; /* keep the original path */ }
  for (let directory = dirname(entry); ; directory = dirname(directory)) {
    const manifestPath = resolve(directory, 'package.json')
    if (existsSync(manifestPath)) {
      try {
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
        const bin = typeof manifest.bin === 'string'
          ? manifest.bin
          : typeof manifest.bin === 'object' && manifest.bin !== null
            ? manifest.bin.dsh
            : undefined
        if (manifest.name === '@deepseek-ai/dsh' && typeof bin === 'string'
          && !isAbsolute(bin) && resolve(directory, bin) === entry) return entry
      } catch (err) { void err;
        /* continue */
      }
    }
    const parent = dirname(directory)
    if (parent === directory) return undefined
  }
}

export function detectRuntime(options = {}) {
  const env = options.env || process.env
  const argv = options.argv || process.argv
  const explicit = explicitProfileArg(argv)
  const rawDir = env && typeof env.DSH_PROFILE_DIR === 'string' ? env.DSH_PROFILE_DIR.trim() : ''
  const explicitDir = rawDir ? resolve(rawDir) : ''
  const fromEnv = env && typeof env.DSH_PROFILE === 'string' ? env.DSH_PROFILE.trim() : ''
  const selected = explicit.present
    ? explicit.value
    : (fromEnv || (Array.isArray(argv) && argv[2] === 'web' ? 'web' : undefined))
  const dirName = explicitDir ? basename(explicitDir) : ''
  const profileName = validProfileName(selected)
    ? selected
    : (validProfileName(dirName) ? dirName : 'web')
  const profileDir = resolveProfileDir({ env, profile: profileName, argv })
  let conflict = ''
  if (explicit.present && !validProfileName(explicit.value)) {
    conflict = 'invalid profile name in --profile'
  } else if (fromEnv && !validProfileName(fromEnv)) {
    conflict = 'invalid profile name in DSH_PROFILE'
  } else if (fromEnv && explicit.present && fromEnv !== explicit.value) {
    conflict = 'DSH_PROFILE does not match --profile'
  } else if (explicitDir && (!validProfileName(dirName) || dirName !== profileName)) {
    conflict = 'profile name does not match DSH_PROFILE_DIR'
  }
  const target = conflict ? { profileName, profileDir, conflict } : { profileName, profileDir }
  if (conflict) return target
  const cliEntry = Object.prototype.hasOwnProperty.call(options, 'cliEntry') ? options.cliEntry : findDshCliEntry()
  return cliEntry === undefined ? target : { ...target, cliEntry }
}

function parseSemver(value) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(value || ''))
  if (match === null) return undefined
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4]?.split('.') ?? [],
  }
}

function comparePrerelease(candidateParts, currentParts) {
  // A normal version with no pre-release tag is newer than a pre-release version
  if (candidateParts.length === 0 && currentParts.length > 0) return 1
  if (candidateParts.length > 0 && currentParts.length === 0) return -1
  if (candidateParts.length === 0 && currentParts.length === 0) return 0

  const len = Math.max(candidateParts.length, currentParts.length)
  for (let i = 0; i < len; i += 1) {
    const a = candidateParts[i]
    const b = currentParts[i]
    if (a === undefined) return -1
    if (b === undefined) return 1
    if (a === b) continue

    const aNum = /^\d+$/.test(a) ? Number(a) : undefined
    const bNum = /^\d+$/.test(b) ? Number(b) : undefined

    if (aNum !== undefined && bNum !== undefined) {
      return aNum > bNum ? 1 : -1
    }
    if (aNum !== undefined && bNum === undefined) {
      return -1
    }
    if (aNum === undefined && bNum !== undefined) {
      return 1
    }
    return a.localeCompare(b) > 0 ? 1 : -1
  }
  return 0
}

export function isNewerVersion(currentValue, candidateValue) {
  const current = parseSemver(currentValue)
  const candidate = parseSemver(candidateValue)
  if (current === undefined || candidate === undefined) return false
  for (let index = 0; index < 3; index += 1) {
    if (candidate.core[index] !== current.core[index]) return candidate.core[index] > current.core[index]
  }
  return comparePrerelease(candidate.prerelease, current.prerelease) > 0
}

async function fetchLatestVersion(packageName, registry) {
  if (latestCache?.packageName === packageName && latestCache.registry === registry && Date.now() < latestCache.expiresAt) {
    return latestCache.version
  }
  try {
    const reg = registry.replace(/\/+$/, '')
    const response = await fetch(`${reg}/${encodeURIComponent(packageName)}/latest`, {
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) return undefined
    const value = await response.json()
    if (typeof value?.version !== 'string' || !value.version) return undefined
    latestCache = { packageName, registry, version: value.version, expiresAt: Date.now() + VERSION_CACHE_MS }
    return value.version
  } catch {
    return undefined
  }
}

async function readCurrentVersion(manifestUrl) {
  const value = JSON.parse(await readFile(manifestUrl, 'utf8'))
  if (typeof value?.version !== 'string' || !value.version) throw new Error('Cannot read current plugin version.')
  return value.version
}

export async function checkUpdateStatus(options, target = detectRuntime()) {
  const current = await readCurrentVersion(options.manifestUrl)
  const latest = await fetchLatestVersion(options.packageName, options.registry || 'https://registry.npmjs.org')
  return {
    packageName: options.packageName,
    currentVersion: current,
    ...(latest === undefined ? {} : { latestVersion: latest }),
    latestCheckFailed: latest === undefined,
    updateAvailable: latest !== undefined && isNewerVersion(current, latest),
    profileName: target.profileName,
    canAutoUpdate: target.cliEntry !== undefined && !target.conflict,
    ...(target.conflict ? { autoUpdateBlocked: target.conflict } : {}),
  }
}

async function installExact(target, packageSpec, options) {
  if (target.conflict) throw new Error(`Automatic update is unavailable: ${target.conflict}.`)
  if (target.cliEntry === undefined) throw new Error('Automatic update is unavailable in this runtime.')
  await new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [
      target.cliEntry, 'plugin', '--profile', target.profileName, 'add',
      packageSpec,
      `--registry=${options.registry || 'https://registry.npmjs.org/'}`,
    ], {
      cwd: target.profileDir,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        DSH_HOME: resolveDshHome(process.env),
        DSH_PROFILE_DIR: target.profileDir,
        DSH_PROFILE: target.profileName,
        NO_COLOR: '1',
      },
    })
    let detail = ''
    child.stdout?.on('data', (chunk) => { detail = (detail + String(chunk)).slice(-4000) })
    child.stderr?.on('data', (chunk) => { detail = (detail + String(chunk)).slice(-4000) })
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error('Update timed out.'))
    }, UPDATE_TIMEOUT_MS)
    child.once('error', (error) => { clearTimeout(timer); reject(error) })
    child.once('exit', (code) => {
      clearTimeout(timer)
      if (code === 0) resolvePromise()
      else reject(new Error(detail.trim() || `Update exited with code ${String(code)}.`))
    })
  })
}

function writeResponseJson(response, statusCode, value) {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  response.end(JSON.stringify(value))
}

export function registerPluginUpdater(ctx, options) {
  if (!ctx?.webServer?.register) return () => {}
  let installing = false
  return ctx.webServer.register({
    kind: 'exact',
    path: options.endpoint,
    handler: async (request, response, peer) => {
      try {
        const target = detectRuntime()
        if (request.method === 'GET' || request.method === 'HEAD') {
          const payload = await checkUpdateStatus(options, target)
          writeResponseJson(response, 200, payload)
          return
        }
        if (request.method !== 'POST') {
          response.writeHead(405, { allow: 'GET, HEAD, POST' })
          response.end()
          return
        }
        if (!isTrustedUpdateRequest(request, peer)) {
          writeResponseJson(response, 403, { ok: false, error: 'Rejected non-local or cross-origin update request.' })
          return
        }
        if (installing) {
          writeResponseJson(response, 409, { ok: false, error: 'This plugin is already updating.' })
          return
        }
        installing = true
        try {
          const before = await checkUpdateStatus(options, target)
          if (before.latestVersion === undefined) {
            writeResponseJson(response, 503, { ok: false, error: 'The latest version is temporarily unavailable.' })
            return
          }
          if (!before.updateAvailable) {
            writeResponseJson(response, 200, before)
            return
          }
          await installExact(target, `${options.packageName}@${before.latestVersion}`, options)
          writeResponseJson(response, 200, {
            ...before,
            updatedVersion: before.latestVersion,
            restartRequired: true,
          })
        } finally {
          installing = false
        }
      } catch (error) {
        writeResponseJson(response, 500, { ok: false, error: String(error?.message || error) })
      }
    },
  })
}
