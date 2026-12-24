#!/usr/bin/env bash
# puts SpoTV on your Spotify. usage: ./install.sh [Breeze|OLED|Bubblegum] [extra spicetify flags, like -n]
set -euo pipefail

scheme="Breeze"
if [[ $# -gt 0 && $1 != -* ]]; then
  scheme="$1"
  shift
fi

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if ! grep -qxF "[$scheme]" "$here/SpoTV/color.ini"; then
  echo "never heard of a colour scheme called '$scheme'. i've got: $(grep -oP '^\[\K[^]]+' "$here/SpoTV/color.ini" | paste -sd' ')" >&2
  exit 1
fi

spicetify="$(command -v spicetify || true)"
[[ -z $spicetify && -x $HOME/.spicetify/spicetify ]] && spicetify="$HOME/.spicetify/spicetify"
if [[ -z $spicetify ]]; then
  echo "can't find spicetify. install it first: https://spicetify.app/docs/getting-started" >&2
  exit 1
fi

config="$("$spicetify" -c)"
themes="$(dirname "$config")/Themes"
old="$(sed -n 's/^current_theme *= *//p' "$config")"

mkdir -p "$themes/SpoTV"
cp "$here"/SpoTV/{theme.js,user.css,color.ini} "$themes/SpoTV/"

"$spicetify" config current_theme SpoTV color_scheme "$scheme" inject_css 1 inject_theme_js 1 replace_colors 1

# no backup yet means Spotify is still untouched, so spicetify has to make one first
if [[ -n "$(sed -n '/^\[Backup\]/,$ s/^version *= *//p' "$config")" ]]; then
  "$spicetify" apply "$@"
else
  "$spicetify" backup apply "$@"
fi

echo "all dressed up. F9 flips between SpoTV and regular Spotify"
[[ -n $old && $old != SpoTV ]] && echo "to go back: spicetify config current_theme $old && spicetify apply"
exit 0
