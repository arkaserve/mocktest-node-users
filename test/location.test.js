// studentStore.addLocationHistory against a small fake Supabase client: the latest place always goes to
// user_locations; profiles.location_history is used when the column exists.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createStudentStore } from '../src/services/studentStore.js'

function fakeSupabase({ historyColumn = true, latestFails = false } = {}) {
  const db = { user_locations: {}, profiles: { u1: { id: 'u1', location_history: [] } } }
  const from = (table) => {
    const q = { table, filter: null, cols: '' }
    const api = {
      upsert: async (row) => {
        if (table === 'user_locations' && latestFails) return { error: { message: 'down' } }
        db[table][row.user_id || row.id] = { ...(db[table][row.user_id || row.id] || {}), ...row }
        return { error: null }
      },
      select: (cols) => { q.cols = cols; return api },
      eq: (_c, v) => { q.filter = v; return q.pending ? q.pending() : api },
      maybeSingle: async () => {
        if (table === 'profiles' && !historyColumn && q.cols.includes('location_history'))
          return { data: null, error: { message: 'column profiles.location_history does not exist' } }
        return { data: db[table][q.filter] || null, error: null }
      },
      update: (patch) => { q.pending = async () => { Object.assign(db[table][q.filter], patch); return { error: null } }; return api },
      insert: async (row) => { db[table][row.id] = row; return { error: null } },
    }
    return api
  }
  return { db, client: { from } }
}

const place = { area: 'Koramangala', city: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.93456, lng: 77.62123 }

test('location: no history column yet → latest place saved in user_locations, request succeeds', async () => {
  const { db, client } = fakeSupabase({ historyColumn: false })
  const out = await createStudentStore(client).addLocationHistory('u1', 'a@b.c', place)
  assert.equal(out.ok, true)
  assert.equal(out.history, false)
  assert.deepEqual({ ...db.user_locations.u1, updated_at: 'x' },
    { area: 'Koramangala', city: 'Bengaluru', state: 'Karnataka', country: 'India', user_id: 'u1', updated_at: 'x' })
  assert.equal('lat' in db.user_locations.u1, false)          // the old table keeps place names only
})

test('location: with the history column → user_locations AND profiles.location_history', async () => {
  const { db, client } = fakeSupabase({ historyColumn: true })
  const out = await createStudentStore(client).addLocationHistory('u1', 'a@b.c', place)
  assert.equal(out.ok, true)
  assert.equal(out.count, 1)
  assert.equal(db.user_locations.u1.city, 'Bengaluru')
  assert.equal(db.profiles.u1.location_history[0].city, 'Bengaluru')
  assert.equal(db.profiles.u1.location_history[0].lat, 12.935)
})

test('location: nothing could be saved → 502', async () => {
  const { client } = fakeSupabase({ historyColumn: false, latestFails: true })
  await assert.rejects(createStudentStore(client).addLocationHistory('u1', 'a@b.c', place), (e) => e.status === 502 || e.statusCode === 502 || /Could not save/.test(e.message))
})
