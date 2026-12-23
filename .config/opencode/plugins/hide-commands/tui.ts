import { Plugin } from "@opencode/plugin/tui";

const HIDDEN = new Set(["goal", "review"]);

export default Plugin.define({
  id: "jpenv.hide-commands",
  setup(context) {
    const commands = context.data.location.command;
    const list = commands.list;
    commands.list = (location) =>
      list(location)?.filter((command) => !HIDDEN.has(command.name));
    return () => {
      commands.list = list;
    };
  },
});
