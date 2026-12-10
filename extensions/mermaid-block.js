"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const THEME_VERSION = "ol-v2";

const PUPPETEER_CONFIG = {
  args: [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
  ],
};

const FONT_FAMILY =
  '"Verb", ui-sans-serif, system-ui, -apple-system, sans-serif';

const SHARED_THEME_CSS = [
  ".node rect, .node polygon { rx: 6px; ry: 6px; stroke-width: 1.5px; }",
  ".cluster rect { rx: 6px; ry: 6px; stroke-width: 1.25px; }",
  ".actor { rx: 4px; ry: 4px; stroke-width: 1.5px; }",
  ".note { rx: 4px; ry: 4px; stroke-width: 1.25px; }",
  ".edgePath .path, .flowchart-link { stroke-width: 1.5px; }",
  ".cluster-label text, .cluster-label span { font-weight: 600; }",
].join(" ");

const SHARED_DIAGRAM_CONFIG = {
  look: "classic",
  flowchart: {
    curve: "basis",
    padding: 14,
    nodeSpacing: 45,
    rankSpacing: 50,
  },
  sequence: {
    boxMargin: 10,
    noteMargin: 10,
    messageMargin: 35,
  },
  themeCSS: SHARED_THEME_CSS,
};

const THEME_CONFIGS = {
  light: {
    ...SHARED_DIAGRAM_CONFIG,
    theme: "base",
    themeVariables: {
      darkMode: false,
      background: "#ffffff",
      fontFamily: FONT_FAMILY,
      fontSize: "15px",
      primaryColor: "#f5f5f4",
      primaryTextColor: "#191e1e",
      primaryBorderColor: "#e76227",
      secondaryColor: "#eefaf7",
      secondaryTextColor: "#191e1e",
      secondaryBorderColor: "#21b899",
      tertiaryColor: "#faf4f0",
      tertiaryTextColor: "#191e1e",
      tertiaryBorderColor: "#b54726",
      lineColor: "#524b47",
      textColor: "#191e1e",
      mainBkg: "#f5f5f4",
      nodeBorder: "#e76227",
      clusterBkg: "#fafafa",
      clusterBorder: "#d6d3d1",
      edgeLabelBackground: "#ffffff",
      actorBkg: "#f5f5f4",
      actorBorder: "#e76227",
      actorTextColor: "#191e1e",
      actorLineColor: "#524b47",
      signalColor: "#524b47",
      signalTextColor: "#191e1e",
      noteBkgColor: "#faf4f0",
      noteTextColor: "#191e1e",
      noteBorderColor: "#e76227",
    },
  },
  dark: {
    ...SHARED_DIAGRAM_CONFIG,
    theme: "base",
    themeVariables: {
      darkMode: true,
      background: "#1c1917",
      fontFamily: FONT_FAMILY,
      fontSize: "15px",
      primaryColor: "#292524",
      primaryTextColor: "#d4cfc9",
      primaryBorderColor: "#ff7a42",
      secondaryColor: "#1e2e2b",
      secondaryTextColor: "#d4cfc9",
      secondaryBorderColor: "#30d2b0",
      tertiaryColor: "#30231e",
      tertiaryTextColor: "#d4cfc9",
      tertiaryBorderColor: "#d8532d",
      lineColor: "#a59f99",
      textColor: "#d4cfc9",
      mainBkg: "#292524",
      nodeBorder: "#ff7a42",
      clusterBkg: "#262220",
      clusterBorder: "#5c5650",
      edgeLabelBackground: "#1c1917",
      actorBkg: "#292524",
      actorBorder: "#ff7a42",
      actorTextColor: "#d4cfc9",
      actorLineColor: "#a59f99",
      signalColor: "#a59f99",
      signalTextColor: "#d4cfc9",
      noteBkgColor: "#30231e",
      noteTextColor: "#d4cfc9",
      noteBorderColor: "#ff7a42",
    },
  },
};

const escapeHtmlAttr = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const stripXmlProlog = (svg) =>
  String(svg)
    .replace(/^\s*<\?xml[^>]*\?>\s*/i, "")
    .trim();

const hashDiagram = (source, mode) =>
  crypto
    .createHash("sha256")
    .update(`${THEME_VERSION}\0${mode}\0${JSON.stringify(THEME_CONFIGS[mode])}\0${source}`)
    .digest("hex")
    .slice(0, 16);

const resolveCacheDir = (explicitCacheDir) => {
  if (explicitCacheDir === null || explicitCacheDir === false) return null;
  if (explicitCacheDir) return explicitCacheDir;
  if (process.env.MERMAID_CACHE_DIR) return process.env.MERMAID_CACHE_DIR;
  return path.join(process.cwd(), "build", ".mermaid-cache");
};

