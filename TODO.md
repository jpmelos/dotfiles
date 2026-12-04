- Why do we need one OpenCode `~/config/opencode-{profile}` directory per
  profile anyway?
- Why do we need `~/.cl-launcher/`?
- Instead of merging `model`, `mcp_servers`, `permissions`, and
  `fast_permissions` into `opencode.json`, could we pass all of those via
  environment variables or CLI arguments? If we can always have the same
  `opencode.json` file for all profiles, it might simplify things.
- We pass `--model` in `run` mode. Why not also pass it into TUI mode?
- Why do we need `OPENCODE_TUI_CHANNEL` at all? Why do tabs appear across runs?
  Is there another way? If this is because of some server running in the
  background for example, can we stop that from spawning entirely?
- Make sure no secrets are passed to the container via environment variables.
  This may require an external process injecting secrets into requests, things
  like that.
