{
  lib,
  stdenvNoCC,
  bun,
  coreutils,
  runtimeShell,
}:
let
  version = "0.1.0";

  src = lib.fileset.toSource {
    root = ./.;
    fileset = lib.fileset.unions [
      ./bun.lock
      ./index.html
      ./package.json
      ./public
      ./scripts
      ./server.ts
      ./src
      ./tsconfig.json
      ./vite.config.ts
    ];
  };

  # Reset outputHash whenever bun.lock changes; bun installs only this platform's native deps, so it differs per system.
  nodeModules = stdenvNoCC.mkDerivation {
    pname = "clumbo-dnd-node-modules";
    inherit version src;
    nativeBuildInputs = [ bun ];
    dontConfigure = true;
    buildPhase = ''
      runHook preBuild
      export HOME=$TMPDIR
      bun install --frozen-lockfile --ignore-scripts --no-progress
      runHook postBuild
    '';
    installPhase = ''
      runHook preInstall
      mkdir $out
      cp -R node_modules $out/
      runHook postInstall
    '';
    dontFixup = true;
    impureEnvVars = lib.fetchers.proxyImpureEnvVars;
    outputHashMode = "recursive";
    outputHashAlgo = "sha256";
    outputHash = "sha256-rnJfx+38roh3XVqqmJ5PYuuVcdcbtnnDlzl6K96npj0=";
  };
  check =
    name: command:
    stdenvNoCC.mkDerivation {
      pname = "clumbo-dnd-${name}";
      inherit version src;
      nativeBuildInputs = [ bun ];
      buildPhase = ''
        export HOME=$TMPDIR
        cp -R ${nodeModules}/node_modules node_modules
        chmod -R u+w node_modules
        patchShebangs node_modules
        ${command}
      '';
      installPhase = "touch $out";
    };
in
stdenvNoCC.mkDerivation {
  pname = "clumbo-dnd";
  inherit version src;
  nativeBuildInputs = [ bun ];

  buildPhase = ''
    runHook preBuild
    cp -R ${nodeModules}/node_modules node_modules
    chmod -R u+w node_modules
    patchShebangs node_modules
    bun --bun node_modules/.bin/vite build
    runHook postBuild
  '';

  # The server reads dist/ and the packs relative to its working directory.
  installPhase = ''
    runHook preInstall
    app=$out/share/clumbo-dnd
    mkdir -p $app $out/bin
    cp -R dist server.ts src package.json $app/
    ln -s ${nodeModules}/node_modules $app/node_modules
    cat > $out/bin/clumbo-dnd <<EOF
    #!${runtimeShell}
    export DATA_DIR="\$(${coreutils}/bin/realpath -m "\''${DATA_DIR:-data}")"
    cd $app
    exec ${lib.getExe bun} server.ts "\$@"
    EOF
    chmod +x $out/bin/clumbo-dnd
    runHook postInstall
  '';

  passthru = {
    inherit nodeModules;
    typecheck = check "typecheck" "bun --bun node_modules/.bin/tsc --noEmit";
    tests = check "tests" "bun test";
  };

  meta = {
    description = "Clumbo DnD character sheets and sync server";
    mainProgram = "clumbo-dnd";
    platforms = [ "x86_64-linux" ];
  };
}
