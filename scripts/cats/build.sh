#!/bin/sh
# Paintings to animated 3D cats. Usage: scripts/cats/build.sh [name ...]
set -e
cd "$(dirname "$0")/../.."
mkdir -p art/build
uv run -q scripts/cats/prepare.py "$@"
"${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}" -b --python-exit-code 1 -P scripts/cats/rig.py -- "$@" | grep -E 'RIGGED|Error|error' 

for file in public/models/cats/*.glb; do
  npx -y @gltf-transform/cli@4 meshopt "$file" "$file" --level medium > /dev/null
done
