import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, promises as fs } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import * as tar from "tar";
import type { PluginEnvironmentSyncInParams, PluginEnvironmentSyncResult } from "@paperclipai/plugin-sdk";
import { CreateosClient, identifier } from "./client.js";
import { execute, shellQuote } from "./execute.js";

const ROOT = "/paperclip-workspace";

export function assertRemotePath(value: string): void {
  if (!path.posix.isAbsolute(value) || value.includes("\0") || value.split("/").includes("..")) {
    throw new Error("CreateOS transfer requires a confined absolute sandbox path.");
  }
  const normalized = path.posix.normalize(value);
  if (normalized !== ROOT && !normalized.startsWith(`${ROOT}/`)) throw new Error("CreateOS transfer path escapes the workspace.");
}

function remoteGuard(candidate: string): string {
  assertRemotePath(candidate);
  // Re-check symlinks inside the sandbox immediately before use. A missing
  // canonicalizer fails the command rather than weakening containment.
  return `root=$(realpath -- ${shellQuote(ROOT)}) && test "$root" = ${shellQuote(ROOT)} && ` +
    `resolved=$(realpath -m -- ${shellQuote(candidate)}) && ` +
    `case "$resolved" in "$root"|"$root"/*) ;; *) exit 1 ;; esac`;
}

// Case and Unicode folding as in tar's path reservations, so names that a
// case-insensitive host file system merges compare equal.
const fold = (value: string) => value.normalize("NFD").toLocaleLowerCase("en").toLocaleUpperCase("en");

