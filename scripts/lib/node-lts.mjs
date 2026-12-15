const DAY = 24 * 60 * 60 * 1000
// pnpm's minimumReleaseAge and Dependabot's cooldown, in days.
export const COOLDOWN_DAYS = 3

const parts = (version) =>
  version.replace(/^v/, '').trim().split('.').map(Number)
const newer = (a, b) => {
  const [x, y] = [parts(a), parts(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]
  return false
}

/**
 * Checks the pinned Node against nodejs.org's release index
 * (https://nodejs.org/dist/index.json, newest first). The target is the newest
 * LTS release that has aged past the cooldown.
 */
export function checkNodeLts({ pinned, typesMajor, releases, now }) {
  const target = releases.find(
    ({ lts, date }) => lts && now - Date.parse(date) >= COOLDOWN_DAYS * DAY
  )
  if (!target) return { ok: false, message: 'No LTS release in the index.' }
  const latest = target.version.replace(/^v/, '')
  const current = pinned.replace(/^v/, '').trim()
  // A pin the index doesn't list as LTS fails too: a current release such as
  // 27.0.0, or a range such as lts/* that no reader of .nvmrc resolves alike.
  const pinnedLts = releases.some(
    ({ version, lts }) => lts && version.replace(/^v/, '') === current
  )
  if (!pinnedLts || newer(latest, current)) {
    const major = parts(latest)[0] !== parts(current)[0]
    return {
      ok: false,
      message:
        `.nvmrc pins Node ${current}; the latest LTS is ${latest} (${target.lts}). ` +
        `Set .nvmrc and the root engines.node to ${latest}` +
        (major ? `, and move @types/node to ${parts(latest)[0]}.` : '.')
    }
  }
  if (typesMajor !== parts(current)[0]) {
    return {
      ok: false,
      message: `@types/node is on ${typesMajor}, but .nvmrc pins Node ${current}. Move @types/node to ${parts(current)[0]}.`
    }
  }
  return { ok: true, message: `Node ${current} is the latest LTS.` }
}
