#!/bin/sh
# Render mounts persistent disks owned by root. Start as root just long enough to hand the data folder
# to the app's own (non-root) user, then run the app as that user.
set -e

DATA_DIR=/app/App_Data
mkdir -p "$DATA_DIR"
chown -R "$APP_UID:$APP_UID" "$DATA_DIR"

exec setpriv --reuid="$APP_UID" --regid="$APP_UID" --clear-groups dotnet /app/BookADeal.Api.dll "$@"
