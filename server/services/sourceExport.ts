import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type SourceExportMode = "full" | "code-only";

export type SourceExportResult = {
  filePath: string;
  fileName: string;
  sizeBytes: number;
  builtAt: string;
};

const CACHE_TTL_MS = 10 * 60 * 1000;
const PROJECT_ROOT = path.resolve(import.meta.dirname, "../..");

const cache: Partial<Record<SourceExportMode, { result: SourceExportResult; expiresAt: number }>> = {};
const inFlight: Partial<Record<SourceExportMode, Promise<SourceExportResult>>> = {};

// Fixed Python ZIP builder run via execFile with shell: false and zero user-controlled code.
// Strictly allowlists application folders/files, refuses symlinks and out-of-root paths,
// and strips all secret files (.env*, private keys, local DBs, logs, node_modules, dist, .git).
const PYTHON_ZIP_SCRIPT = `
import os, sys, zipfile

root = os.path.realpath(sys.argv[1])
out_zip = os.path.realpath(sys.argv[2])
mode = sys.argv[3]

ALLOWED_ROOT_FILES = {
    "package.json",
    "tsconfig.json",
    "vite.config.ts",
    "components.json",
    "server.ts",
    "index.html",
    "metadata.json",
    ".env.example",
    ".gitignore",
    "CODE_ARCHITECTURE_GUIDE.md",
    "TEAMILY_MANIFEST.json",
    "TEAMILY_UPDATE_GUIDE.md",
    "firebase-applet-config.json",
}

ALLOWED_DIRS = [
    "client",
    "server",
    "shared",
    "src/db",
    "src/lib",
    "drizzle",
]
if mode == "full":
    ALLOWED_DIRS.extend(["documents", "public"])

SKIP_DIR_NAMES = {
    "node_modules",
    "dist",
    ".git",
    ".aistudio",
    ".next",
    "__pycache__",
    "tmp",
}

SKIP_EXTS = {
    ".pem", ".key", ".p12", ".pfx", ".secret",
    ".sqlite", ".sqlite3", ".db", ".log", ".zip", ".tar", ".gz",
}

BINARY_EXTS_SKIP_CODE_ONLY = {
    ".jpg", ".jpeg", ".png", ".webp", ".gif", ".ico", ".mp4", ".mov", ".pdf",
}

def is_forbidden_name(name):
    low = name.lower()
    if low == ".env.example":
        return False
    if low == ".env" or low.startswith(".env."):
        return True
    if "firebase-adminsdk" in low or "service-account" in low or low == "credentials.json":
        return True
    _, ext = os.path.splitext(low)
    if ext in SKIP_EXTS:
        return True
    if mode == "code-only" and ext in BINARY_EXTS_SKIP_CODE_ONLY:
        return True
    return False

os.makedirs(os.path.dirname(out_zip), exist_ok=True)
tmp_zip = out_zip + ".tmp"
prefix = root + os.sep

count = 0
with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for fname in sorted(ALLOWED_ROOT_FILES):
        full = os.path.join(root, fname)
        if not os.path.isfile(full) or os.path.islink(full):
            continue
        real = os.path.realpath(full)
        if not real.startswith(prefix):
            continue
        zf.write(real, arcname=os.path.join("global-consumer-coin", fname))
        count += 1

    for rel_dir in ALLOWED_DIRS:
        base_dir = os.path.join(root, rel_dir)
        if not os.path.isdir(base_dir) or os.path.islink(base_dir):
            continue
        for cur_root, dirs, files in os.walk(base_dir, followlinks=False):
            dirs[:] = sorted([d for d in dirs if d not in SKIP_DIR_NAMES and not os.path.islink(os.path.join(cur_root, d))])
            if mode == "code-only":
                dirs[:] = [d for d in dirs if not (rel_dir == "client" and d == "public")]
            for f in sorted(files):
                if is_forbidden_name(f):
                    continue
                full = os.path.join(cur_root, f)
                if os.path.islink(full) or not os.path.isfile(full):
                    continue
                real = os.path.realpath(full)
                if not real.startswith(prefix):
                    continue
                arc_rel = os.path.relpath(real, root)
                zf.write(real, arcname=os.path.join("global-consumer-coin", arc_rel))
                count += 1

os.replace(tmp_zip, out_zip)
print(count)
`;

export async function buildSourceZip(mode: SourceExportMode): Promise<SourceExportResult> {
  const safeMode: SourceExportMode = mode === "code-only" ? "code-only" : "full";
  const now = Date.now();
  const cached = cache[safeMode];
  if (cached && cached.expiresAt > now && fs.existsSync(cached.result.filePath)) {
    return cached.result;
  }

  const running = inFlight[safeMode];
  if (running) return running;

  const task = (async (): Promise<SourceExportResult> => {
    const fileName =
      safeMode === "code-only"
        ? "global-consumer-coin-code-only.zip"
        : "global-consumer-coin-complete-app.zip";
    const outPath = path.join(os.tmpdir(), fileName);

    await execFileAsync("python3", ["-c", PYTHON_ZIP_SCRIPT, PROJECT_ROOT, outPath, safeMode], {
      shell: false,
      timeout: 60_000,
      maxBuffer: 1024 * 1024,
    });

    const stat = await fs.promises.stat(outPath);
    const result: SourceExportResult = {
      filePath: outPath,
      fileName,
      sizeBytes: stat.size,
      builtAt: new Date().toISOString(),
    };
    cache[safeMode] = { result, expiresAt: Date.now() + CACHE_TTL_MS };
    return result;
  })();

  inFlight[safeMode] = task;
  try {
    return await task;
  } finally {
    delete inFlight[safeMode];
  }
}
