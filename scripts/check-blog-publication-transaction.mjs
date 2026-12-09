import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

import { createClient } from '@libsql/client'
import { sqliteAdapter, sql } from '@payloadcms/db-sqlite'
import { beginTransaction, commitTransaction } from '@payloadcms/drizzle'
import { drizzle } from 'drizzle-orm/libsql'
import { buildConfig, createLocalReq, getPayload } from 'payload'

// Never load the application config or a database URL from the environment.
const directory = await mkdtemp(join(tmpdir(), 'jieke-publication-'))
const url = pathToFileURL(join(directory, 'probe.sqlite')).href
const collection = 'probe-posts'
const actor = 'fixture-publisher'

const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const hashContent = ({ slug, title, body }) => digest([slug, title, body])
const config = (push) => buildConfig({
  secret: randomUUID(),
  telemetry: false,
  admin: { disable: true },
  db: sqliteAdapter({ client: { url }, push, wal: true }),
  collections: [{
    slug: collection,
    versions: { drafts: true, maxPerDoc: 0 },
    fields: [
      { name: 'slug', type: 'text', required: true, unique: true },
      { name: 'title', type: 'text', required: true },
      { name: 'body', type: 'textarea', required: true },
    ],
  }],
})

class Conflict extends Error {}

async function transaction(payload, operation) {
  const transactionID = randomUUID()
  return payload.db.drizzle.transaction(async (db) => {
    const req = await createLocalReq({ req: { transactionID } }, payload)
    assert.equal(req.transactionID, transactionID)
    // All awaited operations borrow this session. The outer Drizzle promise
    // owns the connection and is the authority on COMMIT success.
    payload.db.sessions[transactionID] = { db }
    try {
      return await operation(db, req)
    } finally {
      delete payload.db.sessions[transactionID]
    }
  })
}

const latest = async (payload, id, req) => (await payload.findVersions({
  collection, req, depth: 0, limit: 1, sort: '-id',
  where: { parent: { equals: id } },
})).docs[0]

async function draft(payload, id, n) {
  await payload.update({
    collection, id, draft: true, depth: 0,
    data: { slug: 'version-' + n, title: 'V' + n, body: 'Body ' + n },
  })
  const version = await latest(payload, id)
  assert.equal(version.version._status, 'draft')
  return version
}

async function approve(db, id, version) {
  await db.run(sql`INSERT INTO probe_approval VALUES (${id}, ${version.id}, ${hashContent(version.version)}, 'fixture-reviewer')`)
}

function isBusy(error) {
  for (let e = error; e; e = e.cause) {
    if (e.code === 'SQLITE_BUSY' || e.code === 'SQLITE_LOCKED') return true
  }
  return false
}

let waitForCompetingWriter
let markLockContention

async function publish(payload, { id, versionID, key, failCommit = false }) {
  const fingerprint = digest([id, versionID])
  for (let attempt = 0; ; attempt++) {
    try {
      return await transaction(payload, async (db, req) => {
        const previous = (await db.all(sql`
          SELECT fingerprint, result FROM probe_request WHERE actor = ${actor} AND request_key = ${key}
        `))[0]
        if (previous) {
          if (previous.fingerprint !== fingerprint) throw new Conflict('REQUEST_KEY_CONFLICT')
          return JSON.parse(previous.result)
        }

        const current = await latest(payload, id, req)
        if (current?.id !== versionID || current.version._status !== 'draft') throw new Conflict('VERSION_CONFLICT')
        const hash = hashContent(current.version)
        const approval = (await db.all(sql`
          SELECT content_hash FROM probe_approval WHERE post_id = ${id} AND version_id = ${versionID}
        `))[0]
        if (approval?.content_hash !== hash) throw new Conflict('APPROVAL_MISMATCH')

        const { slug, title, body } = current.version
        const doc = await payload.update({
          collection, id, req, draft: false, depth: 0,
          data: { slug, title, body, _status: 'published' },
        })
        const published = await latest(payload, id, req)
        assert.equal(doc._status, 'published')
        assert.equal(hashContent(published.version), hash)
        const result = { approvedVersionID: versionID, publishedVersionID: published.id, slug }
        await db.run(sql`
          INSERT INTO probe_release VALUES (${id}, ${versionID}, ${published.id}, ${hash}, ${actor}, ${slug}, ${new Date().toISOString()})
        `)
        await db.run(sql`INSERT INTO probe_request VALUES (${actor}, ${key}, ${fingerprint}, ${JSON.stringify(result)})`)
        // A deferred foreign key fails only when the outer transaction commits.
        if (failCommit) await db.run(sql`INSERT INTO probe_commit_failure VALUES (999)`)
        if (waitForCompetingWriter) await waitForCompetingWriter
        return result
      })
    } catch (error) {
      if (!isBusy(error) || attempt === 5) throw error
      markLockContention?.()
      await delay(20 * (attempt + 1))
    }
  }
}

