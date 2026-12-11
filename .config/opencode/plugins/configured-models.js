// Give a session the configured model once the configuration loads.
//
// The harness opens the interactive prompt of a directory before it loads the
// configuration of that directory. A session that starts at that moment holds
// the built-in default model, and its first turn fails with "Model
// unavailable". The `prompt` hook runs before the turn chooses its model, so
// this plugin waits for the configured model and switches the session to it.
//
// The launcher sets `OPENCODE_CONFIG_CONTENT`, and its `model` field names the
// model of the profile as `provider/model`, with an optional `#variant`.

const WAIT_MILLISECONDS = 15000
const SETTLE_MILLISECONDS = 5000
const POLL_MILLISECONDS = 250

// Return the value that the API response holds. The response of a server call
// wraps the value in `data`.
function payload(response) {
  if (
    response !== null &&
    typeof response === "object" &&
    Object.hasOwn(response, "data")
  ) {
    return response.data
  }
  return response
}

// Return the model of the profile as a reference, or `undefined` when the
// environment names none.
function configuredModel() {
  const content = process.env.OPENCODE_CONFIG_CONTENT
  if (!content) {
    return undefined
  }
  let config
  try {
    config = JSON.parse(content)
  } catch {
    return undefined
  }
  const text = config?.model
  if (typeof text !== "string" || text === "") {
    return undefined
  }
  const separator = text.indexOf("#")
  const reference = separator === -1 ? text : text.slice(0, separator)
  const slash = reference.indexOf("/")
  if (slash <= 0 || slash === reference.length - 1) {
    return undefined
  }
  const variant = separator === -1 ? undefined : text.slice(separator + 1)
  return {
    providerID: reference.slice(0, slash),
    id: reference.slice(slash + 1),
    ...(variant ? { variant } : {}),
  }
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

// Return the models that the location offers now.
async function availableModels(ctx, location) {
  const query =
    location?.directory === undefined
      ? {}
      : { location: { directory: location.directory } }
  const models = payload(await ctx.model.list(query))
  return Array.isArray(models) ? models : []
}

function holds(models, model) {
  return models.some(
    (entry) =>
      entry.providerID === model.providerID && entry.id === model.id,
  )
}

function sameModel(left, right) {
  return left.providerID === right.providerID && left.id === right.id
}

// Wait for the configured model and switch the session to it when the session
// holds a model that the location does not offer.
async function fixModel(ctx, sessionID) {
  const model = configuredModel()
  if (model === undefined) {
    return
  }
  const session = payload(await ctx.session.get({ sessionID }))
  if (!session) {
    return
  }
  // The configured model appears only after the configuration loads. Until
  // then the location offers the built-in models alone, and the session can
  // still hold the built-in default that it got at startup.
  const deadline = Date.now() + WAIT_MILLISECONDS
  let models = await availableModels(ctx, session.location)
  while (!holds(models, model) && Date.now() < deadline) {
    await sleep(POLL_MILLISECONDS)
    models = await availableModels(ctx, session.location)
  }
  if (!holds(models, model)) {
    return
  }
  if (session.model && holds(models, session.model)) {
    return
  }
  if (session.model && sameModel(session.model, model)) {
    return
  }
  await ctx.session.switchModel({ sessionID, model })
  // The event projection writes the new model after the call returns. Wait
  // until the session holds it, so the turn reads it.
  const settleDeadline = Date.now() + SETTLE_MILLISECONDS
  let switched = payload(await ctx.session.get({ sessionID }))
  while (
    switched?.model &&
    !sameModel(switched.model, model) &&
    Date.now() < settleDeadline
  ) {
    await sleep(POLL_MILLISECONDS)
    switched = payload(await ctx.session.get({ sessionID }))
  }
}

export default {
  id: "configured_models",
  setup: async (ctx) => {
    await ctx.session.hook("prompt", async (event) => {
      try {
        await fixModel(ctx, event.sessionID)
      } catch {
        // A prompt must never fail because of this plugin.
      }
    })
  },
}
