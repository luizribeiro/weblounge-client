{ ergochat, pkgs }:

let
  account = "weblounge";
  password = "weblounge-test";
  botAccount = "weblounge-bot";
  botPassword = "weblounge-bot-test";
  apiToken = "weblounge-local-api-token";
  # Must match app/e2e/fake-filehost-server.mjs and E2E_FILEHOST_ORIGIN in app/csp.ts.
  fakeFilehost = "https://127.0.0.1:4175";
  motd = pkgs.writeText "weblounge-ergo.motd" (
    builtins.concatStringsSep "\n" [
      "Welcome to the WebLounge local test network."
      "This server exists for automated tests only."
      "Channels are disposable and history keeps 100 messages."
      "NickServ and ChanServ are online."
      "Accounts are created by the test fixtures."
      "Have a good test run."
    ]
  );
  # Stands for any IRC network, where nicks can differ from accounts and users quit, so always-on stays opt-in.
  config = pkgs.runCommand "weblounge-ergo.yaml" { nativeBuildInputs = [ pkgs.yq-go ]; } ''
    ${pkgs.lib.getExe ergochat} defaultconfig > "$out"
    yq --inplace '
      .network.name = "WebLoungeLocal" |
      .server.name = "irc.localhost" |
      .server.listeners = {
        "127.0.0.1:6667": null,
        "127.0.0.1:8067": {"websocket": true}
      } |
      .server.websockets.allowed-origins = [] |
      .server.motd = "${motd}" |
      .server.additional-isupport = {"draft/FILEHOST": "${fakeFilehost}/upload"} |
      .accounts.registration.enabled = false |
      .accounts.require-sasl.enabled = true |
      .accounts.require-sasl.exempted = [] |
      .accounts.login-throttling.enabled = false |
      .accounts.nick-reservation.force-nick-equals-account = false |
      .accounts.multiclient.always-on = "opt-in" |
      .channels.max-channels-per-client = 8 |
      .history.enabled = true |
      .history.chathistory-maxmessages = 100 |
      .history.znc-maxmessages = 100 |
      .history.persistent.enabled = false |
      .history.retention.allow-individual-delete = true |
      .history.tagmsg-storage.whitelist += ["+draft/unreact", "+unreact"] |
      .metadata.private-key-prefixes = ["weblounge.org/"] |
      .languages.enabled = false |
      .api.enabled = true |
      .api.listener = "127.0.0.1:8089" |
      .api.bearer-tokens = ["${apiToken}"]
    ' "$out"
  '';
in
pkgs.writeShellApplication {
  name = "weblounge-ergo";
  runtimeInputs = [
    pkgs.coreutils
    pkgs.curl
    ergochat
    pkgs.jq
    pkgs.util-linux
  ];
  text = ''
    state_dir="$(mktemp -d -t weblounge-ergo.XXXXXXXX)"
    server_pid=""
    restart_requested=false
    resume_requested=false
    resume_wait_pid=""

    start_server() {
      ergo run --conf ${config} &
      server_pid="$!"
    }

    # The EXIT trap invokes this function indirectly.
    # shellcheck disable=SC2329
    cleanup() {
      set +e
      if [[ -n "$server_pid" ]] && kill -0 "$server_pid" 2>/dev/null; then
        kill "$server_pid"
        wait "$server_pid"
      fi
      if [[ -n "$resume_wait_pid" ]] && kill -0 "$resume_wait_pid" 2>/dev/null; then
        kill "$resume_wait_pid"
        wait "$resume_wait_pid"
      fi
      rm -rf -- "$state_dir"
    }
    request_restart() {
      restart_requested=true
      resume_requested=false
      if [[ -n "$server_pid" ]] && kill -0 "$server_pid" 2>/dev/null; then
        kill "$server_pid"
        flock --timeout 5 ircd.lock true
        wait "$server_pid" || true
      fi
    }
    resume_restart() {
      resume_requested=true
      if [[ -n "$resume_wait_pid" ]] && kill -0 "$resume_wait_pid" 2>/dev/null; then
        kill "$resume_wait_pid"
      fi
    }
    trap cleanup EXIT
    trap 'exit 130' INT TERM HUP
    trap request_restart USR1
    trap resume_restart USR2

    cd "$state_dir"
    start_server

    account_created=false
    bot_created=false
    for _ in $(seq 1 100); do
      if ! kill -0 "$server_pid" 2>/dev/null; then
        echo "Ergo exited before its test account was created" >&2
        exit 1
      fi

      if [[ "$account_created" != true ]]; then
        account_response="$(curl --silent --show-error \
          --header 'Authorization: Bearer ${apiToken}' \
          --header 'Content-Type: application/json' \
          --data '{"accountName":"${account}","passphrase":"${password}"}' \
          http://127.0.0.1:8089/v1/saregister 2>/dev/null || true)"
        if jq --exit-status '.success == true' <<<"$account_response" >/dev/null 2>&1; then
          account_created=true
        fi
      fi
      if [[ "$bot_created" != true ]]; then
        bot_response="$(curl --silent --show-error \
          --header 'Authorization: Bearer ${apiToken}' \
          --header 'Content-Type: application/json' \
          --data '{"accountName":"${botAccount}","passphrase":"${botPassword}"}' \
          http://127.0.0.1:8089/v1/saregister 2>/dev/null || true)"
        if jq --exit-status '.success == true' <<<"$bot_response" >/dev/null 2>&1; then
          bot_created=true
        fi
      fi
      if [[ "$account_created" == true && "$bot_created" == true ]]; then
        break
      fi
      sleep 0.05
    done

    if [[ "$account_created" != true || "$bot_created" != true ]]; then
      echo "Could not create the local Ergo test accounts" >&2
      exit 1
    fi
    printf '\nWebLounge local Ergo is ready\n'
    printf '  IRC:      irc://127.0.0.1:6667\n'
    printf '  WebSocket: ws://127.0.0.1:8067\n'
    printf '  SASL user: %s\n' '${account}'
    printf '  password:  %s\n\n' '${password}'
    printf '  bot user:  %s\n' '${botAccount}'
    printf '  password:  %s\n\n' '${botPassword}'

    while true; do
      set +e
      wait "$server_pid"
      status="$?"
      set -e
      if [[ "$restart_requested" == true ]]; then
        server_pid=""
        tail --follow=name /dev/null &
        resume_wait_pid="$!"
        if [[ "$resume_requested" != true ]]; then
          set +e
          wait "$resume_wait_pid"
          set -e
        fi
        if kill -0 "$resume_wait_pid" 2>/dev/null; then
          kill "$resume_wait_pid"
          wait "$resume_wait_pid" || true
        fi
        resume_wait_pid=""
        start_server
        ready=false
        for _ in $(seq 1 100); do
          if curl --silent --output /dev/null http://127.0.0.1:8089/; then
            ready=true
            break
          fi
          if ! kill -0 "$server_pid" 2>/dev/null; then
            echo "Ergo exited while restarting" >&2
            exit 1
          fi
          sleep 0.05
        done
        if [[ "$ready" != true ]]; then
          echo "Ergo did not become ready after restart" >&2
          exit 1
        fi
        echo "WebLounge local Ergo restarted"
        restart_requested=false
        resume_requested=false
        continue
      fi
      server_pid=""
      exit "$status"
    done
  '';
}
