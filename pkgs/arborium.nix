{
  fetchCrate,
  rustPlatform,
  clang,
}:
let
  version = "2.18.0";
in
rustPlatform.buildRustPackage {
  pname = "arborium";
  inherit version;

  src = fetchCrate {
    pname = "arborium-cli";
    inherit version;
    hash = "sha256-Q2oHlwUHrrzuMsVclyk3wRvZcF+YfyIjbNTiC8gvntU=";
  };

  cargoHash = "sha256-uf3G2xqsGeUS3jq11zS3BAcpDR9rh9RHD66nxHNkUdw=";
  doCheck = false;

  # Upstream uses clang; the tree-sitter grammar scanners have const
  # violations that clang suppresses with -w but GCC 15 rejects as errors.
  nativeBuildInputs = [ clang ];
  CC = "clang";

  meta.mainProgram = "arborium";
}
