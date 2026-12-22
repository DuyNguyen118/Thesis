/*
 * Kiểm tra import trong src/: dùng alias "@/", trỏ tới file có thật, component UI import qua barrel,
 * và không có import vòng.
 * Chạy: npm test
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");
const src = path.join(root, "src");
const uiDir = path.join(src, "components", "ui");
const rel = (file) => path.relative(root, file).replaceAll("\\", "/");

const sourceFiles = readdirSync(src, { recursive: true })
  .map((file) => path.join(src, file))
  .filter((file) => /\.tsx?$/.test(file) && !file.endsWith(".d.ts"));

/** Mọi `import ... from` và `export ... from` của một file (luôn nằm ở cấp ngoài cùng). */
function importsOf(file) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const found = [];
  for (const node of source.statements) {
    const isImport = ts.isImportDeclaration(node);
    const isReExport = ts.isExportDeclaration(node) && node.moduleSpecifier !== undefined;
    if (!isImport && !isReExport) continue;
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    found.push({ specifier: node.moduleSpecifier.text, line: line + 1, isReExport });
  }
  return found;
}

// Cùng thứ tự thử đuôi file như Vite / TypeScript (moduleResolution "bundler")
const CANDIDATE_SUFFIXES = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

/** File mà import trỏ tới; undefined = thư viện trong node_modules, null = không tìm thấy. */
function resolveLocal(fromFile, specifier) {
  let base;
  if (specifier.startsWith("@/")) base = path.join(src, specifier.slice(2));
  else if (specifier.startsWith(".")) base = path.resolve(path.dirname(fromFile), specifier);
  else return undefined;
  for (const suffix of CANDIDATE_SUFFIXES) {
    const candidate = base + suffix;
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

const imports = new Map(sourceFiles.map((file) => [file, importsOf(file)]));

/** Gom lỗi dạng "file:dòng nội dung" cho mọi import thỏa điều kiện. */
function collectErrors(check) {
  const errors = [];
  for (const [file, list] of imports) {
    for (const entry of list) {
      const message = check(file, entry);
      if (message) errors.push(`${rel(file)}:${entry.line} "${entry.specifier}" ${message}`);
    }
  }
  return errors;
}

const report = (errors) => assert.equal(errors.length, 0, `\n${errors.join("\n")}\n`);

/** index.ts gom component cùng thư mục: `export * from "./button"` là cách viết duy nhất được đi đường dẫn tương đối. */
const isBarrelReExport = (file, { specifier, isReExport }) =>
  isReExport && /^index\.tsx?$/.test(path.basename(file)) && /^\.\/[^/]+$/.test(specifier);

test("import trong src dùng alias @/, không dùng đường dẫn tương đối", () => {
  report(collectErrors((file, entry) =>
    entry.specifier.startsWith(".") && !isBarrelReExport(file, entry)
      ? `dùng đường dẫn tương đối, hãy đổi thành "@/..."`
      : null,
  ));
});

test("import @/ và ./ trỏ tới file có thật", () => {
  report(collectErrors((file, { specifier }) =>
    resolveLocal(file, specifier) === null ? "không tìm thấy file" : null,
  ));
});

test("component UI import qua \"@/components/ui\", không import từng file", () => {
  report(collectErrors((file, { specifier }) =>
    specifier.startsWith("@/components/ui/") && !file.startsWith(uiDir + path.sep)
      ? `hãy import từ "@/components/ui"`
      : null,
  ));
});

/** Mọi vòng import, mỗi vòng một dòng "a → b → a". */
function findCycles() {
  const graph = new Map(
    [...imports].map(([file, list]) => [
      file,
      list.map(({ specifier }) => resolveLocal(file, specifier)).filter((target) => imports.has(target)),
    ]),
  );
  const visiting = new Set();
  const done = new Set();
  const stack = [];
  const cycles = new Map(); // khóa = tập file trong vòng, tránh báo một vòng nhiều lần

  const visit = (file) => {
    visiting.add(file);
    stack.push(file);
    for (const next of graph.get(file)) {
      if (visiting.has(next)) {
        const cycle = stack.slice(stack.indexOf(next));
        cycles.set([...cycle].sort().join("|"), [...cycle, next].map(rel).join(" → "));
      } else if (!done.has(next)) {
        visit(next);
      }
    }
    stack.pop();
    visiting.delete(file);
    done.add(file);
  };

  for (const file of graph.keys()) if (!done.has(file)) visit(file);
  return [...cycles.values()];
}

test("không có import vòng", () => {
  report(findCycles());
});
