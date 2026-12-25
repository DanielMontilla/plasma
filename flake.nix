{
  description = "Development shell with Bun, Montflow CLI, and Blood toolchain";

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

      bloodVersion = "0.0.23";
      bloodSources = {
        x86_64-linux = {
          host = "linux-x86_64";
          sha256 = "22bc7b4896607dfc0d69dab91db54416b94367b81646e77d12054f682866ec9a";
        };
        aarch64-linux = {
          host = "linux-arm64";
          sha256 = "d91624e00ac7560d213b17b6e0e44bd147710971a15a4fbd6985bf6efb506d7e";
        };
        aarch64-darwin = {
          host = "macos-arm64";
          sha256 = "f211878a859e2c230a952092a10b07979783afc18d68ab321f4ea927c3e34355";
        };
      };

      mkBlood = pkgs:
        let
          spec = bloodSources.${pkgs.stdenv.hostPlatform.system} or null;
        in
        if spec == null then null else
        pkgs.stdenvNoCC.mkDerivation {
          pname = "blood";
          version = bloodVersion;
          src = pkgs.fetchurl {
            url = "https://github.com/anomalyco/blood/releases/download/v${bloodVersion}/blood-${bloodVersion}-${spec.host}.tar.gz";
            inherit (spec) sha256;
          };
          sourceRoot = ".";
          dontConfigure = true;
          dontBuild = true;
          dontFixup = true;
          installPhase = ''
            runHook preInstall
            mkdir -p "$out/libexec/blood" "$out/bin"
            cp -R blood std-store "$out/libexec/blood/"
            if [ -f blood-dev ]; then
              cp blood-dev "$out/libexec/blood/"
              chmod +x "$out/libexec/blood/blood-dev"
              ln -s ../libexec/blood/blood-dev "$out/bin/blood-dev"
            fi
            if [ -d share ]; then
              cp -R share "$out/libexec/blood/"
            fi
            chmod +x "$out/libexec/blood/blood"
            ln -s ../libexec/blood/blood "$out/bin/blood"
            runHook postInstall
          '';
        };
    in
    {
      packages = forAllSystems (pkgs:
        let
          blood = mkBlood pkgs;
        in
        pkgs.lib.optionalAttrs (blood != null) { inherit blood; }
      );

      devShells = forAllSystems (pkgs:
        let
          blood = mkBlood pkgs;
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
              pkgs.llvmPackages.clangUseLLVM
              mf
            ] ++ pkgs.lib.optional (blood != null) blood;
            BLOOD_CC = "${pkgs.llvmPackages.clangUseLLVM}/bin/clang";
            BLOOD_TOOLCHAIN = "local";
            BLOOD_TOOLCHAIN_AUTO = "0";
          };
        });
    };
}
