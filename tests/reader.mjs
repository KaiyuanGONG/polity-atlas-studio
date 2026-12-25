import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {createReader} from '../contract/reader.mjs'
const db = JSON.parse(readFileSync(new URL('../exports/atlas.json', import.meta.url), 'utf8'))
const api = createReader(db)
const results = {trace:{},routes:{},series:{},compare:api.compare().rows.map(r=>r.choice)}
for (const id of Object.keys(db.claims)) {
  const x = api.trace(id)
  results.trace[id] = [x.status, x.citations.map(r=>r.url)]
  assert.ok(x.subject.zh && x.object.en && x.action.en)
}
for (const [pid,p] of Object.entries(db.procedures)) {
  for (const [key,r] of Object.entries(p.routes)) {
    const x = api.route(pid,key)
    results.routes[pid+'/'+key] = [x.status,x.sequence]
    if (r.given) assert.equal(api.select(pid,r.given).route,key)
  }
}
for (const key of Object.keys(db.edition.series)) {
  for (const date of ['1804-06-14','1804-06-15','2000-10-02','2000-10-03','2099-01-01']) {
    const x=api.series(key,date)
    results.series[key+'/'+date] = [x.status,x.id??null]
  }
}
assert.throws(()=> api.series('FR.article6','2023-02-29'))
assert.equal(api.trace('constructor').status,'unknown')
assert.equal(api.select('DE.entry',{result:'plurality'}).status,'unknown')
assert.equal(api.route('JP.entry','unmapped').status,'unknown')
db.claims['JP-02'].evidence.shift()
assert.equal(api.route('JP.entry','agreed').status,'unknown')
assert.equal(api.compare().rows[2].choice,'unknown')
assert.equal(api.trace('JP-01').status,'supported')
console.log(JSON.stringify(results))
