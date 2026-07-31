/**
 * Replaces @cosmo/* symlinks in node_modules with real directory copies.
 *
 * npm's `file:` protocol creates symlinks, but Next.js Turbopack can't
 * follow symlinks that point outside the project root. This script copies
 * the built dist files directly into node_modules.
 *
 * Run automatically via `postinstall` in package.json.
 */
const { cpSync, rmSync, statSync, mkdirSync, lstatSync } = require('fs')
const { join } = require('path')

const packages = ['core-schema', 'validator', 'renderer-web', 'ai-adapter']
const nodeModules = join(__dirname, '..', 'node_modules', '@cosmo')
const cosmoUi = join(__dirname, '..', '..', 'cosmo-ui', 'packages')

for (const pkg of packages) {
  const target = join(nodeModules, pkg)
  const source = join(cosmoUi, pkg)

  try {
    // Check if it's a symlink
    const stat = lstatSync(target)
    if (!stat.isSymbolicLink()) {
      // Already a real directory, check if dist exists
      try {
        statSync(join(target, 'dist'))
        continue // Already good
      } catch {
        // No dist, needs fixing
      }
    }

    // Replace symlink with real copy
    rmSync(target, { recursive: true, force: true })
    mkdirSync(target, { recursive: true })
    cpSync(join(source, 'dist'), join(target, 'dist'), { recursive: true })
    cpSync(join(source, 'package.json'), join(target, 'package.json'))
    console.log(`[postinstall] Copied @cosmo/${pkg} dist to node_modules`)
  } catch (e) {
    // Source might not exist (cosmo-ui not cloned), skip gracefully
    console.warn(`[postinstall] Skip @cosmo/${pkg}: ${e.message}`)
  }
}
