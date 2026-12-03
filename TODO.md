- Stop symlinking `~/devel/dotfiles/.opencode-origin` into `~`. There's no
  need, apparently. Just copy into `~/.config/opencode-{profile}` from
  `~/devel/dotfiles/opencode-origin`.
- Why do we need one OpenCode `~/config/opencode-{profile}` directory per
  profile anyway?
- Why do we need `~/.cl-launcher/`?
- Instead of getting `OPENCODE_API_KEY` from a purpose-built place in
  `~/config.json`, just get it from a generic "environment variables" list, so
  that we can also not pass an OpenCode API key at all, and pass for example an
  Anthropic key.
- Instead of merging `model`, `mcp_servers`, `permissions`, and
  `fast_permissions` into `opencode.json`, could we pass all of those via
  environment variables or CLI arguments? If we can always have the same
  `opencode.json` file for all profiles, it might simplify things.
- We pass `--model` in `run` mode. Why not also pass it into TUI mode?
- Why do we need `OPENCODE_TUI_CHANNEL` at all? Why do tabs appear across runs?
  Is there another way? If this is because of some server running in the
  background for example, can we stop that from spawning entirely?
- Print an error message when auto-title fails.
- Support auto-title model per profile (so I can adjust provider).
- If an environment variable from `~/config.json` or
  `AGENTS_ADDITIONAL_ENV_VAR` is unset or targets `RESERVED_ENV_VARS`, make the
  script fail loudly instead of warning and skipping that environment variable.
