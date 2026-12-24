import os

import uvicorn


def main() -> None:
    port = int(os.getenv("PORT", "8000"))

    uvicorn.run(
        "app.main:app",
        host="127.0.0.1",
        port=port,
        workers=1,
    )


if __name__ == "__main__":
    main()
