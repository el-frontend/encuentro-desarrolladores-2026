import test from 'node:test'
import assert from 'node:assert/strict'
import { tourAsset } from '../src/tour.js'

const video = { size: 10, httpEtag: '"video"' }
const request = (options) => new Request('https://example.com/tour.mp4', options)

test('Only the public tour files can reach R2 and only for reading', async () => {
  for (const path of ['/tour', '/private.mp4', '/tour.mp4/other', '/invitation']) {
    assert.equal(tourAsset(path, request(), null), null)
  }
  const rejected = tourAsset('/tour.mp4', request({ method: 'PUT' }), null)
  assert.equal(rejected.status, 405)
  const bucket = { head: async () => video }
  const res = await tourAsset('/tour.mp4', request({ method: 'HEAD' }), bucket)
  assert.equal(res.headers.get('content-type'), 'video/mp4')
  assert.equal(res.headers.get('content-length'), '10')
  assert.equal(res.body, null)
  const missing = await tourAsset('/tour.jpg', request(), { get: async () => null })
  assert.equal(missing.status, 404)
})

test('The player can seek and request the end of a video', async () => {
  const req = request({ headers: { Range: 'bytes=-3' } })
  const res = await tourAsset('/tour.mp4', req, {
    async get(key, options) {
      assert.equal(key, 'tour.mp4')
      assert.equal(options.range.get('range'), 'bytes=-3')
      return { ...video, range: { offset: 7, length: 3 }, body: '789' }
    },
  })
  assert.equal(res.status, 206)
  assert.equal(res.headers.get('content-range'), 'bytes 7-9/10')
  assert.equal(res.headers.get('content-length'), '3')
  assert.equal(await res.text(), '789')
})

test('An out-of-bounds seek returns the actual video size', async () => {
  const req = request({ headers: { Range: 'bytes=15-' } })
  const res = await tourAsset('/tour.mp4', req, {
    async get() {
      throw new Error('The requested range is not satisfiable (10039)')
    },
    head: async () => video,
  })
  assert.equal(res.status, 416)
  assert.equal(res.headers.get('content-range'), 'bytes */10')
})
