import type { RangePatch } from "@collabpad/shared";

// Create a single replace-range patch from old -> next
export function computeRangePatch(oldText: string, newText: string): RangePatch {
  if (oldText === newText) return { start: 0, end: 0, text: "" };

  let start = 0;
  while (start < oldText.length && start < newText.length && oldText[start] === newText[start]) {
    start++;
  }

  let oldEnd = oldText.length;
  let newEnd = newText.length;
  while (oldEnd > start && newEnd > start && oldText[oldEnd - 1] === newText[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }

  return { start, end: oldEnd, text: newText.slice(start, newEnd) };
}
