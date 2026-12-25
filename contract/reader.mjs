// 俄罗斯、摩洛哥这两个官方网站只开了 http
const OFFICIAL = /^(https:\/\/|http:\/\/(ips\.pravo\.gov\.ru|www\.sgg\.gov\.ma)\/)/
/**
 * Read an atlas.json snapshot supplied by the host. No filesystem, DOM or network.
 * An absent fact is never permission or a prohibition. Render labels as text.
 */
const get = (index, key) => Object.hasOwn(index, key) ? index[key] : undefined
const unknown = reason => ({status: 'unknown', reason})

function validateDate(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)
    || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day)
    throw new RangeError('Use a valid YYYY-MM-DD date')
}

export function createReader(db) {
  if (!/^0\.1\.\d+$/.test(db?.edition?.version)) throw new Error('Unsupported atlas format')

  function trace(id, at) {
    const claim = get(db.claims, id)
    if (!claim?.evidence?.length || claim.evidence.length !== claim.requiredCitations)
      return {id, ...unknown('missingEvidence')}
    const citations = []
    for (const ref of claim.evidence) {
      const source = get(db.sources, ref.source)
      if (!OFFICIAL.test(source?.url ?? '') || !ref.locator?.trim())
        return {id, ...unknown('missingEvidence')}
      citations.push({...ref, ...source})
    }
    const subject = get(db.entities, claim.subject)
    const object = get(db.entities, claim.object)
    const action = get(db.actions, claim.action)
    if (!subject || !object || !action) return {id, ...unknown('missingDefinition')}

    let time = 'unfiltered'
    if (at != null) {
      validateDate(at)
      if (at > claim.observedOn) time = 'unknown'
      else if ((claim.from && at < claim.from) || (claim.to && at >= claim.to)) time = 'outside'
      else time = claim.from ? 'within' : 'unknown'
    }
    const provisional = citations.every(r => r.grade === 'D') ||
      (claim.layer === 'law' && !citations.some(r => r.grade === 'A'))
    let status = 'supported'
    if (time === 'outside') status = 'outside'
    else if (time === 'unknown' || claim.mode === 'unknown') status = 'unknown'
    else if (claim.conflictsWith?.length) status = 'conflict'
    else if (provisional) status = 'provisional'
    else if (claim.mode === 'bar') status = 'barred'
    return {id, status, time, claim, subject, action, object, citations,
      evidenceStatus: provisional ? 'provisional' : 'linked'}
  }

  function route(procedure, key) {
    const p = get(db.procedures, procedure)
    if (!p) return unknown('unmappedProcedure')
    const r = get(p.routes, key)
    if (!r) return unknown('unmappedConditions')
    const steps = r.sequence.flatMap(s => typeof s === 'string' ? [s] : (s.oneOf ?? s.allOf))
    const records = Object.fromEntries([...steps, ...r.context].map(id => [id, trace(id)]))
    const missing = Object.keys(records).filter(id => records[id].reason)
    if (missing.length) return {...unknown('missingEvidence'), missing}
    let status = r.status
    for (const flag of ['unknown', 'provisional', 'conflict'])
      if (steps.some(id => records[id].status === flag)) status = flag
    return {procedure, question:p.question, route:key, ...r, status, records}
  }

  function select(procedure, given) {
    const p = get(db.procedures, procedure)
    if (!p || !given) return unknown('unmappedConditions')
    const hits = Object.keys(p.routes).filter(k => {
      const cond = p.routes[k].given
      return cond && Object.keys(cond).length === Object.keys(given).length &&
        Object.entries(cond).every(([key,v]) => get(given,key) === v)
    })
    return hits.length === 1 ? route(procedure,hits[0]) : unknown('unmappedConditions')
  }

  function series(key, day) {
    validateDate(day)
    const rows = get(db.edition.series, key)?.map(id => trace(id, day)) ?? []
    const hits = rows.filter(r => r.time === 'within')
    if (hits.length > 1) return {status:'conflict', candidates:hits}
    if (hits.length !== 1 || rows.some(r => r.status === 'unknown')) return unknown('unresolvedVersion')
    return hits[0]
  }

  function compare() {
    const rows = db.comparison.rows.map(row => {
      const records = Object.fromEntries(row.basis.map(id => [id, trace(id)]))
      return Object.values(records).some(r => ['unknown','conflict','provisional'].includes(r.status))
        ? {country:row.country, choice:'unknown'} : {...row,records}
    })
    return {question:db.comparison.question,rows}
  }

  return {trace, route, select, series, compare}
}
