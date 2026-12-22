/*
 * Kiểm tra cách viết style trong src/: chỉ dùng className với bộ class khai báo trong src/styles.
 * Chạy: npm test
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");

const files = readdirSync(path.join(root, "src"), { recursive: true })
  .map((file) => `src/${file.replaceAll("\\", "/")}`);

// Tên class lấy thẳng từ file CSS, thêm màu hay cỡ chữ mới thì không phải sửa test
const colors = [...read("src/styles/colors.css").matchAll(/@utility\s+([\w-]+)/g)].map((m) => m[1]);
const sizes = [...read("src/styles/fonts.css").matchAll(/--(text-[\w-]+?)(?:--[\w-]+)?\s*:/g)].map((m) => m[1]);
const customClasses = new Set([...colors, ...sizes]);

// Class text-/bg-/border- của Tailwind không phải màu hay cỡ chữ, được dùng bình thường
const builtinClasses = [
  /^text-(left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip)$/,
  /^bg-(cover|contain|auto|center|top|bottom|left|right|fixed|local|scroll|repeat|no-repeat|repeat-x|repeat-y|none)$/,
  /^border(-[xytrbl])?(-\d+)?$/,
  /^border-(solid|dashed|dotted|double|hidden|none|collapse|separate)$/,
];

/** Bỏ tiền tố trạng thái và dấu "!": "focus:border-primary" → "border-primary" */
const baseClass = (name) => name.replace(/^(?:(?:\[[^\]]*\]|[^:[\]])+:)+/, "").replace(/^!|!$/g, "");

const isAllowed = (name) =>
  !/^(text|bg|border)-/.test(name) ||
  customClasses.has(name) ||
  builtinClasses.some((pattern) => pattern.test(name));

/** Duyệt mọi node trong các file .ts/.tsx, gom lỗi dạng "file:dòng nội dung" */
function collectErrors(check) {
  const errors = [];
  for (const file of files.filter((name) => /\.tsx?$/.test(name))) {
    const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
    const visit = (node) => {
      check(node, (message, at = node) => {
        const { line } = source.getLineAndCharacterOfPosition(at.getStart());
        errors.push(`${file}:${line + 1} ${message}`);
      }, file);
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return [...new Set(errors)];
}

const report = (errors) => assert.equal(errors.length, 0, `\n${errors.join("\n")}\n`);

test("không dùng style={{...}} hoặc thẻ <style>", () => {
  report(collectErrors((node, fail) => {
    if (ts.isJsxAttribute(node) && node.name.getText() === "style") {
      fail("dùng style, hãy chuyển sang className");
    }
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText() === "style") {
      fail("dùng thẻ <style>, hãy chuyển sang className");
    }
  }));
});

test("file CSS chỉ nằm trong src/styles và chỉ import ở main.tsx", () => {
  const misplaced = files
    .filter((file) => /\.(css|scss|sass|less)$/.test(file) && !file.startsWith("src/styles/"))
    .map((file) => `${file} nằm ngoài src/styles`);
  const imports = collectErrors((node, fail, file) => {
    if (
      file !== "src/main.tsx" &&
      ts.isImportDeclaration(node) &&
      /\.(css|scss|sass|less)$/.test(node.moduleSpecifier.text)
    ) {
      fail(`import ${node.moduleSpecifier.text}, hãy dùng className`);
    }
  });
  report([...misplaced, ...imports]);
});

test("màu và cỡ chữ dùng class khai báo trong colors.css, fonts.css", () => {
  assert.ok(colors.length > 0 && sizes.length > 0, "không đọc được class từ src/styles");

  report(collectErrors((node, fail) => {
    const isClassName = ts.isJsxAttribute(node) && node.name.getText() === "className";
    const isCnCall = ts.isCallExpression(node) && node.expression.getText() === "cn";
    if (!isClassName && !isCnCall) return;

    const checkStrings = (child) => {
      if (ts.isStringLiteralLike(child) || ts.isTemplateHead(child) || ts.isTemplateMiddleOrTemplateTail(child)) {
        for (const name of child.text.split(/\s+/).filter(Boolean)) {
          if (!isAllowed(baseClass(name))) fail(`"${name}" không có trong src/styles`, child);
        }
      }
      ts.forEachChild(child, checkStrings);
    };
    ts.forEachChild(node, checkStrings);
  }));
});
