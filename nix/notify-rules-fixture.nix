# Ergo's irc/notifyrules owns the notification-rules fixture; our copy must match the one in the
# Ergo the tests run.
{ ergochat, pkgs }:
let
  ergoSource = pkgs.srcOnly ergochat;
  upstream = "${ergoSource}/irc/notifyrules/testdata";
  copies = ../crates/notify-rules/tests/fixtures;
in
pkgs.runCommand "notify-rules-fixture-check" { } ''
  same_as_ergo() {
    diff -u "${upstream}/$1" "${copies}/$1" || {
      echo "crates/notify-rules/tests/fixtures/$1 differs from the test Ergo's irc/notifyrules/testdata" >&2
      exit 1
    }
  }
  same_as_ergo cases.json
  same_as_ergo README.md
  touch $out
''
