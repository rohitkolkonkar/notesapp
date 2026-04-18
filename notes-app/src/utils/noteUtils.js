export function stripHtml(html) {
  if (!html || typeof html !== "string") return "";
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseTagInput(raw) {
  return raw
    .split(/[,]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/**
 * Keeps TipTap task list HTML consistent: checked state is stored on the <li> as
 * data-checked="true" (not only on <input>), so read-only rendering survives React
 * re-renders and innerHTML updates.
 */
export function syncTaskListDataChecked(html) {
  if (!html || typeof html !== "string") return "";
  if (typeof document === "undefined") return html;
  try {
    const wrapper = document.createElement("div");
    wrapper.innerHTML = html;
    wrapper.querySelectorAll('li[data-type="taskItem"]').forEach((li) => {
      const input = li.querySelector('input[type="checkbox"]');
      const dataChecked = li.getAttribute("data-checked");
      const fromLiAttr = dataChecked === "true" || dataChecked === "";
      const fromInput =
        input &&
        (input.hasAttribute("checked") ||
          input.getAttribute("checked") === "" ||
          input.getAttribute("checked") === "checked" ||
          input.checked);
      if (fromLiAttr || fromInput) {
        li.setAttribute("data-checked", "true");
        if (input) {
          input.setAttribute("checked", "checked");
          input.checked = true;
        }
      } else {
        li.removeAttribute("data-checked");
        if (input) {
          input.removeAttribute("checked");
          input.checked = false;
        }
      }
    });
    return wrapper.innerHTML;
  } catch {
    return html;
  }
}