// Each link is checked on its own, never by resolving it through other links:
// links from an earlier sync can already be on the host. A symlink target may
// only climb with leading ".." parts, no higher than the link's directory, and
// then descend. Every symlink then resolves inside the root, also through
// other symlinks. tar 8 also refuses a ".." after a named part.
export async function validateArchive(file: string): Promise<number> {
  let invalid = false;
  let bytes = 0;
  let files = 0;
  const entries = new Set<string>();
  const symlinks = new Set<string>();
  const regular = new Set<string>();
  const parts = (value: string) => value.replace(/^\.\//, "").replace(/\/$/, "").split("/");
  // tar removes Windows roots (`c:`, `//host/share/`) on every platform, which
  // would change the depth of a path.
  const unsafe = (value: string) => path.win32.parse(value).root !== "" || value.includes("\\") || value.includes("\0");
  await tar.t({ file, strict: true, onEntry(entry) {
    bytes += entry.size;
    if (bytes > 10 * 1024 ** 3) invalid = true;
    if (!["File", "OldFile", "Directory", "SymbolicLink", "Link"].includes(entry.type)) invalid = true;
    if (entry.type === "Directory" && (entry.path === "./" || entry.path === ".")) return;
    const name = parts(entry.path);
    if (unsafe(entry.path) || name.some((part) => part === "" || part === "." || part === "..")) { invalid = true; return; }
    // A symlink must be the only entry at its path, so that no file entry or
    // hard link reaches the symlink.
    const key = fold(name.join("/"));
    if (symlinks.has(key) || (entry.type === "SymbolicLink" && entries.has(key))) invalid = true;
    entries.add(key);
    if (entry.type === "File" || entry.type === "OldFile") { files++; regular.add(name.join("/")); }
    if (entry.type !== "SymbolicLink" && entry.type !== "Link") return;
    if (!entry.linkpath || unsafe(entry.linkpath)) { invalid = true; return; }
    if (entry.type === "Link") {
      // Only an earlier file entry. A path that the archive does not hold can
      // be a symlink from an earlier sync.
      if (!regular.has(parts(entry.linkpath).join("/"))) invalid = true;
      return;
    }
    symlinks.add(key);
    const steps = entry.linkpath.split("/").filter((part) => part !== "" && part !== ".");
    const climb = steps.findIndex((part) => part !== "..");
    const ups = climb === -1 ? steps.length : climb;
    if (ups > name.length - 1 || steps.slice(ups).includes("..")) invalid = true;
  } });
  if (invalid) throw new Error("CreateOS archive contains unsafe entries or exceeds the extraction limit.");
  return files;
}

function excluded(name: string, patterns: string[]): boolean {
  name = name.replace(/^\.\//, "").replace(/\/$/, "");
  return patterns.some((pattern) => [pattern, `${pattern}/**`, `**/${pattern}`, `**/${pattern}/**`]
    .some((glob) => path.matchesGlob(name, glob)));
}

export async function syncFiles(
  client: CreateosClient,
  params: PluginEnvironmentSyncInParams,
  direction: "in" | "out",
  signal: AbortSignal,
): Promise<PluginEnvironmentSyncResult> {
  const id = identifier(params.lease.providerLeaseId);
  const operations: PluginEnvironmentSyncResult["operations"] = [];
  const run = async (command: string, cwd = ROOT, timeoutMs?: number) => {
    assertRemotePath(cwd);
    const result = await execute(client, { ...params, command: "/bin/bash", args: ["-c", command], cwd },
      timeoutMs == null ? signal : AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]));
    if (result.timedOut || result.exitCode !== 0) throw new Error("CreateOS transfer command failed.");
  };
  const upload = async (local: string, remote: string) => {
    const source = createReadStream(local);
    try {
      const init: RequestInit & { duplex: "half" } = {
        method: "PUT", body: Readable.toWeb(source) as ReadableStream<Uint8Array>,
        duplex: "half", headers: { "Content-Type": "application/octet-stream" }, signal,
      };
      const response = await client.request(`/sandboxes/${id}/files?path=${encodeURIComponent(remote)}`, init);
      await response.body?.cancel();
    } finally { source.destroy(); }
  };
  const download = async (remote: string, local: string, mode = 0o600) => {
    const response = await client.request(`/sandboxes/${id}/files?path=${encodeURIComponent(remote)}`, { signal });
    if (!response.body) throw new Error("CreateOS file download has no body.");
    await pipeline(response.body, createWriteStream(local, { flags: "wx", mode }), { signal });
  };

  // Validate every mapping before beginning side effects. Host paths are
  // orchestrator-authored and checked by its source/target-root guard.
  for (const operation of params.operations) {
    for (const mapping of operation.files) {
      if (!["file", "directory"].includes(mapping.kind)) throw new Error("Unsupported CreateOS transfer kind.");
      if (!path.isAbsolute(direction === "in" ? mapping.sourcePath : mapping.targetPath)) throw new Error("CreateOS transfer requires an absolute host path.");
      if (mapping.mode != null && (!Number.isInteger(mapping.mode) || mapping.mode < 0 || mapping.mode > 0o777)) throw new Error("Invalid CreateOS file mode.");
      assertRemotePath(direction === "in" ? mapping.targetPath : mapping.sourcePath);
    }
    for (const command of operation.postUploadCommands ?? []) {
      assertRemotePath(command.cwd ?? ROOT);
      if (command.timeoutMs != null && (!Number.isInteger(command.timeoutMs) || command.timeoutMs < 1 || command.timeoutMs > 86_400_000)) throw new Error("Invalid CreateOS transfer timeout.");
    }
    if (direction === "out" && operation.postUploadCommands?.length) throw new Error("Outbound CreateOS transfers cannot run post-upload commands.");
  }

  for (const operation of params.operations) {
    let bytesTransferred = 0;
    let filesTransferred = 0;
    for (const mapping of operation.files) {
      signal.throwIfAborted();
      const local = direction === "in" ? mapping.sourcePath : mapping.targetPath;
      const remote = direction === "in" ? mapping.targetPath : mapping.sourcePath;
      const scratch = `/tmp/paperclip-createos-transfer-${randomUUID()}`;
      // Outbound temporary files are on the target filesystem for atomic rename.
      const parent = direction === "out" ? path.dirname(local) : os.tmpdir();
      await fs.mkdir(parent, { recursive: true });
      const temp = await fs.mkdtemp(path.join(parent, ".paperclip-createos-"));
      const transferFile = path.join(temp, "data");
      try {
        if (direction === "in") {
          let source = local;
          if (mapping.kind === "directory") {
            await tar.c({ file: transferFile, cwd: local, follow: mapping.followSymlinks === true,
              filter: (name) => !excluded(name, mapping.exclude ?? []) }, ["."]);
            source = transferFile;
          }
          await upload(source, scratch);
          const mode = mapping.mode ?? (mapping.kind === "file" ? (await fs.stat(source)).mode & 0o777 : 0o755);
          await run(mapping.kind === "file"
            ? `${remoteGuard(remote)} && mkdir -p -- "$(dirname -- "$resolved")" && chmod ${mode.toString(8)} -- ${shellQuote(scratch)} && mv -f -- ${shellQuote(scratch)} "$resolved"`
            : `${remoteGuard(remote)} && mkdir -p -- "$resolved" && tar -xf ${shellQuote(scratch)} -C "$resolved" && chmod ${mode.toString(8)} -- "$resolved"`);
          filesTransferred += mapping.kind === "file" ? 1 : await countArchiveFiles(source);
          bytesTransferred += (await fs.stat(source)).size;
        } else {
          const excludeArgs = (mapping.exclude ?? []).map((pattern) => `--exclude=${shellQuote(pattern)}`).join(" ");
          await run(mapping.kind === "file"
            ? `${remoteGuard(remote)} && test -f "$resolved" && cp -- "$resolved" ${shellQuote(scratch)}`
            : `${remoteGuard(remote)} && test -d "$resolved" && tar ${mapping.followSymlinks ? "-h " : ""}${excludeArgs} -cf ${shellQuote(scratch)} -C "$resolved" .`);
          await download(scratch, transferFile, mapping.mode ?? 0o600);
          bytesTransferred += (await fs.stat(transferFile)).size;
          if (mapping.kind === "file") {
            // Apply exact requested mode before promotion, including under a
            // restrictive umask. Never expose secret bytes at the final path first.
            await fs.chmod(transferFile, mapping.mode ?? 0o600);
            await fs.rename(transferFile, local);
            filesTransferred++;
          } else {
            filesTransferred += await validateArchive(transferFile);
            await fs.mkdir(local, { recursive: true, mode: mapping.mode ?? 0o700 });
            if ((await fs.lstat(local)).isSymbolicLink()) throw new Error("CreateOS archive destination cannot be a symlink.");
            // Validate all archive entries first. tar also refuses traversal
            // through existing symlink parents, but that refusal can come after
            // other entries of the archive have landed.
            await tar.x({ file: transferFile, cwd: local, strict: true, preservePaths: false });
            if (mapping.mode != null) await fs.chmod(local, mapping.mode);
          }
        }
      } finally {
        await fs.rm(temp, { recursive: true, force: true });
        await client.json(`/sandboxes/${id}/exec`, "POST", { cmd: "/bin/rm", args: ["-f", "--", scratch] }).catch(() => undefined);
      }
    }
    for (const command of operation.postUploadCommands ?? []) {
      await run(remoteGuard(command.cwd ?? ROOT));
      await run(command.command, command.cwd ?? ROOT, command.timeoutMs);
    }
    operations.push({ operationId: operation.operationId, filesTransferred, bytesTransferred });
  }
  return { operations };
}

async function countArchiveFiles(file: string): Promise<number> {
  let count = 0;
  await tar.t({ file, onEntry(entry) { if (entry.type === "File" || entry.type === "OldFile") count++; } });
  return count;
}
