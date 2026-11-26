const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const sass = require("sass");

const sourceDirectory = path.resolve(__dirname, "../src");
const fatalDeprecations = ["import", "global-builtin", "color-functions", "function-units", "if-function"];
const sassOptions = { fatalDeprecations };

function hash(css) {
  return crypto.createHash("sha256").update(css).digest("hex");
}

function compileString(source) {
  return sass.compileString(source, {
    ...sassOptions,
    loadPaths: [sourceDirectory],
  }).css;
}

function scssFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    return entry.isDirectory() ? scssFiles(entryPath) : entry.name.endsWith(".scss") ? [entryPath] : [];
  });
}

test("bundle entry points preserve their pre-migration CSS", () => {
  const expectedHashes = {
    "shapla.scss": "38923abf30bd8312907492954f2e29e750d5c2c78da530e62ee73c7eae9ca8ca",
    "grid.scss": "44151f2158288896bd68c4c56d6f655739a49627d206b9cc6cc77298e7c16998",
    "modal.scss": "e967f29642e36a68e4cfa8d0872f75baf8579ba376ea311fa0f7fbbfe96a1371",
  };

  for (const [entryPoint, expectedHash] of Object.entries(expectedHashes)) {
    const result = sass.compile(path.join(sourceDirectory, entryPoint), sassOptions);
    assert.equal(hash(result.css), expectedHash, `${entryPoint} output changed`);
  }
});

test("configured primary color preserves the public button mixin output", () => {
  const css = compileString(`
    @use "index.scss" as shapla with (
      $color--primary: #00d1b2
    );

    @include shapla.button;
  `);

  assert.equal(hash(css), "ed12f3838188e965fe087147060ecb9792ceb271e424cb6ad3867ac5660cf1bf");
});

test("index exposes theme mixins and forwards configured grid variables", () => {
  const functionCss = compileString(`
    @use "index.scss" as shapla;

    .rgb {
      --channels: #{shapla.to-rgb(#123456)};
    }
  `);

  assert.match(functionCss, /--channels: 18, 52, 86;/);

  const themeCss = compileString(`
    @use "index.scss" as shapla;

    @include shapla.light-theme-css-var();
    @include shapla.dark-theme-css-var();
  `);

  assert.match(themeCss, /--shapla-primary: #6200ee;/);
  assert.match(themeCss, /--shapla-primary: #bb86fc;/);

  const gridCss = compileString(`
    @use "index.scss" as shapla with (
      $column-gap: 2rem
    );

    @include shapla.columns;
  `);

  assert.match(gridCss, /--shapla-column-gap: 1rem;/);
  assert.match(gridCss, /min-width: 1400px/);
});

test("SCSS source no longer uses Sass @import", () => {
  for (const file of scssFiles(sourceDirectory)) {
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), /^\s*@import\b/m, file);
  }
});