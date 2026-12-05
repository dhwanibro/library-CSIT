#!/bin/bash
# Double-click to run the demo dashboard (sample data, no server or internet needed).
# Close this window to stop it.
cd "$(dirname "$0")/dist-demo" || exit 1
PORT=4321
( sleep 1; open "http://localhost:$PORT/" ) &
echo "Library Analytics demo running at http://localhost:$PORT  (close this window to stop)"
python3 -m http.server $PORT
