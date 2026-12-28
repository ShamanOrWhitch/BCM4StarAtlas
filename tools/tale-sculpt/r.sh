# r.sh out spp w h shots words
timeout 112 "/g/Program Files/Blender Foundation/Blender/blender.exe" -b -P ${PY:-look.py} -- "$@" 2>&1 | grep -iE "error|line [0-9]|Saved" | head -${N:-8}
