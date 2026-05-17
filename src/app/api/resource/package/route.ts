import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import archiver from "archiver";

export const runtime = "nodejs";

interface Payload {
  backendUrl: string;
  apiSecret: string;
  serverId: string;
  serverName: string;
  telemetryInterval?: number;
  streamFps?: number;
  streamQuality?: number;
  streamResolutionScale?: number;
  streamCodec?: "image/webp" | "image/jpeg";
}

const WINDOWS_DEFAULT_RESOURCE = "Z:\\Cfx.re\\resource\\fivem-watch\\fivem-watch";
const LINUX_DEFAULT_RESOURCE = "/opt/fivem-watch/fivem-watch";

function run(cmd: string, args: string[], cwd: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: "pipe", shell: process.platform === "win32" });
    let stderr = "";
    child.stderr.on("data", (d) => {
      stderr += d.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(" ")} failed (${code})\n${stderr}`));
    });
  });
}

function resolveResourcePath() {
  const envPath = process.env.RESOURCE_SOURCE_PATH;
  if (envPath && existsSync(envPath)) return envPath;
  if (process.platform === "win32" && existsSync(WINDOWS_DEFAULT_RESOURCE)) return WINDOWS_DEFAULT_RESOURCE;
  return LINUX_DEFAULT_RESOURCE;
}

function patchWatchConfigJson(content: string, payload: Payload) {
  const parsed = JSON.parse(content) as Record<string, unknown>;
  parsed.backendUrl = payload.backendUrl;
  parsed.apiSecret = payload.apiSecret;
  parsed.serverId = payload.serverId;
  parsed.serverName = payload.serverName;
  if (typeof payload.telemetryInterval === "number") parsed.telemetryInterval = payload.telemetryInterval;
  if (typeof payload.streamFps === "number") parsed.streamFps = payload.streamFps;
  if (typeof payload.streamQuality === "number") parsed.streamQuality = payload.streamQuality;
  if (typeof payload.streamResolutionScale === "number") parsed.streamResolutionScale = payload.streamResolutionScale;
  if (payload.streamCodec === "image/jpeg" || payload.streamCodec === "image/webp") parsed.streamCodec = payload.streamCodec;
  return JSON.stringify(parsed, null, 2);
}

async function createZip(sourceDir: string, outputZip: string) {
  const { createWriteStream } = await import("node:fs");
  await new Promise<void>((resolve, reject) => {
    const output = createWriteStream(outputZip);
    const archive = archiver("zip", { zlib: { level: 9 } });
    output.on("close", () => resolve());
    archive.on("error", reject);
    archive.pipe(output);
    archive.directory(sourceDir, false);
    archive.finalize();
  });
}

async function tryCreateRar(sourceDir: string, outputRar: string): Promise<boolean> {
  const candidates = [
    process.env.RAR_BIN,
    "rar",
    "C:\\Program Files\\WinRAR\\Rar.exe",
    "C:\\Program Files (x86)\\WinRAR\\Rar.exe",
  ].filter(Boolean) as string[];

  for (const bin of candidates) {
    try {
      const cwd = path.dirname(sourceDir);
      const folderName = path.basename(sourceDir);
      await run(bin, ["a", "-ep1", "-r", outputRar, folderName], cwd);
      return true;
    } catch {
      // try next
    }
  }
  return false;
}

export async function POST(req: Request) {
  const payload = (await req.json()) as Payload;
  if (!payload?.backendUrl || !payload?.apiSecret || !payload?.serverId || !payload?.serverName) {
    return Response.json({ error: "Missing required fields" }, { status: 400 });
  }

  const sourcePath = resolveResourcePath();
  if (!existsSync(sourcePath)) {
    return Response.json({ error: `Resource path not found: ${sourcePath}` }, { status: 404 });
  }

  const tmpRoot = path.join(os.tmpdir(), `fivem-watch-pack-${randomUUID()}`);
  const workDir = path.join(tmpRoot, "fivem-watch-src");
  const packageDir = path.join(tmpRoot, "fivem-watch");
  await mkdir(tmpRoot, { recursive: true });

  try {
    await cp(sourcePath, workDir, {
      recursive: true,
      filter: (src) => {
        const name = path.basename(src);
        const rel = path.relative(sourcePath, src);
        if (!rel) return true;
        if (name === "node_modules" || name === ".git" || name === ".next") return false;
        if (rel.startsWith(`dist${path.sep}`) || rel === "dist") return false;
        if (rel.startsWith(`web${path.sep}dist${path.sep}`) || rel === path.join("web", "dist")) return false;
        return true;
      },
    });

    const configPath = path.join(workDir, "public", "watch-config.json");
    const cfg = await readFile(configPath, "utf8");
    await writeFile(configPath, patchWatchConfigJson(cfg, payload), "utf8");

    await run("npm", ["install"], workDir);
    await run("npm", ["run", "build"], workDir);

    await mkdir(packageDir, { recursive: true });
    await cp(path.join(workDir, "fxmanifest.lua"), path.join(packageDir, "fxmanifest.lua"));
    await cp(path.join(workDir, "dist"), path.join(packageDir, "dist"), { recursive: true });
    await cp(path.join(workDir, "web", "dist"), path.join(packageDir, "web", "dist"), { recursive: true });
    await cp(path.join(workDir, "public"), path.join(packageDir, "public"), { recursive: true });
    if (existsSync(path.join(workDir, "README.md"))) {
      await cp(path.join(workDir, "README.md"), path.join(packageDir, "README.md"));
    }

    const baseName = `fivem-watch-resource-${payload.serverId}`;
    const rarPath = path.join(tmpRoot, `${baseName}.rar`);
    const zipPath = path.join(tmpRoot, `${baseName}.zip`);

    let filename = `${baseName}.zip`;
    let filePath = zipPath;
    let contentType = "application/zip";

    const rarCreated = await tryCreateRar(packageDir, rarPath);
    if (rarCreated && existsSync(rarPath)) {
      filename = `${baseName}.rar`;
      filePath = rarPath;
      contentType = "application/vnd.rar";
    } else {
      await createZip(packageDir, zipPath);
    }

    const file = await readFile(filePath);
    return new Response(file, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Packaging failed";
    return Response.json({ error: message }, { status: 500 });
  } finally {
    await rm(tmpRoot, { recursive: true, force: true });
  }
}
