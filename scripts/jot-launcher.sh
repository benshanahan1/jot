# Shared by the standalone installer and Homebrew. Both set $app before this block.
if [[ ! -x "$app" ]]; then
  echo "${0##*/} cannot launch $app. Reinstall jot to restore the app." >&2
  exit 1
fi

# Finder launches the app from /. Absolute paths also protect leading dashes.
all_exist=1
for arg do
  shift
  [[ "$arg" == /* ]] || arg=$PWD/$arg
  [[ -e "$arg" ]] || all_exist=0
  set -- "$@" "$arg"
done

if [[ "$app" != *.app ]]; then
  "$app" "$@" >/dev/null 2>&1 &
elif [[ "$all_exist" == 1 ]]; then
  exec open -a "$app" "$@"
else
  # Finder rejects missing files. A fresh process forwards them to the running instance.
  exec open -n -a "$app" --args "$@"
fi
