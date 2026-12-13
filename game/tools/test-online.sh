# Start isolated loopback infrastructure. Run from the game directory.
set -eu
work=$(mktemp -d)
trap 'kill $(jobs -p) 2>/dev/null || true; rm -rf "$work"' EXIT
D=tools
export VITE_TEST_RPC=http://127.0.0.1:7788/
export VITE_TEST_ICE='{"iceServers":[]}'
if [ "${TURN:-0}" = 1 ];then
 node -e 'const Turn=require("node-turn");new Turn({authMech:"long-term",credentials:{guest:"testonly"},realm:"127.0.0.1",listeningIps:["127.0.0.1"],relayIps:["127.0.0.1"]}).start()' >"$work/turn" 2>&1 &
 export VITE_TEST_ICE='{"iceServers":[{"urls":"turn:127.0.0.1:3478?transport=udp","username":"guest","credential":"testonly"}],"iceTransportPolicy":"relay"}'
if [ "${STUN:-0}" = 1 ];then export VITE_TEST_ICE='{"iceServers":[{"urls":"stun:127.0.0.1:3478"}]}' ;fi
fi
node $D/test-online-db.mjs >"$work/db" 2>&1 &
node node_modules/vite/bin/vite.js --port 6161 --host 127.0.0.1 > "$work/vite" 2>&1 &
sleep 3
for pid in $(jobs -p); do kill -0 "$pid"; done
if [ "$1" = "rpc" ]; then node tools/test-online-rpc.mjs; else python -u "$@"; fi
