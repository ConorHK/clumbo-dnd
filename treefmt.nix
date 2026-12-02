{ pkgs, ... }:
{
  projectRootFile = "flake.nix";
  programs.nixfmt.enable = true;
  settings.formatter.biome = {
    command = "${pkgs.biome}/bin/biome";
    options = [
      "format"
      "--write"
      "--no-errors-on-unmatched"
    ];
    includes = [
      "*.ts"
      "*.tsx"
      "*.json"
      "*.css"
    ];
  };
  settings.global.excludes = [
    "public/*"
    "*.lock"
    "LICENSE"
  ];
}
