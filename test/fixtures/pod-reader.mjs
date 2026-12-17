import { podState, transportFor } from '../../packages/core/index.mjs'
import { previewHandler } from '../../packages/homebridge/homebridge-ui/reads.mjs'
import { askTools } from '../../packages/mcp/index.mjs'

process.once('message', async ({ role, host, storagePath, time }) => {
  const now = () => time
  if (role === 'preview') {
    const reading = await previewHandler(now, storagePath)({ host })
    process.send({ meta: reading.meta, failure: reading.failure })
    return
  }
  const transport = transportFor({ host }, { storagePath, retainSnapshot: true, now })
  const state = podState(transport, { now })
  const { meta, failure } = await state.refresh()
  const ask = askTools(state, { now })
  const plans = await Promise.all([ask('schedule_read'), ask('schedule_read')])
  await transport.close()
  process.send({ meta, failure, plans: plans.map(plan => plan.ratePlan) })
})
process.send('ready')
