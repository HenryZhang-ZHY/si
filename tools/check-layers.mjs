// 分层守卫（DDD + Clean Architecture）：
// domain 只依赖自己（纯规则，不碰框架）；application 只依赖 domain / application，也不碰 nsh / stock-sdk；
// infrastructure 实现端口（可依赖 domain / application）；presentation 只依赖 domain / application / 自己；
// app 是组合根，负责把 infrastructure 接到用例上。
// 用法：node tools/check-layers.mjs
import { readFile, readdir } from "node:fs/promises";
import { extname, join, relative } from "node:path";

const ROOT = process.cwd();
const SRC = join(ROOT, "src");

const ALLOWED = {
  domain: ["domain"],
  application: ["domain", "application"],
  infrastructure: ["domain", "application", "infrastructure"],
  presentation: ["domain", "application", "presentation"],
  app: ["domain", "application", "infrastructure", "presentation", "app"],
};

/** 领域层和应用层必须与框架/基础设施无关。 */
const FORBIDDEN_BY_INNER_LAYER = /^(?:nsh(?:\/.*)?|@\/.*|stock-sdk)$/;

/** 收集一个目录下的源码文件。 */
async function walk(dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, out);
    else if ([".ts", ".tsx"].includes(extname(entry.name)) && !entry.name.endsWith(".test.ts") && !entry.name.endsWith(".test.tsx")) out.push(full);
  }
  return out;
}

/** 一条 import 的说明符。 */
function specifiers(code) {
  const found = [];
  const pattern = /(?:from\s+|import\s*\()\s*["']([^"']+)["']/g;
  let match;
  while ((match = pattern.exec(code)) !== null) found.push(match[1]);
  return found;
}

/** 一个说明符落在哪个层：`src/x/y` 从 process 的相对路径上算。 */
function layerOf(fromFile, spec) {
  if (!spec.startsWith(".")) return null;
  const target = join(fromFile, "..", spec);
  const rel = relative(SRC, target).replace(/\\/g, "/");
  if (rel.startsWith("..")) return { layer: "(outside src)", rel };
  const layer = rel.split("/")[0];
  return { layer, rel };
}

const problems = [];
const files = await walk(SRC);
for (const file of files) {
  const layer = relative(SRC, file).split(/[\\/]/)[0];
  const allowed = ALLOWED[layer];
  if (allowed === undefined) continue;
  const code = await readFile(file, "utf8");
  for (const spec of specifiers(code)) {
    if ((layer === "domain" || layer === "application") && FORBIDDEN_BY_INNER_LAYER.test(spec)) {
      problems.push(`${relative(ROOT, file).replace(/\\/g, "/")} → ${spec} (${layer} 不许依赖框架/外部库)`);
      continue;
    }
    const target = layerOf(file, spec);
    if (target === null) continue;
    if (!allowed.includes(target.layer)) {
      problems.push(`${relative(ROOT, file).replace(/\\/g, "/")} → ${spec} (${layer} 不许依赖 ${target.layer})`);
    }
  }
}

if (problems.length === 0) {
  console.log(`layers ok: ${files.length} 个源文件，依赖方向都对`);
} else {
  console.error(`layers broken: ${problems.length} 处`);
  for (const problem of problems) console.error("  " + problem);
  process.exitCode = 1;
}
