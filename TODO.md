- OpenCode or `bin/oc`:
  - Change fast permissions:
    - They start with `ask`.
    - Enabling them means allowing them.
    - Disabling them means moving them back to `ask`.
    - If OpenCode asks and the user chooses the option to allow for the rest of
      the session, the fast permission interfaces shows that permission as
      enabled. Disabling moves it back to `ask` for that session again.
    - Make sure OpenCode `ask` doesn't timeout. It just waits for the user
      input forever.
  - When an AI container starts, only the repository that it is started in is
    writable. Everything else is read-only.
    - Extend this for `dotfiles` and `dotfiles-overlay` as well. Only one of
      them can be writable at a time, and it is the repository that the
      container is started in.
    - If the container is not started inside a repository under `~/devel` (for
      example, it's started outside of `~/devel`, exactly at `~/devel`, or
      exactly at some `~/devel/<profile>` directory), then everything is
      read-only.
    - When started outside of `~/devel`, default to starting it in `~/devel`.
    - When not inside a repository, just omit the Git branch section from the
      status line entirely.
    - For deciding what is a repository and what is not in the context of
      `bin/oc`, do not use `list_project_dirs` anymore. Simply check whether
      the directory contains `.git` or not.
  - Make sure no secrets are passed to the container via environment variables.
    This may require an external process injecting secrets into requests, some
    proxy of some form, things like that.
  - How can I protect `.git/hooks` and other things that contain executable
    files and live inside the repository? These things are dangerous because an
    agent could edit them, and they could run in the host without prior human
    approval as a consequence of a seemingly safe command like `git fetch`.
