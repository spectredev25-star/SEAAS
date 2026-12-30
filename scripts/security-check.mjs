import { readdir, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join, relative } from "node:path";

const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);

const failures = [];
const forbiddenEnvPath = /(^|\/)\.env(?:\..*)?$/;
for (const path of tracked) {
  if (forbiddenEnvPath.test(path) && path !== ".env.example") {
    failures.push(`private environment file is tracked: ${path}`);
  }
}

const requiredIgnoreRules = [".env", ".env.*", "!.env.example"];
const ignore = await readFile(".gitignore", "utf8");
for (const rule of requiredIgnoreRules) {
  if (!ignore.split(/\r?\n/).includes(rule)) failures.push(`missing .gitignore rule: ${rule}`);
}

const secretPatterns = [
  /sb_secret_[A-Za-z0-9_-]{8,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /(?:SUPABASE_)?SERVICE_ROLE_KEY\s*[:=]\s*[^\s"'#]{8,}/i,
  /SUPABASE_SECRET_KEY\s*[:=]\s*[^\s"'#]{8,}/i,
  /NEXT_PUBLIC_[A-Z0-9_]*(?:SERVICE|SECRET|PRIVATE|ADMIN)_KEY\s*[:=]/i,
];

async function inspectFile(path, label) {
  let content;
  try {
    content = await readFile(path, "utf8");
  } catch {
    return;
  }
  for (const pattern of secretPatterns) {
    if (pattern.test(content)) {
      failures.push(`potential privileged credential material in ${label}`);
      break;
    }
  }
}

for (const path of tracked) await inspectFile(path, path);

async function inspectDirectory(root) {
  let entries;
  try { entries = await readdir(root, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) await inspectDirectory(path);
    else if (entry.isFile()) await inspectFile(path, relative(process.cwd(), path));
  }
}
await inspectDirectory(".next/static");

if (failures.length) {
  for (const failure of failures) process.stderr.write(`SECURITY CHECK FAILED: ${failure}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("Security scan passed: no tracked private env files or known privileged-key patterns found.\n");
}
