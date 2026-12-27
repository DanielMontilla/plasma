{
  description = "Development shell with Bun, Montflow CLI, and repo-scoped Blood toolchain";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
  };

  outputs = { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
        "x86_64-darwin"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      devShells = forAllSystems (pkgs:
        let
          mf = pkgs.writeShellScriptBin "mf" ''
            root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
            if [ -x "$root/node_modules/.bin/mf" ]; then
              exec "$root/node_modules/.bin/mf" "$@"
            fi
            exec ${pkgs.bun}/bin/bunx @montflow/cli "$@"
          '';
        in
        {
          default = pkgs.mkShellNoCC {
            packages = [
              pkgs.bun
              pkgs.curl
              pkgs.llvmPackages.clangUseLLVM
              pkgs.llvmPackages.lld
              mf
            ];
            BLOOD_CC = "${pkgs.llvmPackages.clangUseLLVM}/bin/clang";
            BLOOD_WASM_LD = "${pkgs.llvmPackages.lld}/bin/wasm-ld";
            shellHook = ''
              root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
              export BLOOD_HOME="$root/.blood-home"
              if [ ! -x "$BLOOD_HOME/bin/blood" ]; then
                installer="$root/.agents/@montflow/references/blood/source/tools/install/install.sh"
                if [ -f "$installer" ]; then
                  sh "$installer" --root "$BLOOD_HOME"
                else
                  tmp_installer=$(mktemp)
                  curl -fsSL https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh -o "$tmp_installer"
                  sh "$tmp_installer" --root "$BLOOD_HOME"
                  rm -f "$tmp_installer"
                fi
              fi
              export PATH="$BLOOD_HOME/bin:$root/node_modules/.bin:$PATH"
            '';
          };
        });
    };
}
