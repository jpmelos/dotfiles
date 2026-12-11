# Completion for `j` and `je`.
#
# The command names come from `j --names`, `j --names-local`, and
# `j --names-default`, so the profile and project rules live in `bin/j`.

# List branches with worktrees, without the main repository.
# Used to complete `j worktree rm`.
_j_worktree_branches() {
    local common_dir main_dir
    common_dir="$(git rev-parse --path-format=absolute --git-common-dir \
        2> /dev/null)" || return 0
    main_dir="$(dirname "$common_dir")"
    git worktree list --porcelain 2> /dev/null | awk -v main="$main_dir" '
        /^worktree / {
            if (path != "" && branch != "" && path != main) {
                print branch
            }
            path = substr($0, 10)
            branch = ""
            next
        }
        /^branch refs\/heads\// {
            branch = substr($0, length("branch refs/heads/") + 1)
        }
        END {
            if (path != "" && branch != "" && path != main) {
                print branch
            }
        }
    '
}

_j_completion() {
    local cur="${COMP_WORDS[COMP_CWORD]}"

    # The position of the command name. With `j --default`, the flag takes
    # the first position and only the default commands apply. `jd` stands for
    # `j --default`, so only the default commands apply there too.
    local command_position=1
    local -a extra_words=()
    local -a names_command=(j --names)

    case "$1" in
        jd)
            names_command=(j --names-default)
            ;;
        je)
            names_command=(j --names-local)
            ;;
        j)
            if [ "${COMP_WORDS[1]:-}" = "--default" ]; then
                command_position=2
                names_command=(j --names-default)
            else
                extra_words=("--default")
            fi
            ;;
    esac

    # Complete `worktree` subcommands and `worktree rm` branches.
    # `je` edits project commands, so it keeps the filename fallback below.
    if [ "$1" = "j" ] || [ "$1" = "jd" ]; then
        if [ "${COMP_CWORD}" -gt "$command_position" ]; then
            local worktree_command="${COMP_WORDS[$command_position]:-}"
            if [ "$worktree_command" = "worktree" ]; then
                local subcommand_position=$((command_position + 1))
                if [ "${COMP_CWORD}" \
                    -eq "$subcommand_position" ]; then
                    mapfile -t COMPREPLY < <(compgen -W "new rm ls" -- "$cur")
                    return 0
                fi
                local subcommand="${COMP_WORDS[$subcommand_position]:-}"
                if [ "$subcommand" = "rm" ]; then
                    if [ "${COMP_CWORD}" \
                        -eq $((subcommand_position + 1)) ]; then
                        local -a branches=()
                        mapfile -t branches < <(_j_worktree_branches)
                        if [ "${#branches[@]}" -gt 0 ]; then
                            mapfile -t COMPREPLY < <(compgen -W \
                                "${branches[*]}" -- "$cur")
                        else
                            COMPREPLY=()
                        fi
                        return 0
                    fi
                    COMPREPLY=()
                    return 0
                fi
                if [ "$subcommand" = "ls" ]; then
                    COMPREPLY=()
                    return 0
                fi
            fi
        fi
    fi

    local -a commands=()
    if [ "${COMP_CWORD}" -eq "$command_position" ]; then
        mapfile -t commands < <("${names_command[@]}" 2> /dev/null)
        commands+=("${extra_words[@]}")
    fi

    if [ "${#commands[@]}" -gt 0 ]; then
        mapfile -t COMPREPLY < <(compgen -W "${commands[*]}" -- "$cur")
    else
        COMPREPLY=()
        compopt -o filenames
        mapfile -t COMPREPLY < <(compgen -f -- "$cur")
    fi
}

complete -F _j_completion j
complete -F _j_completion jd
complete -F _j_completion je
