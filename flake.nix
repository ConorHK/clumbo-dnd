{
  description = "Clumbo DnD";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    treefmt-nix.url = "github:numtide/treefmt-nix";
    treefmt-nix.inputs.nixpkgs.follows = "nixpkgs";
  };

  outputs =
    {
      self,
      nixpkgs,
      treefmt-nix,
      ...
    }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
      ];
      forAll = f: nixpkgs.lib.genAttrs systems (s: f nixpkgs.legacyPackages.${s});
      treefmt = pkgs: (treefmt-nix.lib.evalModule pkgs ./treefmt.nix).config.build;
      app = nixpkgs.legacyPackages.x86_64-linux.callPackage ./package.nix { };
      styleChecks = forAll (pkgs: {
        formatting = (treefmt pkgs).check self;
        lint = pkgs.runCommand "clumbo-dnd-lint" { nativeBuildInputs = [ pkgs.biome ]; } ''
          cd ${self}
          biome lint --error-on-warnings
          touch $out
        '';
      });
    in
    {
      devShells = forAll (pkgs: {
        default = pkgs.mkShell {
          packages = [
            pkgs.bun
            pkgs.biome
            (treefmt pkgs).wrapper
          ];
        };
      });

      formatter = forAll (pkgs: (treefmt pkgs).wrapper);

      checks = styleChecks // {
        x86_64-linux = styleChecks.x86_64-linux // {
          inherit (app) typecheck tests;
        };
      };

      packages.x86_64-linux.default = app;
    };
}
