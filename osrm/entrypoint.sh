#!/bin/bash
# Loads the roads and paths of OSRM_BBOX from OpenStreetMap (Overpass API), prepares
# them once for walking and driving, then serves both. The result stays in /data;
# a new area or OSRM version prepares it again. To refresh the map, empty /data.
set -euo pipefail

BBOX="${OSRM_BBOX:-}"
OVERPASS="${OVERPASS_URL:-https://overpass-api.de/api/interpreter}"

fail() {
  echo "osrm: $*" >&2
  # The container restarts at once; do not hammer the public map server.
  sleep 60
  exit 1
}

number='-?[0-9]+(\.[0-9]+)?'
[[ "$BBOX" =~ ^$number,$number,$number,$number$ ]] || fail "OSRM_BBOX fehlt oder ist ungültig (Süd,West,Nord,Ost)"

key="$(echo "$BBOX $(osrm-routed --version 2>&1)" | sha256sum | cut -c1-16)"
dir="/data/$key"

if [ ! -f "$dir/ready" ]; then
  work="/data/work"
  rm -rf "$work"
  mkdir -p "$work"
  echo "osrm: lade Wegnetz für $BBOX"
  # Only what routing needs: ways with their points, and turn restrictions.
  query="[out:xml][timeout:180][bbox:$BBOX];way[highway]->.w;rel(bw.w)[type=restriction]->.r;(.w;node(w.w);.r;);out body;"
  curl -fsS --retry 5 --retry-delay 20 --retry-all-errors --max-time 300 -A 'osrm-region-loader' \
    --data-urlencode "data=$query" -o "$work/region.osm" "$OVERPASS" || fail "Download fehlgeschlagen"
  # Overpass reports a timeout inside an otherwise fine answer.
  if grep -q '<remark>' "$work/region.osm" || ! grep -q '<way ' "$work/region.osm" || ! tail -c 200 "$work/region.osm" | grep -q '</osm>'; then
    fail "Antwort unvollständig oder ohne Wege"
  fi
  for profile in foot car; do
    echo "osrm: bereite Profil $profile vor"
    mv "$work/region.osm" "$work/$profile.osm"
    osrm-extract -p "/opt/$profile.lua" "$work/$profile.osm" > "$work/log" 2>&1 || { cat "$work/log"; fail "osrm-extract ($profile)"; }
    osrm-partition "$work/$profile.osrm" > "$work/log" 2>&1 || { cat "$work/log"; fail "osrm-partition ($profile)"; }
    osrm-customize "$work/$profile.osrm" > "$work/log" 2>&1 || { cat "$work/log"; fail "osrm-customize ($profile)"; }
    mv "$work/$profile.osm" "$work/region.osm"
  done
  rm -f "$work/region.osm" "$work/log"
  touch "$work/ready"
  # Replaces the data of an earlier area or version.
  find /data -mindepth 1 -maxdepth 1 -type d ! -name work ! -name lost+found -exec rm -rf {} +
  mv "$work" "$dir"
fi

# 301 points: the most the backend asks for (start and 300 stops).
osrm-routed --algorithm mld --max-table-size 301 --port 5000 "$dir/foot.osrm" &
osrm-routed --algorithm mld --max-table-size 301 --port 5001 "$dir/car.osrm" &
trap 'kill $(jobs -p) 2>/dev/null; wait; exit 0' TERM INT
# If one of them ends, end the container, so it is restarted as a whole.
wait -n
exit 1
