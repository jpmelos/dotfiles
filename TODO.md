- Why do we need one OpenCode `~/config/opencode-{profile}` directory per
  profile anyway?
- Why do we need `~/.cl-launcher/`?
- Make sure no secrets are passed to the container via environment variables.
  This may require an external process injecting secrets into requests, things
  like that.
