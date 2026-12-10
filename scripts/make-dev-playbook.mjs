#!/usr/bin/env node

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const yaml = require('js-yaml')

function parseArgs (argv) {
  let inputPath = 'playbook.yml'
  let outputPath = path.join('build', '.antora-playbook.dev.yml')
  let projects = []
  let includeLlms = process.env.DEV_LLMS === 'true'
  let allBranches = process.env.DEV_ALL_BRANCHES === 'true'

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--in') {
      inputPath = argv[++i]
    } else if (arg === '--out') {
      outputPath = argv[++i]
    } else if (arg === '--projects') {
      const raw = argv[++i] || ''
      projects = raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    } else if (arg === '--include-llms') {
      includeLlms = true
    } else if (arg === '--all-branches') {
      allBranches = true
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return { inputPath, outputPath, projects, includeLlms, allBranches }
}

function normalizeProjectToken (value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^ol\./, '')
}

function main () {
  const args = parseArgs(process.argv.slice(2))
  const playbook = yaml.load(fs.readFileSync(args.inputPath, 'utf8'))

  if (!playbook || !playbook.content || !Array.isArray(playbook.content.sources)) {
    throw new Error(`Invalid playbook: ${args.inputPath}`)
  }

  playbook.content.worktrees = true

  const allSources = playbook.content.sources
  const wanted = new Set(args.projects.map(normalizeProjectToken))
  const matched = new Set()

  const filteredSources = allSources
    .filter((source, index) => {
      if (index === 0 || source.url === '.') return true
      if (wanted.size === 0) return true
      const base = normalizeProjectToken(path.basename(String(source.url || '')))
      if (wanted.has(base)) {
        matched.add(base)
        return true
      }
      return false
    })
    .map((source, index) => {
      if (index === 0 || source.url === '.') return source
      if (args.allBranches) return source
      return { ...source, branches: ['HEAD'] }
    })

  if (wanted.size > 0) {
    const missing = [...wanted].filter((name) => !matched.has(name))
    if (missing.length > 0) {
      const available = allSources
        .slice(1)
        .map((s) => path.basename(String(s.url || '')))
        .join(', ')
      throw new Error(
        `Unknown dev project(s): ${missing.join(', ')}. Available: ${available}`
      )
    }
  }

  playbook.content.sources = filteredSources

  if (!args.includeLlms && playbook.antora && Array.isArray(playbook.antora.extensions)) {
    playbook.antora.extensions = playbook.antora.extensions.filter((ext) => {
      const req = typeof ext === 'string' ? ext : ext?.require
      return !String(req || '').includes('antora-llm-generator')
    })
  }

  fs.mkdirSync(path.dirname(args.outputPath), { recursive: true })
  fs.writeFileSync(args.outputPath, yaml.dump(playbook, { lineWidth: 120 }), 'utf8')

  for (const source of filteredSources) {
    const url = String(source.url || '')
    if (!url.startsWith('/')) continue
    const watchDir = source.start_path ? path.join(url, source.start_path) : url
    if (fs.existsSync(watchDir)) {
      process.stdout.write(`${watchDir}\n`)
    }
  }
}

try {
  main()
} catch (err) {
  console.error(`[make-dev-playbook] ${err.message}`)
  process.exit(1)
}
