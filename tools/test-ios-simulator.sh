#!/bin/bash
# Creates and deletes its own simulator. It does not test LiDAR or a physical phone.
set -euo pipefail
case "$(uname -s)" in Darwin) ;; *) echo 'This test needs macOS and Xcode.'; exit 1;; esac
command -v xcodegen >/dev/null || { echo 'Install XcodeGen before running this check.'; exit 1; }
task_dir=$(mktemp -d "${TMPDIR:-/tmp}/houseos-ios-ci.XXXXXX")
sim_id=''
web_pid=''
cleanup() {
  if [[ -n "$web_pid" ]]; then kill "$web_pid" 2>/dev/null || true; fi
  if [[ -n "$sim_id" ]]; then xcrun simctl shutdown "$sim_id" >/dev/null 2>&1 || true; xcrun simctl delete "$sim_id" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT INT TERM
mkdir -p "$task_dir/ios" "$task_dir/web" "$task_dir/test"
cp -R ios/. "$task_dir/ios/"
cp web/core.js "$task_dir/web/core.js"
cp test/iphone-scan.json "$task_dir/test/iphone-scan.json"
echo 'Generating the iOS project.'
xcodegen generate --spec "$task_dir/ios/project.yml" --project "$task_dir/ios" > "$task_dir/generate.log" 2>&1
runtime=$(xcrun simctl list runtimes --json | python3 -c 'import json,sys; a=[r for r in json.load(sys.stdin)["runtimes"] if r.get("isAvailable") and (r.get("platform")=="iOS" or ".iOS-" in r.get("identifier",""))]; assert a,"No iOS simulator runtime"; print(sorted(a,key=lambda r:tuple(int(v) for v in r["version"].split(".")))[-1]["identifier"])')
device_type=$(xcrun simctl list devicetypes --json | python3 -c 'import json,sys; a=[d for d in json.load(sys.stdin)["devicetypes"] if d["name"].startswith("iPhone")]; assert a,"No iPhone simulator type"; print(next((d["identifier"] for d in a if d["name"]=="iPhone 17 Pro"),a[-1]["identifier"]))')
sim_id=$(xcrun simctl create 'HouseOS CI verification' "$device_type" "$runtime")
echo 'Booting a fresh iOS simulator.'
xcrun simctl boot "$sim_id"
xcrun simctl bootstatus "$sim_id" -b > "$task_dir/boot.log" 2>&1
port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()')
env -u ANTHROPIC_API_KEY -u AI_PROXY_URL -u AI_PROXY_TOKEN -u CONVEX_URL PORT="$port" AI=off node server.js > "$task_dir/server.log" 2>&1 &
web_pid=$!
export TEST_RUNNER_HOUSEOS_URL="http://localhost:$port/?showroom"
echo 'Running iOS unit and UI tests against the local web app.'
if ! xcodebuild -project "$task_dir/ios/RoomMakeover.xcodeproj" -scheme RoomMakeover -destination "platform=iOS Simulator,id=$sim_id" -derivedDataPath "$task_dir/DerivedData" CODE_SIGNING_ALLOWED=NO test > "$task_dir/test.log" 2>&1; then
  echo 'iOS simulator test failed:'
  grep -E 'error:|failed|Failed|TEST FAILED|Executed .* tests|XCTSkip' "$task_dir/test.log" | tail -40 || true
  grep -A 80 'Accessibility hierarchy:' "$task_dir/test.log" | tail -80 || true
  exit 1
fi
grep -E 'Executed [0-9]+ tests|TEST SUCCEEDED|skipped' "$task_dir/test.log" | tail -20 || true
echo 'iOS simulator tests passed. No physical device or LiDAR was tested.'
