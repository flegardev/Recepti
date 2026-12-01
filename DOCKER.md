# Docker

Build a local preview:

```sh
docker build -t recepti .
docker run --rm -p 127.0.0.1:3000:3000 recepti
```

For Supabase features, pass the documented `NEXT_PUBLIC_*` values as `--build-arg` at build time and through `--env-file` at runtime. Keep private values in the runtime environment only.
