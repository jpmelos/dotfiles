- Drop `Build` from the composer in OpenCode.
- Make tmux-fingers detect the command to resume an OpenCode session.
- Make sure no secrets are passed to the container via environment variables.
  This may require an external process injecting secrets into requests, things
  like that.
