#!/bin/sh
set -eu
# Keep version and checksums together for local development, CI and the image.
version=1.0.2
if [ "${1:-}" = --version ]; then echo "$version"; exit 0; fi
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) asset=x86_64-linux; checksum=ae7d01d261efb9e480e18ce3424533332883863bcf70b12a4321b5733f37e19e ;;
  Linux-aarch64|Linux-arm64) asset=aarch64-linux; checksum=ac546dfc43c533430da92b75ab36f2a29da7d6324d5d38baf606ef2e0d849345 ;;
  Darwin-x86_64) asset=x86_64-macos; checksum=91a775ecc67937d8d79c1b1a315748e52157804f18f629c6e1c6332a46255fc6 ;;
  Darwin-arm64) asset=aarch64-macos; checksum=9f3ee749a55d1abc5f8fdda0d9559c3b2abcec5bff5bfe902bc06c0a89538ec4 ;;
  *) echo "Unsupported Lightpanda platform: $(uname -s) $(uname -m)" >&2; exit 1 ;;
esac
# macOS before 15 has no sha256sum.
if command -v sha256sum >/dev/null; then sha256='sha256sum'; else sha256='shasum -a 256'; fi
matches() { [ "$($sha256 < "$1" | cut -d ' ' -f 1)" = "$checksum" ]; }
destination=${1:-/usr/local/bin/lightpanda}
if [ -x "$destination" ] && matches "$destination"; then
  echo "Lightpanda $version is already at $destination"
  exit 0
fi
artifact=$(mktemp)
trap 'rm -f "$artifact" "$destination.$$"' EXIT
curl -fsSL --retry 3 --max-time "${LIGHTPANDA_DOWNLOAD_TIMEOUT:-120}" "https://github.com/lightpanda-io/browser/releases/download/$version/lightpanda-$asset" -o "$artifact"
matches "$artifact" || { echo "Lightpanda checksum mismatch for $asset" >&2; exit 1; }
# Rename into place: checkouts share the file, and macOS kills a signed binary
# that is overwritten while in use.
install -m 755 "$artifact" "$destination.$$"
mv -f "$destination.$$" "$destination"
"$destination" version
