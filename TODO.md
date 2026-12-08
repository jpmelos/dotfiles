- OpenCode or `bin/oc`:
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
      `bin/oc`, do not use `list_project_dirs` anymore. Walk up from the
      current directory to `~/devel` and check each directory for `.git`. A
      directory outside `~/devel` is not a project.
  - Make sure no secrets are passed to the container via environment variables.
    This may require an external process injecting secrets into requests, some
    proxy of some form, things like that.
  - How can I protect `.git/hooks` and other things that contain executable
    files and live inside the repository? These things are dangerous because an
    agent could edit them, and they could run in the host without prior human
    approval as a consequence of a seemingly safe command like `git fetch`.
