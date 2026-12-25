// =============================================================================
// GROUP NAME
// =============================================================================
// Renames a group in place.

import { edit, getLayout } from "../state.js";
import { t } from "../text.js";
import { el } from "./dom.js";
import { groupView } from "./surface.js";
import { groupName } from "./tile-icon.js";


// GROUP RENAMER
// Swaps a group's name for a text box; Enter or leaving it saves, and Escape
// puts the old name back.
export function renameGroup(key) {
  const { name } = groupView(key);
  if (name.hidden) return;
  const group = getLayout().groups.find((g) => g.key === key);
  const old = group.name;
  let done = false;
  // Puts the name back, saving what was typed when `keep` is set.
  const finish = (keep, refocus) => {
    if (done) return;
    done = true;
    const text = input.value.trim().slice(0, 200);
    input.remove();
    name.hidden = false;
    if (keep && text !== old) edit((layout) => (layout.groups.find((g) => g.key === key).name = text));
    if (refocus) name.focus({ preventScroll: true });
  };
  const input = el("input", {
    type: "text", value: old, "aria-label": t("groupName"), placeholder: groupName(group) || t("nameGroup"), spellcheck: "false",
    onblur: () => finish(true, false),
    onkeydown: (event) => {
      event.stopPropagation();
      if (event.key !== "Enter" && event.key !== "Escape") return;
      // The name takes the focus back and would be pressed by the same Enter.
      event.preventDefault();
      finish(event.key === "Enter", true);
    },
  });
  name.hidden = true;
  name.after(input);
  input.focus();
  input.select();
}
