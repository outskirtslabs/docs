{
  lib,
  buildNpmPackage,
  nodejs_22,
  fetchgit,
  runCommand,
  babashka,
  gitMinimal,
  curl,
  arborium,
  mermaid-cli,
  makeFontsConf,
  dejavu_fonts,
  pagefind,
  docsUi,
  versionDate ? "19700101000000",
}:
let
  buildNpmPackageNode22 = buildNpmPackage.override { nodejs = nodejs_22; };
  dateStamp =
    if builtins.stringLength versionDate >= 8 then builtins.substring 0 8 versionDate else "19700101";
  version = "${builtins.substring 0 4 dateStamp}-${builtins.substring 4 2 dateStamp}-${
    builtins.substring 6 2 dateStamp
  }";
  projects = import ./projects.nix;

  fetchedProjects = lib.mapAttrs (
    projectName:
    project@{
      url,
      rev,
      hash,
      ...
    }:
    if (project.type or "git") == "github" then
      let
        coordinates = builtins.match "https://github.com/([^/]+)/([^/]+)\\.git" url;
        archive = builtins.fetchTree {
          type = "github";
          owner = builtins.elemAt coordinates 0;
          repo = builtins.elemAt coordinates 1;
          inherit rev;
          narHash = hash;
        };
        # Copy during evaluation so the private archive is not a build input.
        docsOnly = builtins.path {
          path = "${archive.outPath}/doc";
          name = "${projectName}-docs";
        };
      in
      assert coordinates != null;
      assert project.branches == [ "HEAD" ];
      assert (project.start_path or "doc") == "doc";
      runCommand "${projectName}-docs-source" { nativeBuildInputs = [ gitMinimal ]; } ''
        mkdir -p "$out/doc"
        cp -R ${docsOnly}/. "$out/doc/"
        chmod -R u+w "$out"
        cd "$out"
        export HOME="$TMPDIR/home"
        mkdir -p "$HOME"
        export GIT_CONFIG_NOSYSTEM=1
        export GIT_AUTHOR_DATE="2000-01-01T00:00:00Z"
        export GIT_COMMITTER_DATE="$GIT_AUTHOR_DATE"
        git init -q --initial-branch=main
        git add doc
        git -c user.name='docs builder' -c user.email='docs@example.invalid' \
          -c commit.gpgsign=false commit -q -m 'documentation snapshot'
        # Remove filesystem-specific stat data from the Git index.
        rm .git/index
        git read-tree HEAD
      ''
    else
    assert (project.type or "git") == "git";
    fetchgit {
      inherit url rev hash;
      leaveDotGit = true;
      deepClone = true;
      fetchTags = true;
      postFetch = ''
        cd "$out"
        ${gitMinimal}/bin/git remote add origin ${url}
        ${gitMinimal}/bin/git fetch origin '+refs/heads/*:refs/heads/*'
        # Normalize volatile .git metadata so fixed-output hashes stay deterministic.
        rm -f .git/FETCH_HEAD
        ${gitMinimal}/bin/git reflog expire --expire=all --all || true
        find .git/objects -type f -name '*.keep' -delete
        find .git/objects -type f -name '*.bitmap' -delete
      '';
    }
  ) projects;

  projectSources = lib.mapAttrsToList (projectName: project: {
    url = fetchedProjects.${projectName};
    branches =
      project.branches or [
        "HEAD"
        "v{0..9}*"
      ];
    start_path = project.start_path or "doc";
  } // lib.optionalAttrs ((project.type or "git") == "github") {
    edit_url = false;
  }) projects;

  playbookJson = builtins.toJSON {
    site = {
      title = "Outskirts Labs Docs";
      url = "https://docs.outskirtslabs.com";
      start_page = "ROOT::index.adoc";
      robots = ''
        Sitemap: https://docs.outskirtslabs.com/sitemap.xml
        User-agent: *
        Crawl-delay: 1
      '';
    };
    urls = {
      html_extension_style = "drop";
      redirect_facility = "nginx";
      latest_version_segment = "latest";
      latest_version_segment_strategy = "redirect:from";
    };
    content.sources = [
      {
        url = ".";
        branches = "HEAD";
        start_path = "components/home";
      }
    ]
    ++ projectSources;
    ui.bundle.url = "${docsUi}/ui-bundle.zip";
    asciidoc = {
      attributes = {
        idprefix = "";
        source-highlighter = "none";
      };
      extensions = [
        "@asciidoctor/tabs"
        "./extensions/mermaid-block"
      ];
    };
    antora.extensions = [
      {
        require = "./extensions/alias-component-to-latest-version";
        aliases."ol.ron" = [
          "clj-ron"
          "ron-clj"
        ];
      }
      {
        require = "./extensions/antora-llm-generator";
        skippaths = [
          "**/api"
          "**/api/index"
          "**/api.html"
          "**/api/index.html"
        ];
      }
    ];
  };
in
assert docsUi != null;
buildNpmPackageNode22 {
  pname = "docs-site";
  inherit version;
  src = ../.;
  npmDepsHash = "sha256-3/gydd/Rr9GwtEro4QOYCgVCGgb/v3/mMibWBNoPUBk=";
  dontNpmBuild = true;

  FONTCONFIG_FILE = makeFontsConf {
    fontDirectories = [ dejavu_fonts ];
  };

  nativeBuildInputs = [
    babashka
    gitMinimal
    curl
    arborium
    mermaid-cli
  ];

  buildPhase = ''
        runHook preBuild

        export HOME="$TMPDIR/home"
        mkdir -p "$HOME"
        ${gitMinimal}/bin/git config --global user.email "nix-builder@example.invalid"
        ${gitMinimal}/bin/git config --global user.name "nix builder"
        ${gitMinimal}/bin/git config --global --add safe.directory "*"

        # Antora local sources must be git repositories.
        ${gitMinimal}/bin/git init -q
        ${gitMinimal}/bin/git add components/home
        ${gitMinimal}/bin/git commit -q -m "home component"

        cat > playbook.generated.yml <<'JSON'
    ${playbookJson}
    JSON
        cp playbook.generated.yml playbook.yml

        # Avoid loading repo bb.edn in the sandbox; it may include networked Maven deps.
        bb --config /dev/null scripts/gen_home.clj
        npx antora --stacktrace --clean --to-dir build/site playbook.generated.yml
        mkdir -p build/site/.etc/nginx
        if [ ! -f build/site/.etc/nginx/rewrite.conf ]; then
          cat > build/site/.etc/nginx/rewrite.conf <<'EOF'
    # No Antora redirects generated for this build.
    EOF
        fi
        chmod -R u+w build/site
        node scripts/highlight-arborium.mjs --site-dir build/site
        ${pagefind}/bin/pagefind --site build/site

        runHook postBuild
  '';

  installPhase = ''
    runHook preInstall
    mkdir -p "$out"
    cp -r build/site/. "$out/"
    runHook postInstall
  '';
}
