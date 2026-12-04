// Name the session from the full transcript after each response.
// The title settings come from the `AGENT_AUTO_TITLE` environment variable,
// a JSON object with `model` and `max_length`. Without `model`, the plugin
// does nothing. A missing or invalid `max_length` takes its default. Each
// failed title leaves the current title alone and posts a notice in the
// chat. Subagent child sessions stay silent.
const FALLBACK_MAX_LENGTH = 60;

// This caps one user turn in the title prompt.
const MAX_USER_CHARS = 500;
// This caps one assistant turn in the title prompt.
const MAX_ASSISTANT_CHARS = 200;
// This caps the reason in a failure notice.
const MAX_REASON_CHARS = 300;
// Each failure notice starts with this text, so the title history skips it.
const NOTICE_PREFIX = "Auto-title: ";

// This returns the title settings, or `undefined` when titles are off. An
// `error` in the result names a problem in the settings.
function loadAutoTitle() {
  const raw = process.env.AGENT_AUTO_TITLE;
  if (!raw) return undefined;
  let section;
  try {
    section = JSON.parse(raw);
  } catch {
    return { error: "the settings in AGENT_AUTO_TITLE are not valid JSON" };
  }
  if (typeof section !== "object" || section === null) {
    return { error: "the settings in AGENT_AUTO_TITLE are not a JSON object" };
  }
  if (section.model === undefined || section.model === null) return undefined;
  const model = parseModelRef(section.model);
  if (!model) {
    return {
      error: "the model " + JSON.stringify(section.model) + " is not in provider/model form",
    };
  }
  let maxLength = FALLBACK_MAX_LENGTH;
  if (typeof section.max_length === "number" && Number.isFinite(section.max_length)) {
    maxLength = Math.floor(section.max_length);
    if (maxLength < 20 || maxLength > 200) maxLength = FALLBACK_MAX_LENGTH;
  }
  return { model, maxLength };
}

// This splits a `provider/model#variant` ref into client parts.
function parseModelRef(value) {
  if (typeof value !== "string") return undefined;
  const base = value.split("#")[0];
  const slash = base.indexOf("/");
  if (slash === -1) return undefined;
  const providerID = base.slice(0, slash).trim();
  const id = base.slice(slash + 1).trim();
  if (!providerID || !id) return undefined;
  return { providerID, id };
}

// This reads the text of one history message.
function messageText(message) {
  if (!message || typeof message !== "object") return "";
  if (typeof message.text === "string") return message.text;
  const content = message.content ?? message.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part.text === "string") return part.text;
        return "";
      })
      .join("\n");
  }
  return "";
}

// This reads the role of one history message.
function messageRole(message) {
  if (message && typeof message.role === "string") return message.role;
  if (message?.message && typeof message.message.role === "string") return message.message.role;
  if (message && (message.type === "user" || message.type === "assistant")) return message.type;
  return "unknown";
}

// This reads the current title of the session.
function titleFromInfo(info) {
  if (!info || typeof info !== "object") return "";
  if (typeof info.title !== "string") return "";
  return info.title.trim();
}

// This cuts text to a cap and cleans the ends.
function cutText(value, limit) {
  if (typeof value !== "string") return "";
  let text = value.trim();
  if (text.length > limit) text = text.slice(0, limit).trim();
  return text;
}

// This builds history with full user turns and short assistant turns.
function buildHistory(messages) {
  const lines = [];
  for (const message of messages) {
    const role = messageRole(message);
    if (role !== "user" && role !== "assistant" && role !== "unknown") continue;
    const cap = role === "user" ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS;
    const text = cutText(messageText(message), cap);
    if (!text || text.startsWith(NOTICE_PREFIX)) continue;
    lines.push(role + ": " + text);
  }
  return lines.join("\n\n");
}

// This builds the title prompt with a hint of the current title.
function buildPrompt(config, currentTitleValue, history) {
  let prompt =
    "Write a short session title of 3 to 10 words and at most " +
    config.maxLength +
    " characters. Name the main goal across all turns. " +
    "Do not title only the last exchange. " +
    "Avoid narrow details like single flags or file names unless they define the whole task. " +
    "Reply with the title only and no quotes.";
  const hint = cutText(currentTitleValue, config.maxLength);
  if (hint) {
    prompt +=
      " Current title: " +
      hint +
      ". Keep it if it still fits the whole conversation. " +
      "Broaden it if the scope grew. Replace it only if the main topic changed.";
  }
  return prompt + "\n\n" + history;
}

// This trims a raw answer to one line within the cap.
function normalizeTitle(value, maxLength) {
  if (typeof value !== "string") return "";
  let title = value.trim().replace(/^["']+|["']+$/g, "").trim();
  title = title.split("\n")[0].trim().replace(/\s+/g, " ");
  if (title.length > maxLength) title = title.slice(0, maxLength).trim();
  return title.replace(/[.,;:!?-]+$/, "").trim();
}

// This returns a short text for a caught error.
function errorText(error) {
  if (error && typeof error.message === "string" && error.message) return error.message;
  return String(error);
}

// This posts a notice in the chat that the title of the session failed.
async function announceFailure(ctx, sessionID, reason) {
  const text =
    NOTICE_PREFIX + "getting a title for this session failed: " + cutText(reason, MAX_REASON_CHARS);
  try {
    await ctx.session.synthetic({ sessionID, text, description: text, resume: false });
  } catch {
    // The notice is best-effort. A failure never stops the session.
  }
}

// This sets the title of the session from its history, latest response
// included. It returns the reason of a failure, or `undefined` when the
// title is set or the session takes no title.
async function titleSession(ctx, sessionID, config) {
  let info;
  try {
    info = await ctx.session.get({ sessionID });
  } catch (error) {
    return "cannot read the session: " + errorText(error);
  }
  // A child session names its parent, so subagents stay silent.
  if (info && info.parentID) return undefined;
  if (config.error) return config.error;
  let messages;
  try {
    messages = await ctx.session.context({ sessionID });
  } catch (error) {
    return "cannot read the history: " + errorText(error);
  }
  if (!Array.isArray(messages)) return "the history is not a list of messages";
  const history = buildHistory(messages);
  if (!history) return "the history holds no text";
  const prompt = buildPrompt(config, titleFromInfo(info), history);
  let answer;
  try {
    answer = await ctx.generate.text({
      model: config.model,
      prompt,
    });
  } catch (error) {
    return "the request to the model failed: " + errorText(error);
  }
  const title = normalizeTitle(typeof answer === "string" ? answer : answer?.text, config.maxLength);
  if (!title) return "the model returned no title";
  try {
    await ctx.session.update({ sessionID, title });
  } catch (error) {
    return "cannot save the title: " + errorText(error);
  }
  return undefined;
}

// This titles the session when the settings name a model, and posts a
// notice in the chat when the title fails.
async function renameFromHistory(ctx, sessionID) {
  const config = loadAutoTitle();
  if (!config) return;
  let reason;
  try {
    reason = await titleSession(ctx, sessionID, config);
  } catch (error) {
    reason = errorText(error);
  }
  if (reason) await announceFailure(ctx, sessionID, reason);
}

export default {
  id: "auto-title",
  setup: async (ctx) => {
    const controller = new AbortController();
    void (async () => {
      try {
        for await (const event of ctx.event.subscribe({ signal: controller.signal })) {
          if (event.type !== "session.execution.succeeded") continue;
          void renameFromHistory(ctx, event.data.sessionID);
        }
      } catch {
        // The subscription ends on unload. Nothing to report.
      }
    })();
    return () => {
      controller.abort();
    };
  },
};