async function inspect(id) {
  const observer = createClient({ url })
  try {
    const read = async (statement, args = []) => (await observer.execute({ sql: statement, args })).rows.map((row) => ({ ...row }))
    return {
      document: (await read('SELECT id, slug, title, body, _status FROM probe_posts WHERE id = ?', [id]))[0],
      versions: await read('SELECT id, version_slug, version_title, version_body, version__status FROM _probe_posts_v WHERE parent_id = ? ORDER BY id', [id]),
      approvals: await read('SELECT * FROM probe_approval WHERE post_id = ? ORDER BY version_id', [id]),
      releases: await read('SELECT * FROM probe_release WHERE post_id = ? ORDER BY approved_version_id', [id]),
      requests: await read('SELECT * FROM probe_request ORDER BY request_key'),
      faultRows: await read('SELECT * FROM probe_commit_failure'),
    }
  } finally {
    observer.close()
  }
}

process.env.NODE_ENV = 'development'
delete process.env.PAYLOAD_DROP_DATABASE
delete process.env.PAYLOAD_MIGRATING
let first
let second
let server
let failureCause

async function compareLocalJournalModes() {
  for (const journal of ['delete', 'wal']) {
    const location = pathToFileURL(join(directory, journal + '.sqlite')).href
    const client = createClient({ url: location })
    const observer = createClient({ url: location })
    try {
      await client.execute('PRAGMA journal_mode=' + journal)
      await client.execute('CREATE TABLE parent (id INTEGER PRIMARY KEY)')
      await client.execute('CREATE TABLE child (id INTEGER REFERENCES parent(id) DEFERRABLE INITIALLY DEFERRED)')
      await assert.rejects(drizzle(client).transaction(async (db) => {
        await db.run(sql.raw('INSERT INTO child VALUES (999)'))
      }), { code: 'SQLITE_CONSTRAINT_FOREIGNKEY' })
      assert.equal((await observer.execute('SELECT COUNT(*) AS count FROM child')).rows[0].count, 0)
      try {
        await observer.execute('INSERT INTO parent VALUES (1)')
        console.log(journal, 'journal: independent write after failed commit succeeded')
      } catch (error) {
        if (journal !== 'delete' || error.code !== 'SQLITE_BUSY') throw error
        console.log(journal, 'journal: independent write after failed commit was blocked by SQLITE_BUSY')
      }
    } finally {
      observer.close()
      client.close()
    }
  }
}

