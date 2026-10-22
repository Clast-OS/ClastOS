"""Entry point used by the PyInstaller bundle.

Accepts --host and --port CLI args so Electron can pass the dynamic port.
"""
import multiprocessing
import sys

import thread_guard  # noqa: F401  (must precede uvicorn/numerical imports)
import uvicorn


def _parse_args() -> tuple[str, int]:
    host = "127.0.0.1"
    port = 8000
    args = sys.argv[1:]
    for i, arg in enumerate(args):
        if arg == "--host" and i + 1 < len(args):
            host = args[i + 1]
        elif arg == "--port" and i + 1 < len(args):
            port = int(args[i + 1])
    return host, port


if __name__ == "__main__":
    # The frozen app cannot fork, so acoustic jobs spawn their workers. Spawn
    # re-imports the entry point; without this call every worker would try to
    # start the server again.
    multiprocessing.freeze_support()
    thread_guard.apply_runtime_limits()
    host, port = _parse_args()
    uvicorn.run("main:app", host=host, port=port, log_level="info")
