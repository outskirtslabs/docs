'use strict'

function isHomeComponent(component) {
  if (!component) return true
  if (component.name === 'home') return true
  const versions = Array.isArray(component.versions) ? component.versions : []
  return versions.length === 1 && versions[0].displayVersion === 'default'
}

function isDevVersion(version) {
  if (!version) return false
  return String(version.displayVersion).toLowerCase() === 'next'
}

function resolveVersionUrl(version, versionToUrl) {
  if (versionToUrl[version.displayVersion]) return versionToUrl[version.displayVersion]
  if (version.version && versionToUrl[version.version]) return versionToUrl[version.version]
  return version.url
}

function partitionComponentVersions(component, currentVersionDisplay, versionToUrl) {
  const versions = Array.isArray(component.versions) ? component.versions : []
  const devSource = versions.find((v) => isDevVersion(v)) || null

  let latestStable = null
  if (component.latest && !isDevVersion(component.latest)) {
    latestStable = versions.find((v) => v.displayVersion === component.latest.displayVersion) || component.latest
  }
  if (!latestStable) {
    latestStable = versions.find((v) => !isDevVersion(v)) || null
  }

  const pinned = []
  const pinnedNames = new Set()

  if (latestStable) {
    pinnedNames.add(latestStable.displayVersion)
    pinned.push({
      displayVersion: latestStable.displayVersion,
      url: resolveVersionUrl(latestStable, versionToUrl),
      kind: 'latest',
      badge: 'latest',
      subtitle: 'Latest stable',
      isCurrent: currentVersionDisplay === latestStable.displayVersion,
    })
  }

  if (devSource && !pinnedNames.has(devSource.displayVersion)) {
    pinnedNames.add(devSource.displayVersion)
    pinned.push({
      displayVersion: devSource.displayVersion,
      url: resolveVersionUrl(devSource, versionToUrl),
      kind: 'dev',
      badge: 'dev',
      subtitle: 'Development',
      isCurrent: currentVersionDisplay === devSource.displayVersion,
    })
  }

  const older = versions
    .filter((v) => !pinnedNames.has(v.displayVersion))
    .map((v) => ({
      displayVersion: v.displayVersion,
      url: resolveVersionUrl(v, versionToUrl),
      isCurrent: currentVersionDisplay === v.displayVersion,
    }))

  const latestLabel = latestStable
    ? latestStable.displayVersion
    : devSource
      ? devSource.displayVersion
      : versions[0]
        ? versions[0].displayVersion
        : ''

  return {
    latestLabel,
    latestIsDev: !latestStable && Boolean(devSource),
    pinned,
    hasSinglePinned: pinned.length === 1,
    older,
    allVersionsText: versions.map((v) => v.displayVersion).join(' '),
  }
}

function buildVersionSwitcherData(components, page) {
  const versionToUrl = {}
  if (page && Array.isArray(page.versions)) {
    page.versions.forEach((v) => {
      if (v.displayVersion) versionToUrl[v.displayVersion] = v.url
      if (v.version) versionToUrl[v.version] = v.url
    })
  }

  const currentComponentName = page && page.component ? page.component.name : null
  const currentVersionDisplay =
    page && page.componentVersion ? page.componentVersion.displayVersion : null

  const items = Object.values(components || {})
    .filter((component) => !isHomeComponent(component))
    .map((component) => {
      const isCurrent = Boolean(currentComponentName && component.name === currentComponentName)
      const componentVersionToUrl = isCurrent ? versionToUrl : {}
      const partitioned = partitionComponentVersions(
        component,
        isCurrent ? currentVersionDisplay : null,
        componentVersionToUrl
      )
      return {
        name: component.name,
        title: component.title || component.name,
        url: component.url,
        isCurrent,
        ...partitioned,
      }
    })

  items.sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1
    return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
  })

  const hasCurrent = items.some((item) => item.isCurrent)
  items.forEach((item, index) => {
    item.isFocused = hasCurrent ? item.isCurrent : index === 0
  })

  return items
}

function versionTree(components, page) {
  return buildVersionSwitcherData(components, page)
}

versionTree.buildVersionSwitcherData = buildVersionSwitcherData
versionTree.partitionComponentVersions = partitionComponentVersions
versionTree.isHomeComponent = isHomeComponent

module.exports = versionTree