const renderWithMmdc = ({ source, mode, svgId, mmdcBin }) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ol-mermaid-"));
  try {
    const inputPath = path.join(tmpDir, "diagram.mmd");
    const outputPath = path.join(tmpDir, "diagram.svg");
    const configPath = path.join(tmpDir, "mermaid.json");
    const puppeteerPath = path.join(tmpDir, "puppeteer.json");

    fs.writeFileSync(inputPath, source, "utf8");
    fs.writeFileSync(configPath, JSON.stringify(THEME_CONFIGS[mode]), "utf8");
    fs.writeFileSync(puppeteerPath, JSON.stringify(PUPPETEER_CONFIG), "utf8");

    const result = spawnSync(
      mmdcBin,
      [
        "--quiet",
        "--input",
        inputPath,
        "--output",
        outputPath,
        "--backgroundColor",
        "transparent",
        "--no-font-embed",
        "--svgId",
        svgId,
        "--configFile",
        configPath,
        "--puppeteerConfigFile",
        puppeteerPath,
      ],
      { encoding: "utf8" },
    );

    if (result.error) {
      throw new Error(
        `Failed to launch ${mmdcBin} while rendering Mermaid diagram: ${result.error.message}`,
      );
    }
    if (result.status !== 0) {
      const detail = (result.stderr || result.stdout || "").trim();
      throw new Error(
        `${mmdcBin} exited with status ${result.status} while rendering Mermaid diagram${detail ? `: ${detail}` : ""}`,
      );
    }

    return stripXmlProlog(fs.readFileSync(outputPath, "utf8"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
};

const renderCachedSvg = ({
  source,
  mode,
  cacheDir,
  mmdcBin,
  renderFn = renderWithMmdc,
}) => {
  const digest = hashDiagram(source, mode);
  const svgId = `mermaid-${digest}-${mode}`;
  const cachePath = cacheDir ? path.join(cacheDir, `${digest}-${mode}.svg`) : null;

  if (cachePath && fs.existsSync(cachePath)) {
    return { svgId, svg: fs.readFileSync(cachePath, "utf8") };
  }

  const svg = stripXmlProlog(renderFn({ source, mode, svgId, mmdcBin }));

  if (cachePath) {
    try {
      fs.mkdirSync(cacheDir, { recursive: true });
      const tmpCachePath = `${cachePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpCachePath, svg, "utf8");
      fs.renameSync(tmpCachePath, cachePath);
    } catch {
      // Cache write failure is non-fatal (e.g., read-only working dir).
    }
  }

  return { svgId, svg };
};

const deduplicateSvgId = (svg, baseId, occurrence) => {
  if (occurrence <= 1) return svg;
  return svg.replaceAll(baseId, `${baseId}-${occurrence}`);
};

const buildMermaidHtml = ({ id, classes, lightSvg, darkSvg, captionedTitle }) => {
  const idAttr = id ? ` id="${escapeHtmlAttr(id)}"` : "";
  const classAttr = escapeHtmlAttr(classes.join(" "));
  const titleHtml = captionedTitle ? `\n<div class="title">${captionedTitle}</div>` : "";
  return [
    `<div${idAttr} class="${classAttr}">`,
    '<div class="content">',
    `<div class="mermaid-diagram mermaid-light">${lightSvg}</div>`,
    `<div class="mermaid-diagram mermaid-dark" data-pagefind-ignore>${darkSvg}</div>`,
    "</div>",
    titleHtml ? titleHtml.slice(1) : null,
    "</div>",
  ]
    .filter(Boolean)
    .join("\n");
};

const register = (registry, options = {}) => {
  const mmdcBin = options.mmdcBin || process.env.MMDC_BIN || "mmdc";
  const cacheDir = resolveCacheDir(options.cacheDir);
  const renderFn = options.renderFn || renderWithMmdc;
  const docOccurrences = new WeakMap();

  const nextOccurrence = (doc, key) => {
    let counts = docOccurrences.get(doc);
    if (!counts) {
      counts = new Map();
      docOccurrences.set(doc, counts);
    }
    const count = (counts.get(key) || 0) + 1;
    counts.set(key, count);
    return count;
  };

  registry.block("mermaid", function () {
    const self = this;
    self.onContext(["listing", "literal", "open", "pass"]);
    self.parseContentAs("raw");
    self.process(function (parent, reader, attrs) {
      const source = reader.getLines().join("\n").trim();
      const block = self.createPassBlock(parent, "", attrs);

      let captionedTitle = "";
      if (attrs.title) {
        block.setTitle(attrs.title);
        block.assignCaption(attrs.caption, "figure");
        captionedTitle = block.getCaptionedTitle();
      }

      const light = renderCachedSvg({
        source,
        mode: "light",
        cacheDir,
        mmdcBin,
        renderFn,
      });
      const dark = renderCachedSvg({
        source,
        mode: "dark",
        cacheDir,
        mmdcBin,
        renderFn,
      });

      const doc = parent.getDocument();
      const occurrence = nextOccurrence(doc, `${light.svgId}|${dark.svgId}`);
      const lightSvg = deduplicateSvgId(light.svg, light.svgId, occurrence);
      const darkSvg = deduplicateSvgId(dark.svg, dark.svgId, occurrence);

      const classes = ["imageblock", "mermaid-block"];
      if (attrs.align === "left" || attrs.align === "right" || attrs.align === "center") {
        classes.push(`text-${attrs.align}`);
      }
      if (attrs.role) {
        for (const role of String(attrs.role).split(/\s+/).filter(Boolean)) {
          classes.push(role);
        }
      }

      block.lines = [
        buildMermaidHtml({
          id: attrs.id || "",
          classes,
          lightSvg,
          darkSvg,
          captionedTitle,
        }),
      ];

      return block;
    });
  });

  return registry;
};

module.exports.register = register;
module.exports._test = {
  THEME_CONFIGS,
  THEME_VERSION,
  buildMermaidHtml,
  deduplicateSvgId,
  hashDiagram,
  renderCachedSvg,
  renderWithMmdc,
  stripXmlProlog,
};
