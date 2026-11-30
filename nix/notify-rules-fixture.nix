# Ergo's irc/notifyrules owns the notification-rules fixture; our copy must match it at the pinned commit.
{ pkgs }:
let
  rev = "890bed14e9b19a41f5a438258fe77c5e06923daf";
  pinned =
    name: hash:
    pkgs.fetchurl {
      url = "https://raw.githubusercontent.com/luizribeiro/ergo/${rev}/irc/notifyrules/testdata/${name}";
      inherit hash;
    };
  cases = pinned "cases.json" "sha256-uMom1HBuQ/twzYRXmabV38JuHVFyRdpiAIdZqV4uN80=";
  readme = pinned "README.md" "sha256-4Mb3dazt0otnppcfHwoBIQeM82v/4KVt9CUl3sat0l0=";
  copies = ../crates/notify-rules/tests/fixtures;
in
pkgs.runCommand "notify-rules-fixture-check" { } ''
  same_as_pinned() {
    diff -u "$1" "${copies}/$2" || {
      echo "crates/notify-rules/tests/fixtures/$2 differs from luizribeiro/ergo at ${rev}" >&2
      exit 1
    }
  }
  same_as_pinned ${cases} cases.json
  same_as_pinned ${readme} README.md
  touch $out
''
