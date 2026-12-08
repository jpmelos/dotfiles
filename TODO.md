- OpenCode or `bin/oc`:
  - Make sure no secrets are passed to the container via environment variables.
    This may require an external process injecting secrets into requests, some
    proxy of some form, things like that.
  - How can I protect `.git/hooks` and other things that contain executable
    files and live inside the repository? These things are dangerous because an
    agent could edit them, and they could run in the host without prior human
    approval as a consequence of a seemingly safe command like `git fetch`.
