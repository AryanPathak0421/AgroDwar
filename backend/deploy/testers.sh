#!/bin/bash
# Run on the server as root: says which mobile numbers can log in to the app until SMS works.
set -e
env=/opt/agroDwar/backend.env
echo "Mobile numbers that can log in, 10 digits each, commas between them (empty: nobody):"
read -r numbers
numbers=${numbers//[[:space:]]/}
if [ -n "$numbers" ] && ! [[ $numbers =~ ^[6-9][0-9]{9}(,[6-9][0-9]{9})*$ ]]; then
  echo "Not saved: write only 10 digits, without +91."
  exit 1
fi
umask 077
grep -v '^OTP_TESTERS=' "$env" > "$env.new"
echo "OTP_TESTERS=$numbers" >> "$env.new"
mv "$env.new" "$env"
systemctl restart agrodwar
sleep 3
systemctl is-active --quiet agrodwar && echo "SAVED. These numbers can log in now with the OTP 1234. Use only numbers of the team."
