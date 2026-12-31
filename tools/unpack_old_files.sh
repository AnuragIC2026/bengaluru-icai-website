#!/bin/sh
# Puts the compressed old files in place on the VPS and checks every one.
# Usage: sudo sh tools/unpack_old_files.sh /path/to/folder-with-zips
# The folder holds old-files-01.zip to old-files-54.zip and, copied from the
# old site's backup, assets/uploads/newsletters/ca9b3824-719d-40b1-a09d-435c393067dd.pdf
set -eu
src=${1:?give the folder that holds the zips}
here=$(cd "$(dirname "$0")/.." && pwd)
dest=/var/lib/bengaluru-icai-website/old
mkdir -p "$dest"
for z in "$src"/old-files-*.zip; do unzip -q -o "$z" -d "$dest"; done
big=assets/uploads/newsletters/ca9b3824-719d-40b1-a09d-435c393067dd.pdf
if [ -f "$src/$big" ]; then
  mkdir -p "$dest/$(dirname "$big")"; cp "$src/$big" "$dest/$big"
elif [ -f "$src/$(basename "$big")" ]; then
  mkdir -p "$dest/$(dirname "$big")"; cp "$src/$(basename "$big")" "$dest/$big"
fi
cd "$dest"
sha256sum -c --quiet "$here/deploy/old-files-compressed.sha256"
echo "All $(wc -l < "$here/deploy/old-files-compressed.sha256") old files are in place and match."
chown -R icaisite:icaisite "$dest"
find "$dest" -type d -exec chmod 755 {} +
find "$dest" -type f -exec chmod 644 {} +
