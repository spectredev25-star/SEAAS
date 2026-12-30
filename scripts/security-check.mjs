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
  new RegExp("SUPABASE_" + "SECRET_KEY" + "\\s*[:=]\\s*[^\\s"'#]{8,}", "i"),
  /NEXT_PUBLIC_[A-Z0-9_]*(?:SERVICE|SECRET|PRIVATE|ADMIN)_KEY\s*[:=]/i,
  new RegExp("SUPABASE_" + "SERVICE_ROLE_KEY|SUPABASE_" + "SECRET_KEY", "i"),
];

function containsPrivilegedJwt(source) {
  const tokens = source.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) ?? [];
  return tokens.some((token) => {
    try {
      const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
      return payload.role === "service_role" || payload.role === "supabase_admin";
    } catch {
      return false;
    }
  });
}

async function inspectFile(path, label) {
  let content;
  try {
    content = await readFile(path, "utf8");
  } catch {
    return;
  }
  if (containsPrivilegedJwt(content) || secretPatterns.some((pattern) => pattern.test(content))) {
    failures.push("potential privileged credential material in " + label);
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
