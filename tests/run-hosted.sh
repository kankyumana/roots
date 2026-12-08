#!/bin/sh
# Checks supabase/roots.sql against a local Postgres (port 5433, socket /tmp).
cd "$(dirname "$0")/.."
psql -p 5433 -h /tmp -U postgres -c 'drop database if exists rootst' -c 'create database rootst' >/dev/null && \
psql -p 5433 -h /tmp -U postgres -d rootst -q -v ON_ERROR_STOP=1 -f tests/hosted.sql
