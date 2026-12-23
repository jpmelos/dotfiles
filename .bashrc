# vim: ft=bash

# Set up the GPG Agent.
export GPG_TTY=$(tty)

##############
#            #
#    tmux    #
#            #
##############

# Replace an interactive shell with a tmux client when it starts. Attach to the
# running server if there is one, otherwise start a new server. The `exec`
# makes the terminal close when the client exits, instead of leaving a shell
# that ran the rest of this file for nothing. Skip this inside a tmux pane
# (tmux sets `$TMUX` there), because the shell in the pane would otherwise open
# another client, forever.
if [[ $- == *i* ]] && [ -z "$TMUX" ] && command -v tmux &> /dev/null; then
    if tmux has-session &> /dev/null; then
        exec tmux attach-session
    else
        exec tmux new-session
    fi
fi

#############################
#                           #
#    Bash-specific stuff    #
#                           #
#############################

# - histverify: Command history substitutions are put in the input line for
#   verification, instead of being immediately run.
# - no_empty_cmd_completion: When completion is attempted on an empty line
#   (press <Tab> on an empty line), bash won't look in $PATH for completing
#   possible commands.
shopt -s histverify no_empty_cmd_completion

################
#              #
#    Prompt    #
#              #
################

BASH_TERMINAL_TITLE="bash"
reset_terminal_title() {
    echo -ne "\033]0;$BASH_TERMINAL_TITLE\007"
}

if [[ "$PROMPT_COMMAND" != *"reset_terminal_title"* ]]; then
    export PROMPT_COMMAND="reset_terminal_title; ${PROMPT_COMMAND}"
fi
if [[ "$PROMPT_COMMAND" != *"history -n"* ]]; then
    export PROMPT_COMMAND="history -n; ${PROMPT_COMMAND}"
fi
if [[ "$PROMPT_COMMAND" != *"history -a"* ]]; then
    export PROMPT_COMMAND="history -a; ${PROMPT_COMMAND}"
fi

eval "$(starship init bash)"

################################
#                              #
#    Homebrew's completions    #
#                              #
################################

if type brew &> /dev/null; then
    HOMEBREW_PREFIX="$(brew --prefix)"

    for COMPLETION in "${HOMEBREW_PREFIX}/etc/bash_completion.d/"*; do
        [[ -r "${COMPLETION}" ]] && source "${COMPLETION}"
    done
fi

#################
#               #
#    Aliases    #
#               #
#################

# List current directory with details.
alias l='ls -FhAls'

# Search history.
alias h="history | grep"

# Paste shortcut.
alias p="pbpaste"

# Edit Bash configuration files.
alias erc='nvim -O ~/.bash_profile ~/.bashrc'

# Source Bash configuration files.
alias src='source ~/.bash_profile'

# Show path in readable format.
alias path='tr : "\n" <<< "$PATH"'

# Allows alias checking in watch commands.
alias watch='\watch '

# Makes Neovim open multiple files in different buffers, all immediately
# visible, in the same tab.
alias v='\nvim -O'
alias vi='\nvim -O'
alias vim='\nvim -O'
alias nvim='\nvim -O'

# Ask before destructive actions.
alias cp='cp -i'
alias mv='mv -i'

# Current datetime in a machine-readable format.
alias dt="date '+%Y-%m-%dT%H:%M:%S'"

# Always ignore the .git directory.
alias tree='\tree -alF -I .git --gitignore'
alias treea='\tree -alF -I .git'

# Include headers and automatically follows redirects.
alias curl='\curl -iL'

alias py='python3'
alias py3='python3'
alias python='python3'

# Normalize `open` across Linux, macOS, and Windows.
# This keeps interactive `open` calls cross-platform.
if [ "$(uname -s)" != "Darwin" ]; then
    if grep -q Microsoft /proc/version; then
        # Ubuntu on Windows using the Linux subsystem
        alias open='explorer.exe'
    else
        alias open='xdg-open'
    fi
fi

#####################################
#                                   #
#    git aliases and completions    #
#                                   #
#####################################

if [ -f /usr/share/bash-completion/completions/git ]; then
    source /usr/share/bash-completion/completions/git
fi

alias g='git'
__git_complete g git

alias gnuke='g nuke'

alias ga='g a'
alias gan='g an'
alias gaa='g aa'
alias gana='g ana'
alias gapa='g apa'
__git_complete ga git_add
__git_complete gan git_add
__git_complete gaa git_add
__git_complete gana git_add
__git_complete gapa git_add

alias gb='g b'
alias gbc='g bc'
alias gbr='g br'
alias gbn='g bn'
alias gbd='g bd'
alias gbdd='g bdd'
alias gbs='g bs'
__git_complete gb git_branch
__git_complete gbn git_checkout
__git_complete gbd git_branch
# __git_complete gbdd git_branch

alias gc='g c'
alias gca='g ca'
alias gcm='g cm'
alias gcn='g cn'
alias gcam='g cam'
alias gcan='g can'
alias gcmn='g cmn'
alias gcamn='g camn'
alias gcw='g cw'
__git_complete gc git_commit
__git_complete gca git_commit
__git_complete gcm git_commit
__git_complete gcn git_commit
__git_complete gcam git_commit
__git_complete gcan git_commit
__git_complete gcmn git_commit
__git_complete gcamn git_commit
__git_complete gcw git_commit

