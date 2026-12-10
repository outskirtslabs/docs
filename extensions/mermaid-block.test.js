"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const Asciidoctor = require("@asciidoctor/core")();

const mermaidBlock = require("./mermaid-block");

const createStubRenderer = (calls) => ({ source, mode, svgId }) => {
  calls.push({ source, mode, svgId });
  return `<svg id="${svgId}" data-mode="${mode}" data-source="${source.replaceAll('"', "&quot;")}"><g/></svg>`;
};

test("renders [mermaid] with native figure numbering, captions, xrefs, roles, and align", () => {
  const calls = [];
  const registry = Asciidoctor.Extensions.create();
  mermaidBlock.register(registry, {
    cacheDir: false,
    renderFn: createStubRenderer(calls),
  });

  const adoc = [
    "= Architecture",
    "",
    "See <<proxy-flow>> for details.",
    "",
    ".First image",
    "image::first.png[]",
    "",
    "[#proxy-flow.wide]",
    ".Request flow for `Busker`",
    "[mermaid,align=left]",
    "----",
    "flowchart LR",
    "  Client --> Busker --> Upstream",
    "----",
    "",
    ".Third image",
    "image::third.png[]",
    "",
  ].join("\n");

  const html = Asciidoctor.convert(adoc, {
    extension_registry: registry,
    standalone: false,
  });

  assert.equal(calls.length, 2);
  assert.deepEqual(
    calls.map((c) => c.mode),
    ["light", "dark"],
  );
  assert.equal(calls[0].source, "flowchart LR\n  Client --> Busker --> Upstream");

  assert.match(html, /<a href="#proxy-flow">Request flow for <code>Busker<\/code><\/a>/);
  assert.match(html, /<div class="title">Figure 1\. First image<\/div>/);
  assert.match(
    html,
    /<div id="proxy-flow" class="imageblock mermaid-block text-left wide">/,
  );
  assert.match(
    html,
    /<div class="title">Figure 2\. Request flow for <code>Busker<\/code><\/div>/,
  );
  assert.match(html, /<div class="mermaid-diagram mermaid-light"><svg id="mermaid-[0-9a-f]+-light"/);
  assert.match(
    html,
    /<div class="mermaid-diagram mermaid-dark" data-pagefind-ignore><svg id="mermaid-[0-9a-f]+-dark"/,
  );
  assert.match(html, /<div class="title">Figure 3\. Third image<\/div>/);
});

test("caches rendered SVGs on disk and deduplicates repeated diagram IDs on the same page", () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "ol-mermaid-test-cache-"));
  try {
    const calls = [];
    const registry = Asciidoctor.Extensions.create();
    mermaidBlock.register(registry, {
      cacheDir,
      renderFn: createStubRenderer(calls),
    });

    const adoc = [
      "= Repeated",
      "",
      "[mermaid]",
      "----",
      "flowchart LR",
      "  A --> B",
      "----",
      "",
      "[mermaid]",
      "----",
      "flowchart LR",
      "  A --> B",
      "----",
      "",
    ].join("\n");

    const html = Asciidoctor.convert(adoc, {
      extension_registry: registry,
      standalone: false,
    });

    // Only rendered once per theme (2 calls total), second diagram hit disk cache.
    assert.equal(calls.length, 2);
    const lightId = calls[0].svgId;
    assert.ok(html.includes(`id="${lightId}"`));
    assert.ok(html.includes(`id="${lightId}-2"`));
    assert.doesNotMatch(html, /<div class="title">/);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});

test("respects :figure-caption!: attribute when captioning Mermaid blocks", () => {
  const calls = [];
  const registry = Asciidoctor.Extensions.create();
  mermaidBlock.register(registry, {
    cacheDir: false,
    renderFn: createStubRenderer(calls),
  });

  const adoc = [
    "= No Prefix",
    ":figure-caption!:",
    "",
    ".Simple flow",
    "[mermaid]",
    "----",
    "flowchart TD",
    "  A --> B",
    "----",
    "",
  ].join("\n");

  const html = Asciidoctor.convert(adoc, {
    extension_registry: registry,
    standalone: false,
  });

  assert.match(html, /<div class="title">Simple flow<\/div>/);
  assert.doesNotMatch(html, /Figure 1\./);
});

test("renders real SVGs when mmdc is available on PATH or MMDC_BIN", (t) => {
  const mmdcBin = process.env.MMDC_BIN || "mmdc";
  const probe = spawnSync(mmdcBin, ["--version"], { encoding: "utf8" });
  if (probe.error || probe.status !== 0) {
    t.skip(`${mmdcBin} is not available in this environment`);
    return;
  }

  const registry = Asciidoctor.Extensions.create();
  mermaidBlock.register(registry, { cacheDir: false, mmdcBin });

  const adoc = [
    "= Live",
    "",
    ".Live flowchart",
    "[mermaid]",
    "----",
    "flowchart LR",
    "  Client --> Busker",
    "----",
    "",
  ].join("\n");

  const html = Asciidoctor.convert(adoc, {
    extension_registry: registry,
    standalone: false,
  });

  assert.match(html, /<div class="mermaid-diagram mermaid-light"><svg id="mermaid-[0-9a-f]+-light"/);
  assert.match(html, /<div class="mermaid-diagram mermaid-dark" data-pagefind-ignore><svg id="mermaid-[0-9a-f]+-dark"/);
  assert.match(html, /<div class="title">Figure 1\. Live flowchart<\/div>/);
});
