{
  description = "Development shell with Bun and Montflow CLI";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
  };

  outputs = { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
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
          default = pkgs.mkShell {
            packages = [
              pkgs.bun
              mf
            ];
          };
        });
    };
}
