return {
    "nvim-telescope/telescope.nvim",
    dependencies = {
        "nvim-lua/plenary.nvim",
        "nvim-telescope/telescope-ui-select.nvim",
        "nvim-tree/nvim-web-devicons",
        "folke/todo-comments.nvim",
        "nvim-tree/nvim-tree.lua",
        -- This is needed for performance improvements in how Telescope sorts
        -- entries.
        { "nvim-telescope/telescope-fzf-native.nvim", build = "make" },
    },
    config = function()
        local K = vim.keymap.set
        local os_sep = require("plenary.path").path.sep

        local telescope = require("telescope")
        local builtins = require("telescope.builtin")
        local actions = require("telescope.actions")
        local action_state = require("telescope.actions.state")
        local themes = require("telescope.themes")

        local tree_api = require("nvim-tree.api")

        local default_mappings = {
            ["<C-k>"] = actions.move_selection_previous,
            ["<C-j>"] = actions.move_selection_next,
            ["<C-q>"] = actions.smart_send_to_qflist + actions.open_qflist,
            ["<C-w>"] = actions.smart_add_to_qflist + actions.open_qflist,
            ["<C-o>"] = actions.cycle_history_prev,
            ["<C-p>"] = actions.cycle_history_next,
            ["<C-d>"] = actions.preview_scrolling_down,
            ["<C-f>"] = actions.preview_scrolling_up,
            ["<C-x>"] = actions.file_split,
            ["<C-v>"] = actions.file_vsplit,
            ["<C-t>"] = actions.file_tab,
            ["<C-c>"] = actions.close,
        }

        local i_mappings =
            vim.tbl_extend("force", vim.deepcopy(default_mappings), {
                ["<C-S-v>"] = function()
                    vim.api.nvim_feedkeys(
                        vim.api.nvim_replace_termcodes(
                            "<C-r>+",
                            true,
                            false,
                            true
                        ),
                        "n",
                        true
                    )
                end,
            })
        local n_mappings =
            vim.tbl_extend("force", vim.deepcopy(default_mappings), {
                ["<C-S-v>"] = function()
                    vim.cmd("normal! p")
                end,
            })

        -- ripgrep arguments come from `$RIPGREP_CONFIG_PATH`. The `rg`
        -- wrapper in `~/bin` points it at `jpenv-ripgreprc` in the current
        -- project, or at `~/.config/ripgrep/ripgreprc` otherwise.
        telescope.setup({
            -- Used for live_grep and grep_string. The command for find_files
            -- is specified below in the keybindings definitions.
            vimgrep_arguments = { "rg", "--color=never" },

            defaults = {
                path_display = { "smart" },
                preview = { timeout = 1000 },

                history = {
                    path = vim.fn.stdpath("data")
                        .. os_sep
                        .. "telescope_history.sqlite3",
                    limit = 10000,
                },
                cache_picker = {
                    num_pickers = -1,
                    limit_entries = 10000,
                    ignore_empty_prompt = true,
                },

                extensions = { ["ui-select"] = { themes.get_dropdown({}) } },

                mappings = { n = n_mappings, i = i_mappings },
            },
        })
        telescope.load_extension("fzf")
        telescope.load_extension("ui-select")

        --
        -- Files.
        --
        K("n", "<leader>ff", function()
            local find_command = { "rg", "--files", "--color=never" }
            find_command = vim.list_extend(
                find_command,
                BuildSearchIgnoredFilesAdditionalArgs()
            )
            builtins.find_files({
                find_command = find_command,
            })
        end, { desc = "Find files in current directory" })

        K("n", "<leader>fb", builtins.buffers, { desc = "Find buffers" })

        K("n", "<leader>fo", builtins.oldfiles, { desc = "Find old files" })

        --
        -- Strings.
        --
        K("n", "<leader>fa", function()
            builtins.live_grep(TelescopeLiveGrepArgs())
        end, { desc = "Find in current directory" })

        K("n", "<leader>fza", function()
            builtins.live_grep(TelescopeLiveGrepArgs({ fuzzy = true }))
        end, { desc = "Fuzzy find in current directory" })

        K("n", "<leader>fca", function()
            builtins.grep_string(TelescopeGrepStringArgs())
        end, { desc = "Find string in current directory" })

        K("n", "<leader>fp", function()
            if vim.bo.filetype ~= "NvimTree" then
                vim.notify("This command only works in NvimTree.")
                return
            end

            local node = tree_api.tree.get_node_under_cursor()
            if node.type ~= "directory" then
                vim.notify("This command only works on directories.")
                return
            end

            builtins.live_grep(TelescopeLiveGrepArgs({
                live_grep_args = { search_dirs = { node.absolute_path } },
            }))
        end, { desc = "Find in current path" })

        K("n", "<leader>fzp", function()
            if vim.bo.filetype ~= "NvimTree" then
                vim.notify("This command only works in NvimTree.")
                return
            end

            local node = tree_api.tree.get_node_under_cursor()
            if node.type ~= "directory" then
                vim.notify("This command only works on directories.")
                return
            end

            builtins.live_grep(TelescopeLiveGrepArgs({
                fuzzy = true,
                live_grep_args = { search_dirs = { node.absolute_path } },
            }))
        end, { desc = "Fuzzy find in current path" })

        --
        -- Vim.
        --
        K(
            "n",
            "<leader>fh",
            builtins.help_tags,
            { desc = "Find Neovim help tags" }
        )
        K("n", "<leader>fm", builtins.commands, { desc = "Find commands" })
        K(
            "n",
            "<leader>fu",
            builtins.command_history,
            { desc = "Find old commands" }
        )
        K(
            "n",
            "<leader>fi",
            builtins.search_history,
            { desc = "Find old searches" }
        )
        K(
            "n",
            "<leader>fe",
            builtins.highlights,
            { desc = "Find color highlight classes" }
        )

        --
        -- Git.
        --
        K("n", "<leader>fg", function()
            local status_output = vim.fn.systemlist({
                "git",
                "status",
                "--porcelain",
            })
            if vim.v.shell_error ~= 0 then
                builtins.git_status()
                return
            end

            for _, line in ipairs(status_output) do
                if line ~= "" then
                    builtins.git_status()
                    return
                end
            end

            local toplevel_list = vim.fn.systemlist({
                "git",
                "rev-parse",
                "--show-toplevel",
            })
            local toplevel = toplevel_list[1]
            if
                vim.v.shell_error ~= 0
                or toplevel == nil
                or toplevel == ""
            then
                builtins.git_status()
                return
            end

            vim.fn.system({ "git", "rev-parse", "--verify", "HEAD" })
            if vim.v.shell_error ~= 0 then
                builtins.git_status()
                return
            end

            builtins.find_files({
                cwd = toplevel,
                find_command = {
                    "git",
                    "show",
                    "--pretty=format:",
                    "--name-only",
                    "HEAD",
                },
                prompt_title = "Files changed in latest commit",
            })
        end, { desc = "Find git modified files" })
        K(
            "n",
            "<leader>fr",
            builtins.git_bcommits,
            { desc = "Find changes on this file" }
        )

        vim.api.nvim_exec_autocmds(
            "User",
            { pattern = "JpmelosTelescopeLoaded" }
        )
    end,
}
