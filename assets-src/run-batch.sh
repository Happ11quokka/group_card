#!/bin/bash
# reads "key model ratio res cap promptfile flags..." lines from stdin, 6 at a time
xargs -P 6 -L 1 "$(dirname "$0")/gen.sh"
