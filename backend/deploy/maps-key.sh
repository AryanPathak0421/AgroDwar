#!/bin/bash
# Run on the server as root: saves the Google Maps key of the server. The key is not shown.
set -e
env=/opt/agroDwar/backend.env
echo "Paste the Google key for the SERVER, then Enter (nothing shows while you paste):"
read -rs key
key=${key//[[:space:]]/}
if ! [[ $key =~ ^AIza[A-Za-z0-9_-]{35}$ ]]; then
  echo "Not saved: this is not a Google key."
  exit 1
fi
if grep -qxF "MAPS_API_KEY=$key" "$env"; then
  echo "Nothing changed: this is the key that the server already has. Copy the NEW one."
  exit 1
fi
try=$(curl -s -m 15 "https://maps.googleapis.com/maps/api/geocode/json?latlng=28.6129,77.2295&key=$key" | grep -o '"status" : "[A-Z_]*"' || true)
if [ "$try" != '"status" : "OK"' ]; then
  echo "Not saved: Google does not accept this key here ($try). The old key stays."
  exit 1
fi
try=$(curl -s -m 15 -H "X-Goog-Api-Key: $key" -H 'Content-Type: application/json' -d '{"input":"India Gate"}' https://places.googleapis.com/v1/places:autocomplete | grep -c placePrediction || true)
if [ "$try" = 0 ]; then
  echo "Not saved: Places API (New) is not allowed for this key. The old key stays."
  exit 1
fi
umask 077
grep -v '^MAPS_API_KEY=' "$env" > "$env.new"
echo "MAPS_API_KEY=$key" >> "$env.new"
mv "$env.new" "$env"
systemctl restart agrodwar
sleep 3
systemctl is-active --quiet agrodwar && echo "SAVED. The server uses this key now."
