# Ergo's irc/notifyrules owns the notification-rules fixture; our copy must match it at the pinned commit.
{ pkgs }:
let
  rev = "131ef8e37dc8e21bd31317cbc922054e21233098";
  pinned =
    name: hash:
    pkgs.fetchurl {
      url = "https://raw.githubusercontent.com/luizribeiro/ergo/${rev}/irc/notifyrules/testdata/${name}";
      inherit hash;
    };
  cases = pinned "cases.json" "sha256-Z3fl1GdhMoGJ30FzpfPKrDksPKOhTrIhcjKReFu8+xM=";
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