try {
  first = await getPayload({ config: config(true), key: 'probe-first' })
  second = await getPayload({ config: config(false), key: 'probe-second' })
  assert.equal(await first.db.beginTransaction(), null)
  assert.equal((await first.db.client.execute('PRAGMA journal_mode')).rows[0].journal_mode, 'wal')
  for (const statement of [
    'CREATE TABLE probe_approval (post_id INTEGER, version_id INTEGER, content_hash TEXT NOT NULL, reviewer TEXT NOT NULL, PRIMARY KEY (post_id, version_id))',
    'CREATE TABLE probe_release (post_id INTEGER, approved_version_id INTEGER, published_version_id INTEGER, content_hash TEXT NOT NULL, actor TEXT NOT NULL, slug TEXT NOT NULL, published_at TEXT NOT NULL, PRIMARY KEY (post_id, approved_version_id), FOREIGN KEY (post_id, approved_version_id) REFERENCES probe_approval (post_id, version_id))',
    'CREATE TABLE probe_request (actor TEXT, request_key TEXT, fingerprint TEXT NOT NULL, result TEXT NOT NULL, PRIMARY KEY (actor, request_key))',
    'CREATE TABLE probe_commit_failure (invalid_parent INTEGER REFERENCES probe_posts(id) DEFERRABLE INITIALLY DEFERRED)',
  ]) await first.db.drizzle.run(sql.raw(statement))

  server = createServer(async (incoming, response) => {
    let status = 200
    let result
    try {
      const chunks = []
      for await (const chunk of incoming) chunks.push(chunk)
      const input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      result = await publish(incoming.url === '/worker-2' ? second : first, input)
    } catch (error) {
      if (error instanceof Conflict) {
        status = 409
        result = { code: error.message }
      } else {
        status = 500
        result = { code: 'PUBLICATION_FAILED' }
        failureCause = error
        console.log('HTTP publication failure:', error.message)
      }
    }
    response.writeHead(status, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify(result))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')

  async function request(input, worker = 1) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/worker-' + worker, {
      method: 'POST', body: JSON.stringify(input),
    })
    return { status: response.status, body: await response.json() }
  }

  const { id } = await first.create({
    collection, data: { slug: 'version-1', title: 'V1', body: 'Original public text', _status: 'published' },
  })
  const approved = await draft(first, id, 2)
  await approve(first.db.drizzle, id, approved)
  const beforeFailure = await inspect(id)
  assert.equal(beforeFailure.document.slug, 'version-1')
  assert.equal(beforeFailure.document.body, 'Original public text')

  const input = { id, versionID: approved.id, key: 'fixture-v2' }
  assert.deepEqual(await request({ ...input, failCommit: true }), {
    status: 500, body: { code: 'PUBLICATION_FAILED' },
  })
  assert.equal(failureCause?.code, 'SQLITE_CONSTRAINT_FOREIGNKEY')
  assert.deepEqual(await inspect(id), beforeFailure)
  console.log('PASS HTTP 500 on COMMIT failure; public data, review, versions and release state unchanged')

  waitForCompetingWriter = Promise.race([
    new Promise((resolve) => { markLockContention = () => resolve(true) }),
    delay(2500, false, { ref: false }),
  ])
  const concurrent = await Promise.all([request(input), request(input, 2)])
  assert.equal(await waitForCompetingWriter, true, 'Both writers must actually contend for the same lock')
  waitForCompetingWriter = undefined
  markLockContention = undefined
  assert.equal(concurrent[0].status, 200)
  assert.deepEqual(concurrent[0], concurrent[1])
  assert.deepEqual(await request(input), concurrent[0])
  const committed = await inspect(id)
  assert.equal(committed.document.slug, 'version-2')
  assert.equal(committed.document.body, approved.version.body)
  assert.equal(committed.document._status, 'published')
  assert.deepEqual(committed.approvals, beforeFailure.approvals)
  assert.equal(committed.releases.length, 1)
  const [release] = committed.releases
  assert.equal(release.approved_version_id, approved.id)
  assert.equal(release.published_version_id, concurrent[0].body.publishedVersionID)
  assert.equal(release.content_hash, hashContent(approved.version))
  assert.equal(release.slug, committed.document.slug)
  assert.equal(release.actor, actor)
  assert.ok(Number.isFinite(Date.parse(release.published_at)))
  const released = committed.versions.find((version) => version.id === release.published_version_id)
  assert.equal(released.version__status, 'published')
  assert.equal(hashContent({ slug: released.version_slug, title: released.version_title, body: released.version_body }), release.content_hash)
  assert.equal(committed.requests.length, 1)
  console.log('PASS independent writers and replay return one release, linked to matching approved and published versions')

  const older = await draft(first, id, 3)
  await approve(first.db.drizzle, id, older)
  const newer = await draft(second, id, 4)
  await approve(second.db.drizzle, id, newer)
  const conflicts = await Promise.all([
    request({ id, versionID: older.id, key: 'fixture-stale' }),
    request({ id, versionID: newer.id, key: 'fixture-current' }, 2),
  ])
  assert.deepEqual(conflicts[0], { status: 409, body: { code: 'VERSION_CONFLICT' } })
  assert.equal(conflicts[1].status, 200)
  assert.deepEqual(await request({ id, versionID: older.id, key: 'fixture-v2' }), {
    status: 409, body: { code: 'REQUEST_KEY_CONFLICT' },
  })
  const final = await inspect(id)
  assert.equal(final.document.slug, 'version-4')
  assert.deepEqual(final.releases.map((entry) => entry.approved_version_id), [approved.id, newer.id])
  assert.equal(final.requests.length, 2)
  assert.equal(final.faultRows.length, 0)
  console.log('PASS concurrent stale version returns 409; current version commits; key reuse with new input returns 409')
  const adapter = { ...first.db, sessions: {}, transactionOptions: {} }
  const adapterID = await beginTransaction.call(adapter)
  await adapter.sessions[adapterID].db.run(sql`INSERT INTO probe_commit_failure VALUES (999)`)
  await commitTransaction.call(adapter, adapterID)
  assert.deepEqual((await inspect(0)).faultRows, [])
  console.log('PASS stock adapter reports success although the invalid write was rolled back')

  await compareLocalJournalModes()
  console.log('Fixture database:', url)
} finally {
  if (server?.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  first?.db.client?.close()
  second?.db.client?.close()
}
