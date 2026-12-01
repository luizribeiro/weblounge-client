{
  description = "A modern IRCv3 client built on papo";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
    rust-overlay = {
      url = "github:oxalica/rust-overlay";
      inputs.nixpkgs.follows = "nixpkgs";
    };
    git-hooks = {
      url = "github:cachix/git-hooks.nix";
      inputs.nixpkgs.follows = "nixpkgs";
    };
    papo-test-infra = {
      url = "github:luizribeiro/papo/e89e100ece632004855a384549adeaab54095ce1";
      flake = false;
    };
    crane.url = "github:ipetkov/crane";
    weblounge-client-previous = {
      url = "github:luizribeiro/weblounge-client/765deae66163c6d908de721da9d88c753a47e2ee";
      # Only its app is used; its own previous pin feeds checks we never build.
      inputs.weblounge-client-previous.follows = "";
    };
  };

  outputs =
    {
      crane,
      flake-utils,
      git-hooks,
      nixpkgs,
      papo-test-infra,
      rust-overlay,
      self,
      weblounge-client-previous,
      ...
    }:
    flake-utils.lib.eachDefaultSystem (
      system:
      let
        overlays = [ (import rust-overlay) ];
        buildSha = self.rev or "dirty";
        buildTimestamp = toString (self.lastModified or 0);
        pkgs = import nixpkgs { inherit overlays system; };
        rustToolchainWith =
          extraTargets:
          pkgs.rust-bin.stable."1.98.1".minimal.override {
            extensions = [
              "clippy"
              "rust-analyzer"
              "rustfmt"
            ];
            targets = [ "wasm32-unknown-unknown" ] ++ extraTargets;
          };
        rustToolchain = rustToolchainWith [ ];
        devShellRustToolchain = rustToolchainWith (
          pkgs.lib.optionals pkgs.stdenv.hostPlatform.isDarwin [
            "aarch64-apple-ios"
            "aarch64-apple-ios-sim"
          ]
        );
        wasmBindgenCliVersion = "0.2.129";
        wasmBindgenCliSource = pkgs.fetchCrate {
          pname = "wasm-bindgen-cli";
          version = wasmBindgenCliVersion;
          hash = "sha256-pcecKQd7E8Opw6bkFoE569epUi7gh5qpQF1e5PJY6V8=";
        };
        wasmBindgenCli = pkgs.buildWasmBindgenCli {
          version = wasmBindgenCliVersion;
          src = wasmBindgenCliSource;
          cargoDeps = pkgs.rustPlatform.fetchCargoVendor {
            pname = "wasm-bindgen-cli-${wasmBindgenCliVersion}";
            version = wasmBindgenCliVersion;
            src = wasmBindgenCliSource;
            hash = "sha256-vmUrWVU7kPJJxO5qIVeAkwQyWDELO1Z4Z5gitz2kco8=";
          };
        };
        craneLib = (crane.mkLib pkgs).overrideToolchain rustToolchain;
        cargoSource = pkgs.lib.fileset.toSource {
          root = ./.;
          fileset = pkgs.lib.fileset.unions [
            ./Cargo.lock
            ./Cargo.toml
            ./crates
            ./fixtures/notify
            ./fixtures/read-state
            ./fixtures/timeline
          ];
        };
        cargoTestSource = pkgs.lib.fileset.toSource {
          root = ./.;
          fileset = pkgs.lib.fileset.unions [
            ./Cargo.lock
            ./Cargo.toml
            ./app/src
            ./crates
            ./fixtures/notify
            ./fixtures/read-state
            ./fixtures/timeline
          ];
        };
        cargoArgs = {
          src = cargoSource;
          strictDeps = true;
          pname = "weblounge-client-workspace";
          version = "0.1.0";
          cargoLock = ./Cargo.lock;
          outputHashes = {
            "git+https://github.com/luizribeiro/papo?rev=e89e100#e89e100ece632004855a384549adeaab54095ce1" =
              "sha256-UKZhA5gji59XAH5gZtcAIuLVVUd2zRsB8/1tcSsVIJo=";
          };
        };
        cargoArtifacts = craneLib.buildDepsOnly cargoArgs;
        checkCargoArgs = cargoArgs // {
          CARGO_PROFILE = "dev";
        };
        checkCargoArtifacts = craneLib.buildDepsOnly checkCargoArgs;
        pushRelay = craneLib.buildPackage (
          cargoArgs
          // {
            pname = "weblounge-push-relay";
            inherit cargoArtifacts;
            cargoExtraArgs = "--package weblounge-push-relay";
            doCheck = false;
          }
        );
        pushRelayCheck = craneLib.cargoTest (
          checkCargoArgs
          // {
            pname = "weblounge-push-relay-test";
            cargoArtifacts = checkCargoArtifacts;
            cargoTestExtraArgs = "--package weblounge-push-relay";
          }
        );
        pushRelayE2e = craneLib.buildPackage (
          cargoArgs
          // {
            pname = "weblounge-push-relay-e2e";
            inherit cargoArtifacts;
            cargoExtraArgs = "--package weblounge-push-relay --features push-e2e";
            doCheck = false;
          }
        );
        protocolExports = [
          {
            name = "engine";
            example = "export_protocol";
            output = "app/src/engine/generated";
          }
          {
            name = "native-bridge";
            example = "export_bridge";
            output = "app/src/platform/native-bridge/generated";
          }
        ];
        checkProtocolExports =
          {
            outputRoot,
            release ? false,
          }:
          pkgs.lib.concatMapStrings (export: ''
            cargo run${pkgs.lib.optionalString release " --release"} --locked \
              --package weblounge-${export.name} \
              --example ${export.example} -- "${outputRoot}/${export.output}"
            diff --recursive --unified \
              ${export.output} "${outputRoot}/${export.output}"
          '') protocolExports;
        protocolSource = pkgs.lib.fileset.toSource {
          root = ./.;
          fileset = pkgs.lib.fileset.unions (
            [
              ./Cargo.lock
              ./Cargo.toml
              ./crates
            ]
            ++ map (export: ./. + "/${export.output}") protocolExports
          );
        };
        protocolTypes = craneLib.mkCargoDerivation (
          cargoArgs
          // {
            pname = "weblounge-protocol-types";
            src = protocolSource;
            inherit cargoArtifacts;
            doInstallCargoArtifacts = false;
            buildPhaseCargoCommand = checkProtocolExports {
              outputRoot = "$TMPDIR/generated";
              release = true;
            };
            installPhaseCommand = "touch $out";
          }
        );
        engineWasm = craneLib.mkCargoDerivation (
          cargoArgs
          // {
            pname = "weblounge-engine-wasm";
            cargoArtifacts = null;
            doInstallCargoArtifacts = false;
            nativeBuildInputs = [
              pkgs.binaryen
              pkgs.gzip
              wasmBindgenCli
            ];
            buildPhaseCargoCommand = ''
              cargo build --release --package weblounge-engine-wasm \
                --target wasm32-unknown-unknown --locked
            '';
            installPhaseCommand = ''
              mkdir -p $out/bindgen $out/dist
              raw=target/wasm32-unknown-unknown/release/weblounge_engine_wasm.wasm
              cp "$raw" $out/engine.raw.wasm
              wasm-bindgen --target web --out-dir $out/bindgen \
                --out-name engine "$raw"
              wasm-opt -Oz $out/bindgen/engine_bg.wasm -o $out/engine.wasm
              cp $out/bindgen/engine.js $out/engine.js
              cp $out/engine.js $out/dist/engine.js
              cp $out/engine.wasm $out/dist/engine_bg.wasm

              raw_size=$(stat -c %s $out/engine.raw.wasm)
              bindgen_size=$(stat -c %s $out/bindgen/engine_bg.wasm)
              optimized_size=$(stat -c %s $out/engine.wasm)
              gzip_size=$(gzip -9 -n -c $out/engine.wasm | wc -c)
              echo "engine wasm bytes: raw=$raw_size bindgen=$bindgen_size optimized=$optimized_size gzip=$gzip_size"
            '';
          }
        );
        pushPayloadWasm = craneLib.mkCargoDerivation (
          cargoArgs
          // {
            pname = "weblounge-push-payload-wasm";
            cargoArtifacts = null;
            doInstallCargoArtifacts = false;
            nativeBuildInputs = [
              pkgs.binaryen
              wasmBindgenCli
            ];
            buildPhaseCargoCommand = ''
              cargo build --release --package weblounge-push-payload \
                --target wasm32-unknown-unknown --locked
            '';
            installPhaseCommand = ''
              mkdir -p $out/bindgen $out/dist
              raw=target/wasm32-unknown-unknown/release/weblounge_push_payload.wasm
              wasm-bindgen --target no-modules --out-dir $out/bindgen \
                --out-name push-payload "$raw"
              wasm-opt -Oz $out/bindgen/push-payload_bg.wasm -o $out/dist/push-payload_bg.wasm
              cp $out/bindgen/push-payload.js $out/dist/push-payload.js

              optimized_size=$(stat -c %s $out/dist/push-payload_bg.wasm)
              if [ "$optimized_size" -gt 212992 ]; then
                echo "push payload parser exceeds its 208 KiB budget: $optimized_size bytes" >&2
                exit 1
              fi
              echo "push payload parser wasm bytes: optimized=$optimized_size"
            '';
          }
        );
        appSource = pkgs.lib.fileset.toSource {
          root = ./.;
          fileset = pkgs.lib.fileset.unions [
            ./.gitignore
            ./app
            # The release cut reuses the native release's preconditions and version helpers; the app's tests cover both.
            ./apps/tauri/release/plan.mjs
            ./apps/tauri/release/release-version.mjs
            ./apps/tauri/release/release-version.test.mjs
            ./biome.json
            ./fixtures/notify
            ./fixtures/timeline
            ./package.json
            ./pnpm-lock.yaml
            ./pnpm-workspace.yaml
          ];
        };
        pnpmDeps = pkgs.fetchPnpmDeps {
          pname = "weblounge-app";
          version = "0.1.0";
          src = appSource;
          fetcherVersion = 5;
          hash = "sha256-0WxDwoaQk7zqqMVBMjtRGn8Kz0gqcMc4mRoNKR8cols=";
        };
        appRuntimeInputs = [
          pkgs.librsvg
          pkgs.nodejs
          pkgs.pnpm
        ];
        vitestEnvironment = {
          maxWorkers = 4;
          testTimeout = 15000;
        };
        vitestCommand = command: ''
          WEBLOUNGE_VITEST_MAX_WORKERS=${toString vitestEnvironment.maxWorkers} \
            WEBLOUNGE_VITEST_TEST_TIMEOUT=${toString vitestEnvironment.testTimeout} \
            ${command}
        '';
        playwrightCommand = args: ''
          playwright_status=0
          pnpm --filter @weblounge/app e2e ${args} || playwright_status=$?
          if [[ "$playwright_status" -ne 0 ]]; then
            while IFS= read -r -d $'\0' context; do
              echo "Playwright error context: $context"
              head --bytes=32768 "$context"
              echo
            done < <(find app/test-results -type f -name error-context.md -print0)
            exit "$playwright_status"
          fi
        '';
        e2eNetworkRunner = pkgs.writeShellScript "weblounge-e2e-network-run" ''
          ip link set lo up
          ip link add e2e-online type dummy
          ip address add 192.0.2.1/24 dev e2e-online
          ip link set e2e-online up
          ip route add default via 192.0.2.2 dev e2e-online
          exec "$@"
        '';
        e2eNetwork = pkgs.writeShellApplication {
          name = "weblounge-e2e-network";
          runtimeInputs = [
            pkgs.iproute2
            pkgs.util-linux
          ];
          text = ''
            ${builtins.readFile ./app/e2e/e2e-network.sh}
          '';
        };
        e2eNetworkFallbackTest = pkgs.runCommand "weblounge-e2e-network-fallback-test" { } ''
          ${pkgs.bash}/bin/bash ${./app/e2e/e2e-network.test.sh} \
            ${./app/e2e/e2e-network.sh}
          touch $out
        '';
        runE2e = command: ''
          ${pkgs.lib.getExe e2eNetwork} ${e2eNetworkRunner} \
            ${pkgs.runtimeShell} -c ${pkgs.lib.escapeShellArg command}
        '';
        appCheck =
          name: command:
          pkgs.stdenvNoCC.mkDerivation {
            pname = "weblounge-${name}";
            version = "0.1.0";
            src = appSource;
            inherit pnpmDeps;
            nativeBuildInputs = [
              pkgs.nodejs
              pkgs.pnpm
              pkgs.pnpmConfigHook
            ];
            buildPhase = ''
              runHook preBuild
              ${command}
              runHook postBuild
            '';
            installPhase = "touch $out";
          };
        app = pkgs.stdenvNoCC.mkDerivation {
          pname = "weblounge-app";
          version = "0.1.0";
          src = appSource;
          inherit pnpmDeps;
          nativeBuildInputs = appRuntimeInputs ++ [
            pkgs.pnpmConfigHook
          ];
          WEBLOUNGE_ENGINE_WASM_DIR = "${engineWasm}/dist";
          WEBLOUNGE_PUSH_PAYLOAD_WASM_DIR = "${pushPayloadWasm}/dist";
          WEBLOUNGE_BUILD_SHA = buildSha;
          WEBLOUNGE_BUILD_TIMESTAMP = buildTimestamp;
          buildPhase = ''
            runHook preBuild
            pnpm --filter @weblounge/app build
            runHook postBuild
          '';
          installPhase = ''
            cp -r app/dist $out
          '';
          # A flake input has no tags, so the server passes the version describe-version.mjs prints (design 37).
          passthru.withVersion = version: app.overrideAttrs { WEBLOUNGE_VERSION = version; };
        };
        checkApp = app.overrideAttrs {
          # Revision metadata does not change the behavior exercised by CI.
          WEBLOUNGE_BUILD_SHA = "ci";
          WEBLOUNGE_BUILD_TIMESTAMP = "0";
        };
        ciDeps = pkgs.linkFarm "weblounge-ci-deps" [
          {
            name = "app";
            path = checkApp;
          }
          {
            name = "engine-wasm";
            path = engineWasm;
          }
          {
            name = "rust-check-dependencies";
            path = checkCargoArtifacts;
          }
          {
            name = "rust-release-dependencies";
            path = cargoArtifacts;
          }
          {
            name = "push-relay";
            path = pushRelay;
          }
        ];
        e2eApp = checkApp.overrideAttrs {
          WEBLOUNGE_E2E_HARNESS = "1";
          WEBLOUNGE_IRC_ENDPOINT = "ws://127.0.0.1:4173/socket";
          WEBLOUNGE_IRC_NICKNAME = "weblounge";
          WEBLOUNGE_IRC_ACCOUNT = "weblounge";
          WEBLOUNGE_IRC_CHANNEL = "#weblounge-test";
        };
        pushE2eApp = checkApp.overrideAttrs {
          WEBLOUNGE_PUSH_DELIVERY_HARNESS = "1";
        };
        # WebKit lays out a fixed-height line on its primary font's metrics, and
        # when no family of the app's mono stack is installed that font has none,
        # so the e2e fonts must include one of the stack's families.
        liberationMono = pkgs.runCommand "liberation-mono" { } ''
          mkdir -p $out/share/fonts/truetype
          cp ${pkgs.liberation_ttf}/share/fonts/truetype/LiberationMono-*.ttf $out/share/fonts/truetype/
        '';
        # CI builds unsandboxed, so any host font directory or host fontconfig
        # file would make its rendering differ from a sandboxed local run.
        e2eFontsConf = pkgs.writeText "e2e-fonts.conf" ''
          <?xml version="1.0"?>
          <!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
          <fontconfig>
            <cachedir prefix="xdg">fontconfig</cachedir>
            <dir>${pkgs.dejavu_fonts}</dir>
            <dir>${liberationMono}</dir>
          </fontconfig>
        '';
        e2eShardCount = 4;
        # Specs tagged @serial restart Ergo, show fixed names in committed
        # screenshots, sample animation frames that CPU contention drops, or
        # assert wall-clock performance budgets.
        e2eWorkers = 2;
        e2e = pkgs.stdenvNoCC.mkDerivation {
          pname = "weblounge-e2e";
          version = "0.1.0";
          src = appSource;
          inherit pnpmDeps;
          nativeBuildInputs = [
            pkgs.nodejs
            pkgs.pnpm
            pkgs.pnpmConfigHook
            pkgs.fontconfig
            pkgs.curl
            localErgo
          ];
          PLAYWRIGHT_BROWSERS_PATH = "${pkgs.playwright-driver.browsers}";
          PLAYWRIGHT_HOST_PLATFORM_OVERRIDE = "ubuntu-24.04";
          PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "true";
          __EGL_VENDOR_LIBRARY_FILENAMES = "${pkgs.mesa}/share/glvnd/egl_vendor.d/50_mesa.json";
          FONTCONFIG_FILE = e2eFontsConf;
          WEBLOUNGE_APP_DIR = "${e2eApp}";
          WEBLOUNGE_ENGINE_WASM_DIR = "${engineWasm}/dist";
          WEBLOUNGE_E2E_ERGO = "1";
          WEBLOUNGE_E2E_IRC_TARGET = "ws://127.0.0.1:8066";
          WEBLOUNGE_E2E_FORWARDER_URL = "http://127.0.0.1:8091";
          WEBLOUNGE_E2E_SHARD = "unsharded";
          WEBLOUNGE_EXPECTED_BUILD_SHA = "ci";
          buildPhase = ''
            runHook preBuild
            ${runE2e ''
              weblounge-ergo >ergo.log 2>&1 &
              ergo_pid=$!
              node app/e2e/socket-forwarder.mjs >forwarder.log 2>&1 &
              forwarder_pid=$!
              export WEBLOUNGE_ERGO_CONTROL_PID="$ergo_pid"
              trap 'kill "$forwarder_pid" "$ergo_pid" 2>/dev/null || true; wait "$forwarder_pid" "$ergo_pid" 2>/dev/null || true' EXIT
              ready=false
              for _ in $(seq 1 200); do
                if grep --quiet 'local Ergo is ready' ergo.log; then
                  ready=true
                  break
                fi
                if ! kill -0 "$ergo_pid" 2>/dev/null; then
                  cat ergo.log >&2
                  exit 1
                fi
                sleep 0.05
              done
              if [[ "$ready" != true ]]; then
                cat ergo.log >&2
                exit 1
              fi
              forwarder_ready=false
              for _ in $(seq 1 200); do
                if curl --silent --fail http://127.0.0.1:8091/health >/dev/null; then
                  forwarder_ready=true
                  break
                fi
                if ! kill -0 "$forwarder_pid" 2>/dev/null; then
                  cat forwarder.log >&2
                  exit 1
                fi
                sleep 0.05
              done
              if [[ "$forwarder_ready" != true ]]; then
                cat forwarder.log >&2
                exit 1
              fi
              ${playwrightCommand ''--no-deps --shard="$WEBLOUNGE_E2E_SHARD" --grep-invert=@serial --workers=${toString e2eWorkers}''}
              ${playwrightCommand ''--no-deps --shard="$WEBLOUNGE_E2E_SHARD" --grep=@serial --workers=1 --pass-with-no-tests''}
            ''}
            runHook postBuild
          '';
          installPhase = "touch $out";
        };
        e2eShards = builtins.listToAttrs (
          map (shard: {
            name = "e2e-${toString shard}-of-${toString e2eShardCount}";
            value = e2e.overrideAttrs {
              pname = "weblounge-e2e-${toString shard}-of-${toString e2eShardCount}";
              WEBLOUNGE_E2E_SHARD = "${toString shard}/${toString e2eShardCount}";
            };
          }) (pkgs.lib.range 1 e2eShardCount)
        );
        e2eDev = pkgs.stdenvNoCC.mkDerivation {
          pname = "weblounge-e2e-dev";
          version = "0.1.0";
          src = appSource;
          inherit pnpmDeps;
          nativeBuildInputs = appRuntimeInputs ++ [
            pkgs.pnpmConfigHook
            pkgs.fontconfig
          ];
          PLAYWRIGHT_BROWSERS_PATH = "${pkgs.playwright-driver.browsers}";
          PLAYWRIGHT_HOST_PLATFORM_OVERRIDE = "ubuntu-24.04";
          PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "true";
          __EGL_VENDOR_LIBRARY_FILENAMES = "${pkgs.mesa}/share/glvnd/egl_vendor.d/50_mesa.json";
          FONTCONFIG_FILE = e2eFontsConf;
          WEBLOUNGE_ENGINE_WASM_DIR = "${engineWasm}/dist";
          WEBLOUNGE_E2E_DEV = "1";
          buildPhase = ''
            runHook preBuild
            ${runE2e (playwrightCommand "")}
            runHook postBuild
          '';
          installPhase = "touch $out";
        };
        previousApp = weblounge-client-previous.packages.${system}.app;
        upgradeE2e = pkgs.stdenvNoCC.mkDerivation {
          pname = "weblounge-upgrade-e2e";
          version = "0.1.0";
          src = appSource;
          inherit pnpmDeps;
          nativeBuildInputs = [
            pkgs.nodejs
            pkgs.pnpm
            pkgs.pnpmConfigHook
            pkgs.fontconfig
          ];
          PLAYWRIGHT_BROWSERS_PATH = "${pkgs.playwright-driver.browsers}";
          PLAYWRIGHT_HOST_PLATFORM_OVERRIDE = "ubuntu-24.04";
          PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "true";
          __EGL_VENDOR_LIBRARY_FILENAMES = "${pkgs.mesa}/share/glvnd/egl_vendor.d/50_mesa.json";
          FONTCONFIG_FILE = e2eFontsConf;
          WEBLOUNGE_APP_DIR = "${e2eApp}";
          WEBLOUNGE_ENGINE_WASM_DIR = "${engineWasm}/dist";
          WEBLOUNGE_E2E_APP_ONLY = "1";
          WEBLOUNGE_PREVIOUS_APP_DIR = "${previousApp}";
          WEBLOUNGE_PREVIOUS_BUILD_SHA = weblounge-client-previous.shortRev;
          buildPhase = ''
            runHook preBuild
            pnpm --filter @weblounge/app e2e \
              --project=chromium service-worker.spec.ts
            runHook postBuild
          '';
          installPhase = "touch $out";
        };
        pushE2eHarness = pkgs.stdenvNoCC.mkDerivation {
          pname = "weblounge-push-e2e-harness";
          version = "0.1.0";
          src = appSource;
          inherit pnpmDeps;
          nativeBuildInputs = [
            pkgs.nodejs
            pkgs.pnpm
            pkgs.pnpmConfigHook
          ];
          buildPhase = "true";
          installPhase = ''
            mkdir -p $out
            cp -r app node_modules package.json pnpm-lock.yaml pnpm-workspace.yaml $out/
          '';
        };
        pushE2e = pkgs.lib.makeOverridable (import ./nix/push-e2e.nix) {
          checkApp = pushE2eApp;
          inherit
            e2eFontsConf
            ergochat
            papo-test-infra
            pkgs
            previousApp
            pushE2eHarness
            pushRelayE2e
            ;
        };
        cargoHook = name: command: {
          enable = true;
          entry = "${
            pkgs.writeShellApplication {
              inherit name;
              runtimeInputs = [ rustToolchain ];
              text = command;
            }
          }/bin/${name}";
          files = "(^|/)(Cargo\\.(toml|lock)|.*\\.rs)$";
          pass_filenames = false;
        };
        # `tauri ios init` writes this project; keeping its output verbatim lets a re-init diff cleanly.
        generatedXcodeProject = "^apps/tauri/gen/apple/";
        offlineHooks = {
          check-merge-conflicts.enable = true;
          end-of-file-fixer = {
            enable = true;
            excludes = [ generatedXcodeProject ];
          };
          trim-trailing-whitespace = {
            enable = true;
            excludes = [ generatedXcodeProject ];
          };
          nixfmt.enable = true;
          deadnix = {
            enable = true;
            settings = {
              noLambdaArg = true;
              noLambdaPatternNames = true;
            };
          };
          check-toml.enable = true;
          actionlint.enable = true;
          biome = {
            enable = true;
            settings.flags = "--no-errors-on-unmatched";
            types_or = [
              "javascript"
              "jsx"
              "ts"
              "tsx"
              "json"
              "xml"
            ];
          };
          yamllint = {
            enable = true;
            excludes = [
              "^pnpm-lock\\.yaml$"
              generatedXcodeProject
            ];
          };
        };
        projectHooks = {
          rustfmt-check = cargoHook "rustfmt-check" "cargo fmt --all -- --check";
          clippy-check = cargoHook "clippy-check" (
            "cargo clippy --workspace --all-targets --locked -- -D warnings"
          );
          tsc = {
            enable = true;
            entry = "${
              pkgs.writeShellApplication {
                name = "tsc-hook";
                runtimeInputs = [
                  pkgs.nodejs
                  pkgs.pnpm
                ];
                text = "pnpm typecheck";
              }
            }/bin/tsc-hook";
            files = "(^|/)(app/.*\\.tsx?|package\\.json|pnpm-lock\\.yaml)$";
            pass_filenames = false;
          };
          pnpm-deps-hash = {
            enable = true;
            entry = "${
              pkgs.writeShellApplication {
                name = "pnpm-deps-hash-hook";
                runtimeInputs = [ pkgs.gnused ];
                text = ''
                  expected=$(nix eval --raw .#pnpm-deps.outputHash)
                  build_output=$(nix build --no-link .#pnpm-deps-probe 2>&1 || true)
                  got=$(printf '%s\n' "$build_output" | sed -n 's/.*got: *\(sha256-[^ ]*\).*/\1/p' | tail -n 1)
                  if [ -z "$got" ]; then
                    echo "Could not compute the pnpm dependency hash." >&2
                    exit 1
                  fi
                  if [ "$got" != "$expected" ]; then
                    echo "flake.nix pnpmDeps hash is stale: replace $expected with $got" >&2
                    exit 1
                  fi
                '';
              }
            }/bin/pnpm-deps-hash-hook";
            files = "(^|/)(package\\.json|pnpm-lock\\.yaml|pnpm-workspace\\.yaml)$";
            pass_filenames = false;
          };
          test-wait-policy = {
            enable = true;
            entry = "${pkgs.nodejs}/bin/node app/scripts/test-wait-policy.ts";
            files = "^app/(e2e/.*\\.tsx?|playwright\\.config\\.ts)$";
          };
          platform-boundary-policy = {
            enable = true;
            entry = "${pkgs.nodejs}/bin/node app/scripts/platform-boundary-policy.ts";
            files = "^app/src/.*\\.(css|tsx?)$";
          };
          protocol-types = {
            enable = true;
            entry = "${
              pkgs.writeShellApplication {
                name = "protocol-types-hook";
                runtimeInputs = [
                  rustToolchain
                  pkgs.diffutils
                ];
                text = ''
                  generated="$(mktemp -d)"
                  trap 'rm -rf -- "$generated"' EXIT
                ''
                + checkProtocolExports { outputRoot = "$generated"; };
              }
            }/bin/protocol-types-hook";
            files = "(^|/)(Cargo\\.(toml|lock)|crates/ts-export/src/.*\\.rs|${
              pkgs.lib.concatMapStringsSep "|" (
                export:
                "crates/${pkgs.lib.escapeRegex export.name}/(src|examples)/.*\\.rs|${pkgs.lib.escapeRegex export.output}/.*\\.ts"
              ) protocolExports
            })$";
            pass_filenames = false;
          };
        };
        hooks = git-hooks.lib.${system}.run {
          src = ./.;
          hooks = offlineHooks // projectHooks;
        };
        preCommitCheck = git-hooks.lib.${system}.run {
          src = ./.;
          hooks = offlineHooks;
        };
        ergochat = import ./nix/ergochat.nix { inherit pkgs; };
        localErgo = import ./nix/ergo.nix { inherit ergochat pkgs; };
        webloungeErgo = import ./nix/ergo-weblounge.nix { inherit ergochat pkgs; };
        ergoIntegration = craneLib.mkCargoDerivation (
          checkCargoArgs
          // {
            pname = "weblounge-ergo-integration";
            cargoArtifacts = checkCargoArtifacts;
            doInstallCargoArtifacts = false;
            nativeBuildInputs = [
              localErgo
              webloungeErgo
            ];
            buildPhaseCargoCommand = ''
              ergo_pids=()
              trap 'kill "''${ergo_pids[@]}" 2>/dev/null || true; wait "''${ergo_pids[@]}" 2>/dev/null || true' EXIT
              start_ergo() {
                local launcher="$1" ready_line="$2"
                "$launcher" >"$launcher.log" 2>&1 &
                local pid=$!
                ergo_pids+=("$pid")
                for _ in $(seq 1 200); do
                  if grep --quiet "$ready_line" "$launcher.log"; then
                    return
                  fi
                  if ! kill -0 "$pid" 2>/dev/null; then
                    break
                  fi
                  sleep 0.05
                done
                cat "$launcher.log" >&2
                exit 1
              }
              start_ergo weblounge-ergo 'local Ergo is ready'
              start_ergo weblounge-ergo-weblounge 'production-profile Ergo is ready'
              WEBLOUNGE_ERGO_URL=ws://127.0.0.1:8067 \
                cargo test --locked --package weblounge-engine \
                  --test ergo -- --nocapture
              WEBLOUNGE_ERGO_PRODUCTION_URL=ws://127.0.0.1:8070 \
                cargo test --locked --package weblounge-engine \
                  --test ergo -- --nocapture --exact --test-threads=1 \
                    production_profile_keeps_notify_rules_on_the_server \
                    production_profile_open_panel_lists_channels_and_confirms_always_on_nicks
              # The test passes without connecting when its URL is missing.
              grep --quiet 'Client connected \[weblounge\]' weblounge-ergo-weblounge.log
            '';
            installPhaseCommand = "touch $out";
          }
        );
      in
      {
        checks = {
          pre-commit = preCommitCheck;
          rustfmt = craneLib.cargoFmt cargoArgs;
          clippy = craneLib.cargoClippy (
            checkCargoArgs
            // {
              cargoArtifacts = checkCargoArtifacts;
              cargoClippyExtraArgs = "--workspace --all-targets -- -D warnings";
            }
          );
          cargo-test = craneLib.cargoTest (
            checkCargoArgs
            // {
              src = cargoTestSource;
              cargoArtifacts = checkCargoArtifacts;
              cargoTestExtraArgs = "--workspace";
            }
          );
          ergo-integration = ergoIntegration;
          notify-rules-fixture = import ./nix/notify-rules-fixture.nix { inherit ergochat pkgs; };
          protocol-types = protocolTypes;
          # The desktop package builds only on macOS, so Linux CI checks here that its fileset holds every path dependency.
          desktop-source =
            let
              inherit
                (import ./nix/desktop.nix {
                  inherit pkgs rustToolchain;
                  release = false;
                })
                src
                ;
            in
            pkgs.runCommand "desktop-source-check" { nativeBuildInputs = [ rustToolchain ]; } ''
              cd ${src}/apps/tauri
              CARGO_HOME="$TMPDIR/cargo" cargo metadata --no-deps --offline --format-version 1 >/dev/null
              touch $out
            '';
          push-e2e = pushE2e;
          push-relay-build = pushRelay;
          push-relay-test = pushRelayCheck;
          wasm = engineWasm;
          push-payload-wasm = pushPayloadWasm;
          app-build = checkApp;
          e2e-network-fallback = e2eNetworkFallbackTest;
          e2e-dev = e2eDev;
          upgrade-e2e = upgradeE2e;
          biome = appCheck "biome" "${pkgs.biome}/bin/biome check .";
          tsc = appCheck "tsc" "${pkgs.pnpm}/bin/pnpm typecheck";
          vitest = appCheck "vitest" (vitestCommand "${pkgs.pnpm}/bin/pnpm test");
        }
        // e2eShards;
        formatter = pkgs.nixfmt-tree;
        packages = {
          inherit app;
          previous-app = previousApp;
          ci-deps = ciDeps;
          engine-wasm = engineWasm;
          push-payload-wasm = pushPayloadWasm;
          ergo-weblounge = webloungeErgo;
          pnpm-deps = pnpmDeps;
          pnpm-deps-probe = pnpmDeps.overrideAttrs { outputHash = pkgs.lib.fakeHash; };
          push-relay = pushRelay;
          push-e2e = pushE2e;
        }
        // pkgs.lib.optionalAttrs pkgs.stdenv.hostPlatform.isDarwin rec {
          desktop = pkgs.lib.makeOverridable (import ./nix/desktop.nix) {
            inherit pkgs rustToolchain;
            release = true;
          };
          desktop-dev = import ./nix/desktop.nix {
            inherit pkgs rustToolchain;
            release = false;
          };
          desktop-dmg = import ./nix/desktop-dmg.nix { inherit pkgs desktop; };
        };
        apps.ergo = {
          type = "app";
          program = pkgs.lib.getExe localErgo;
        };
        apps.ergo-weblounge = {
          type = "app";
          program = pkgs.lib.getExe webloungeErgo;
        };
        devShells.default = pkgs.mkShell {
          PLAYWRIGHT_BROWSERS_PATH = "${pkgs.playwright-driver.browsers}";
          PLAYWRIGHT_HOST_PLATFORM_OVERRIDE = "ubuntu-24.04";
          PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "true";
          __EGL_VENDOR_LIBRARY_FILENAMES = "${pkgs.mesa}/share/glvnd/egl_vendor.d/50_mesa.json";
          packages = [
            devShellRustToolchain
            wasmBindgenCli
            pkgs.binaryen
            pkgs.biome
          ]
          ++ appRuntimeInputs
          ++ pkgs.lib.optionals pkgs.stdenv.hostPlatform.isDarwin [
            pkgs.cargo-tauri
            pkgs.cocoapods
            pkgs.xcodegen
          ]
          ++ hooks.enabledPackages;
          inherit (hooks) shellHook;
        };
      }
    );
}
