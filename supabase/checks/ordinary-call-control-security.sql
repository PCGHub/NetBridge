-- Pass this file to psql with -f so the relative include resolves.
\set ordinary_operations true
\ir managed-call-security.sql
\unset ordinary_operations
