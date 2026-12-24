#!/bin/sh
# NOAA 186534_0118261858396 · source 14204 × 10652, north approximately to the right.
set -eu
ffmpeg -v error -y -noautorotate -i "$1" -filter_complex "[0:v]transpose=2,split=2[all][near];[all]scale=3072:4096:flags=lanczos[wide];[near]crop=4108:2308:2026:5140,scale=3840:2158:flags=lanczos[apron]" -map "[wide]" -frames:v 1 -q:v 3 geo/noaa.jpg -map "[apron]" -frames:v 1 -q:v 3 geo/detail.jpg

