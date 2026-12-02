import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "__tests__" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe("V16 frontend hygiene (Task 78.10)", () => {
  it("contains no assignee_id or assignee: property in lib, components, hooks, or app", () => {
    const dirs = ["lib", "components", "hooks", "app"].map((d) =>
      path.join(WEB_ROOT, d)
    );
    const hits: string[] = [];

    for (const dir of dirs) {
      for (const file of walkFiles(dir)) {
        const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
        lines.forEach((line, idx) => {
          const trimmed = line.trim();
          if (
            trimmed.startsWith("//") ||
            trimmed.startsWith("/*") ||
            trimmed.startsWith("*")
          ) {
            return;
          }
          if (/\bassignee_id\b/.test(line) || /\bassignee\s*:/.test(line)) {
            hits.push(`${path.relative(WEB_ROOT, file)}:${idx + 1}: ${trimmed}`);
          }
        });
      }
    }

    expect(hits).toEqual([]);
  });

  it("keeps AssigneeMultiSelect and AssigneeAvatarStack in separate single-component files", () => {
    const multi = fs.readFileSync(
      path.join(WEB_ROOT, "components", "cards", "AssigneeMultiSelect.tsx"),
      "utf8"
    );
    const stack = fs.readFileSync(
      path.join(WEB_ROOT, "components", "cards", "AssigneeAvatarStack.tsx"),
      "utf8"
    );
    expect(multi.match(/export function /g)).toHaveLength(1);
    expect(multi).toContain("export function AssigneeMultiSelect");
    expect(stack.match(/export function /g)).toHaveLength(1);
    expect(stack).toContain("export function AssigneeAvatarStack");
  });

  it("passes scripts/check_file_size.py over web/", () => {
    const venvPython = path.join(REPO_ROOT, "app", "venv", "Scripts", "python.exe");
    const pythonBin = fs.existsSync(venvPython) ? venvPython : "python";
    const output = execFileSync(
      pythonBin,
      [path.join(REPO_ROOT, "scripts", "check_file_size.py"), "web"],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );
    expect(output).toContain("OK");
  }, 15000);
});
