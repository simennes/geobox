set hostURL to "http://127.0.0.1:3002"
set statusURL to hostURL & "/api/launcher-status"
set projectRoot to "/Users/SIMEN/Documents/Geobox"
set serviceLabel to "local.geobox.game"

try
	set serverStatus to do shell script "/usr/bin/curl -fsS --max-time 1 " & quoted form of statusURL & " 2>/dev/null || true"
	if serverStatus is not "{\"launchedByApp\":true}" then
		set portOwner to do shell script "/usr/sbin/lsof -nP -iTCP:3002 -sTCP:LISTEN 2>/dev/null || true"
		if portOwner is not "" then error "Port 3002 is already in use. Close the other service and try again."
		do shell script "/bin/launchctl remove " & quoted form of serviceLabel & " 2>/dev/null || true"
		set serverCommand to "/usr/bin/env PORT=3002 GEOBOX_LAUNCHER=1 /opt/homebrew/bin/node " & quoted form of (projectRoot & "/node_modules/tsx/dist/cli.mjs") & " " & quoted form of (projectRoot & "/src/server/index.ts")
		do shell script "/bin/launchctl submit -l " & quoted form of serviceLabel & " -o /tmp/geobox-launcher.log -e /tmp/geobox-launcher.log -- " & serverCommand
		repeat 120 times
			delay 0.5
			set serverStatus to do shell script "/usr/bin/curl -fsS --max-time 1 " & quoted form of statusURL & " 2>/dev/null || true"
			if serverStatus is "{\"launchedByApp\":true}" then exit repeat
		end repeat
		if serverStatus is not "{\"launchedByApp\":true}" then error "Geobox could not start. Check /tmp/geobox-launcher.log for details."
	end if
	open location hostURL
on error errorMessage
	display dialog errorMessage buttons {"OK"} default button "OK" with icon stop
end try