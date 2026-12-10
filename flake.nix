{
  description = "dev env";
  inputs = {
    nixpkgs.url = "github:ramblurr/nixpkgs/channel/personal-unstable";
    devshell.url = "github:numtide/devshell";
    devenv.url = "github:ramblurr/nix-devenv";
    devenv.inputs.nixpkgs.follows = "nixpkgs";
    deploy-rs.url = "github:serokell/deploy-rs";
    deploy-rs.inputs.nixpkgs.follows = "nixpkgs";
  };
  outputs =
    inputs@{
      self,
      devenv,
      devshell,
      deploy-rs,
      ...
    }:
    let
      system = "x86_64-linux";
      deploy = import ./deploy.nix {
        inherit self inputs system;
      };
    in
    devenv.lib.mkFlake ./. {
      inherit inputs;
      systems = [ system ];
      withOverlays = [
        devshell.overlays.default
        devenv.overlays.default
      ];
      packages = {
        arborium = pkgs: pkgs.callPackage (import ./pkgs/arborium.nix) { };
        docs-ui = pkgs: pkgs.callPackage (import ./pkgs/docs-ui.nix) { };
        docs-site =
          pkgs:
          pkgs.callPackage (import ./pkgs/docs-site.nix) {
            docsUi = pkgs.callPackage (import ./pkgs/docs-ui.nix) { };
            versionDate = if self ? lastModifiedDate then self.lastModifiedDate else "19700101000000";
          };
      };
      nixosModules.default = deploy.nixosModule;
      outputs = deploy.outputs;
      checks =
        pkgs:
        let
          site = self.packages.${system}.docs-site;
          backend = import ./pkgs/docs-backend.nix {
            inherit pkgs site;
            runtimePath = "/tmp/docs-backend-test";
            socketPath = "/tmp/docs-backend-test/nginx.sock";
          };
        in
        deploy.checks pkgs
        // {
          docs-backend = import ./pkgs/docs-backend-test.nix {
            inherit pkgs site backend;
          };
          docs-deployment = import ./pkgs/docs-deployment-test.nix {
            inherit pkgs site;
          };
        };
      devShells =
        let
          corePackages = pkgs: [
            deploy-rs.packages.${system}.deploy-rs
            pkgs.babashka-unwrapped
          ];
        in
        {
          ci =
            pkgs:
            pkgs.devshell.mkShell {
              packages = corePackages pkgs;
            };

          default =
            pkgs:
            pkgs.devshell.mkShell {
              imports = [
                devenv.capsules.base
              ];
              # https://numtide.github.io/devshell
              commands = [
                { package = pkgs.antora; }
                { package = pkgs.arborium; }
                { package = pkgs.babashka-unwrapped; }
                { package = pkgs.mermaid-cli; }
              ];
              packages = (corePackages pkgs) ++ [
                pkgs.asciidoctor
                pkgs.esbuild
                pkgs.lightningcss
                pkgs.nginx
                pkgs.nodejs_22
                pkgs.pagefind
                pkgs.playwright
                pkgs.playwright-test
                pkgs.playwright-mcp
              ];
            };
        };
    };
}