alias gcl='g cl'
__git_complete gcl git_clean

alias gd='g d'
alias gdf='g df'
alias gdc='g dc'
alias gdcf='g dcf'
alias gdm='g dm'
alias gdmf='g dmf'
alias gdom='g dom'
alias gdomf='g domf'
__git_complete gd git_diff
__git_complete gdf git_diff
__git_complete gdc git_diff
__git_complete gdcf git_diff
__git_complete gdm git_diff
__git_complete gdmf git_diff
__git_complete gdom git_diff
__git_complete gdomf git_diff

alias gf='g f'
__git_complete gf git_fetch

alias gl='g l'
alias gll='g ll'
alias glp='g lp'
__git_complete gl git_log
__git_complete gll git_log
__git_complete glp git_log

alias gm='g m'
alias gmm='g mm'
alias gmom='g mom'
alias gmc='g mc'
alias gma='g ma'
__git_complete gm git_merge

alias go='g o'
alias gom='g om'
alias gof='g of'
__git_complete go git_checkout
__git_complete gof git_checkout

alias gpl='g pl'
alias gplst='g plst'
__git_complete gpl git_pull
__git_complete gplst git_pull

alias gps='g ps'
alias gpsf='g psf'
alias gpsst='g psst'
__git_complete gps git_push
__git_complete gpsf git_push
__git_complete gpsst git_push

alias grb='g rb'
alias grbm='g rbm'
alias grbom='g rbom'
alias grbi='g rbi'
alias grbim='g rbim'
alias grbiom='g rbiom'
alias grbicm='g rbicm'
alias grbc='g rbc'
alias grba='g rba'
__git_complete grb git_rebase
__git_complete grbi git_rebase

alias grs='g rs'
alias grsh='g rsh'
alias grso='g rso'
alias grsho='g rsho'
alias grsm='g rsm'
alias grshm='g rshm'
alias grsu='g rsu'
alias grshu='g rshu'
__git_complete grs git_reset
__git_complete grsh git_reset
__git_complete grso git_reset
__git_complete grsho git_reset
__git_complete grsm git_reset
__git_complete grshm git_reset
__git_complete grsu git_reset
__git_complete grshu git_reset

alias gsh='g sh'
alias gshf='g shf'
__git_complete gsh git_show
__git_complete gshf git_show

alias gst='g st'
__git_complete gst git_status

alias gt='g t'
__git_complete gt git_ls_tree

alias gw='g w'
alias gwa='g wa'
alias gwl='g wl'
alias gwp='g wp'
__git_complete gw git_worktree
__git_complete gwa git_worktree

alias gy='g y'
__git_complete gy git_cherry_pick

##################
#                #
#    Projects    #
#                #
##################

# Run a default `jpenv-bin` command, even when the project has one with the
# same name.
alias jd='j --default'

# The completion lives in `bash_imports/j.bash`, so the profile and project
# rules stay in `bin/j`.
if [ -f ~/devel/dotfiles/bash_imports/j.bash ]; then
    source ~/devel/dotfiles/bash_imports/j.bash
fi

# Print the projects under a root directory, one relative path per line. A
# directory is a project when it holds a `.git` entry. The scan does not
# descend into a project. The scan does not descend into a link, because a link
# to an ancestor would make the descent run forever. The scan skips hidden
# directories, because `*` does not match a leading dot.
_x_list_projects() {
    local root="$1"
    local dir="$2"
    local entry

    for entry in "$dir"/*/; do
        [ -d "$entry" ] || continue

        if [ -e "${entry}.git" ]; then
            local relative="${entry#"$root"/}"
            echo "${relative%/}"
        elif [ -L "${entry%/}" ]; then
            continue
        else
            _x_list_projects "$root" "${entry%/}"
        fi
    done
}

# Navigate to a project in ~/devel with TUI selection.
x() {
    local project
    project=$(
        {
            echo "Projects Root"
            _x_list_projects "$HOME/devel" "$HOME/devel" | sort
        } | fzf --prompt="Select project: " --height=40% --reverse --query="$*"
    ) || return $?

    if [ "$project" = "Projects Root" ] || [ -z "$project" ]; then
        cd "$HOME/devel"
    else
        cd "$HOME/devel/$project"
    fi
}

################
#              #
#    Docker    #
#              #
################

# Docker aliases.
alias d='docker'
alias dps="docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'"
alias dpsa="docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'"
alias drm="docker rm -f"
alias drma='docker rm -f $(docker ps -aq)'
alias dpause='docker pause $(docker ps -aq)'
alias dunpause='docker unpause $(docker ps -aq)'

# Docker Compose aliases.
alias dc='docker compose'
alias dcps="docker compose ps \
    --format 'table {{.Name}}\t{{.Service}}\t{{.Status}}\t{{.Ports}}'"
alias dcpsa="docker compose ps -a \
    --format 'table {{.Name}}\t{{.Service}}\t{{.Status}}\t{{.Ports}}'"
alias dcls="docker compose ls"
