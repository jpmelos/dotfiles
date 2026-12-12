return {
    "lewis6991/gitsigns.nvim",
    config = function()
        local K = vim.keymap.set
        local api = vim.api

        local gs = require("gitsigns")

        -- Priorities 1-4 belong to diagnostics in LSP configuration.
        gs.setup({
            attach_to_untracked = true,
            sign_priority = 5,
            preview_config = { border = "rounded" },
        })

        -- The base points to the first parent of HEAD.
        local last_base = "HEAD~1"

        -- Flag is true if signs now show the last commit.
        local last_mode = false

        -- Flag is true while a check runs.
        local busy = false

        -- Store the last clean state. Nil means the state is unknown.
        local last_clean = nil

        -- Set the base from a clean state. Keep manual choice if state is same.
        local function apply_clean_state(clean)
            if clean == last_clean then
                return
            end
            last_clean = clean
            if clean then
                if not last_mode then
                    gs.change_base(last_base, true)
                    last_mode = true
                end
            else
                if last_mode then
                    gs.reset_base(true)
                    last_mode = false
                end
            end
        end

        -- Set the base from a dirty state. Keep manual choice if state is same.
        local function apply_dirty_state()
            apply_clean_state(false)
        end

        -- Check the repository state.
        -- Show the last commit if the repository has no changes.
        local function refresh_last_mode()
            if busy then
                return
            end
            busy = true

            local bufname = api.nvim_buf_get_name(0)
            local start_dir = vim.fn.getcwd()
            if bufname ~= "" then
                local file_dir = vim.fs.dirname(bufname)
                if file_dir and vim.fn.isdirectory(file_dir) == 1 then
                    start_dir = file_dir
                end
            end

            vim.system(
                { "git", "-C", start_dir, "rev-parse", "--show-toplevel" },
                { text = true },
                function(toplevel_out)
                    vim.schedule(function()
                        if toplevel_out.code ~= 0 then
                            busy = false
                            return
                        end
                        local toplevel =
                            toplevel_out.stdout:gsub("%s+$", "")

                        for _, buf in ipairs(api.nvim_list_bufs()) do
                            if api.nvim_buf_is_loaded(buf) then
                                local ok, modified = pcall(function()
                                    return vim.bo[buf].modified
                                end)
                                if ok and modified then
                                    local name =
                                        api.nvim_buf_get_name(buf)
                                    if
                                        name ~= ""
                                        and vim.startswith(
                                            name,
                                            toplevel .. "/"
                                        )
                                    then
                                        busy = false
                                        apply_dirty_state()
                                        return
                                    end
                                end
                            end
                        end

                        vim.system(
                            {
                                "git",
                                "-C",
                                toplevel,
                                "status",
                                "--porcelain",
                            },
                            { text = true },
                            function(status_out)
                                vim.schedule(function()
                                    if status_out.code ~= 0 then
                                        busy = false
                                        return
                                    end
                                    if status_out.stdout:match("%S") then
                                        busy = false
                                        apply_dirty_state()
                                        return
                                    end

                                    vim.system(
                                        {
                                            "git",
                                            "-C",
                                            toplevel,
                                            "rev-parse",
                                            "--verify",
                                            "HEAD~1",
                                        },
                                        { text = true },
                                        function(parent_out)
                                            vim.schedule(function()
                                                busy = false
                                                if parent_out.code == 0 then
                                                    apply_clean_state(true)
                                                else
                                                    apply_dirty_state()
                                                end
                                            end)
                                        end
                                    )
                                end)
                            end
                        )
                    end)
                end
            )
        end

        -- Change the base to the last commit or to the index.
        local function toggle_last_mode()
            if last_mode then
                gs.reset_base(true)
                last_mode = false
            else
                gs.change_base(last_base, true)
                last_mode = true
            end
        end

        -- Navigation.
        K("n", "]g", function()
            gs.nav_hunk("next", { target = "unstaged" })
        end, { desc = "Next hunk" })
        K("n", "[g", function()
            gs.nav_hunk("prev", { target = "unstaged" })
        end, { desc = "Previous hunk" })
        K("n", "]G", function()
            gs.nav_hunk("next", { target = "staged" })
        end, { desc = "Next staged hunk" })
        K("n", "[G", function()
            gs.nav_hunk("prev", { target = "staged" })
        end, { desc = "Previous staged hunk" })

        -- Actions.
        K("n", "<leader>gs", gs.stage_hunk, { desc = "Stage hunk" })
        K("n", "<leader>gr", gs.reset_hunk, { desc = "Reset hunk" })
        K("v", "<leader>gs", function()
            gs.stage_hunk({ vim.fn.line("."), vim.fn.line("v") })
        end, { desc = "Stage hunk" })
        K("v", "<leader>gr", function()
            gs.reset_hunk({ vim.fn.line("."), vim.fn.line("v") })
        end, { desc = "Reset hunk" })

        K("n", "<leader>gS", gs.stage_buffer, { desc = "Stage buffer" })
        K("n", "<leader>gR", gs.reset_buffer, { desc = "Reset buffer" })

        K("n", "<leader>gu", gs.undo_stage_hunk, { desc = "Undo stage hunk" })

        K("n", "<leader>gd", gs.preview_hunk, { desc = "Preview hunk" })

        K("n", "<leader>gB", toggle_last_mode, {
            desc = "Toggle last commit signs",
        })

        K("n", "<leader>gf", function()
            gs.refresh()
            refresh_last_mode()
        end, { desc = "Force-refresh git signs" })

        -- Update the base when buffers change or focus returns.
        local group =
            api.nvim_create_augroup("GitsignsLastCommit", { clear = true })
        api.nvim_create_autocmd(
            {
                "BufEnter",
                "BufWritePost",
                "VimEnter",
                "ShellCmdPost",
            },
            {
                group = group,
                callback = refresh_last_mode,
            }
        )
        api.nvim_create_autocmd("OptionSet", {
            group = group,
            pattern = "modified",
            callback = refresh_last_mode,
        })
        api.nvim_create_autocmd("FocusGained", {
            group = group,
            callback = function()
                gs.refresh()
                refresh_last_mode()
            end,
        })
    end,
}
