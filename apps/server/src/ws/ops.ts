import { RangePatch } from "@collabpad/shared";

export function applyPatch(content: string, patch: RangePatch): string {
  const { start, end, text } = patch;
  if (start < 0 || end < start || end > content.length) {
    throw new Error("Invalid patch range");
  }
  return content.slice(0, start) + text + content.slice(end);
}
