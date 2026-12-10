- OpenCode or `bin/oc`:
  - How can I protect `.git/hooks` and other things that contain executable
    files and live inside the repository? These things are dangerous because an
    agent could edit them, and they could run in the host without prior human
    approval as a consequence of a seemingly safe command like `git fetch`.
