"/g/Program Files/Blender Foundation/Blender/blender.exe" -b -P bake.py -- "$@" > bake_$1.log 2>&1; grep -iE "error|line [0-9]|BAKED|UNWR" bake_$1.log | head
