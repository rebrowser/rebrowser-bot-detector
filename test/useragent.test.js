import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const source = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8')

async function runUseragentTest ({ fullVersionList, releases = [] }) {
  const context = {
    window: {},
    navigator: {},
    document: {},
    console: { log () {}, error () {} },
    fetch: async () => ({ ok: true, json: async () => releases }),
  }
  vm.createContext(context)
  vm.runInContext(source, context)

  const detections = []
  context.addDetection = data => detections.push(data)
  context.navigator = {
    userAgentData: {
      getHighEntropyValues: async () => ({ fullVersionList }),
    },
  }

  await context.testUseragent()
  assert.equal(detections.length, 1)
  assert.equal(detections[0].type, 'useragent')
  return detections[0]
}

test('does not flag a Chromium-based browser other than Google Chrome', async () => {
  const detection = await runUseragentTest({
    fullVersionList: [
      { brand: 'Chromium', version: '157.0.8103.80' },
      { brand: 'Microsoft Edge', version: '157.0.4341.60' },
      { brand: 'Not_A Brand', version: '99' },
    ],
  })

  assert.equal(detection.rating, -1)
  assert.doesNotMatch(detection.note, /Chrome for Testing/)
})

test('still flags Google Chrome for Testing', async () => {
  const detection = await runUseragentTest({
    fullVersionList: [
      { brand: 'Chromium', version: '157.0.8103.80' },
      { brand: 'Google Chrome for Testing', version: '157.0.8103.80' },
      { brand: 'Not_A Brand', version: '99' },
    ],
  })

  assert.equal(detection.rating, 1)
  assert.match(detection.note, /Google Chrome for Testing/)
})

test('still checks Google Chrome against the latest stable release', async () => {
  const detection = await runUseragentTest({
    fullVersionList: [
      { brand: 'Chromium', version: '157.0.8103.80' },
      { brand: 'Google Chrome', version: '157.0.8103.80' },
      { brand: 'Not_A Brand', version: '99' },
    ],
    releases: [{ version: '157.0.8103.80', time: '2026-12-01' }],
  })

  assert.equal(detection.rating, -1)
  assert.match(detection.note, /not higher than the latest stable/)
})