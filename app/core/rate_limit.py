import time
from threading import Lock

from fastapi import Request
from fastapi.responses import JSONResponse


class InMemoryRateLimiter:
    def __init__(self):
        self.requests = {}
        self.lock = Lock()

    def check(self, key: str, limit: int, window: int = 60):
        now = time.monotonic()

        with self.lock:
            start, count = self.requests.get(key, (now, 0))

            if now - start >= window:
                start, count = now, 0

            if count >= limit:
                retry_after = max(1, int(window - (now - start)))
                return False, retry_after

            self.requests[key] = (start, count + 1)

            # Prevent unbounded growth of the in-memory tracking dictionary.
            if len(self.requests) > 10000:
                self.requests = {
                    k: v for k, v in self.requests.items()
                    if now - v[0] < window
                }

            return True, 0


rate_limiter = InMemoryRateLimiter()


def get_rate_limit(path: str):
    if "/auth/login" in path or "/auth/register" in path:
        return 10

    if "/chat/" in path:
        return 30

    if "/documents" in path:
        return 20

    return 120


async def security_middleware(request: Request, call_next):
    path = request.url.path

    # Do not rate-limit CORS preflight requests or non-API paths.
    if request.method == "OPTIONS" or not path.startswith("/api/"):
        response = await call_next(request)
    else:
        client_ip = (
            request.client.host if request.client else "unknown"
        )

        limit = get_rate_limit(path)
        key = f"{client_ip}:{path.split('/')[3] if len(path.split('/')) > 3 else path}"

        allowed, retry_after = rate_limiter.check(key, limit)

        if not allowed:
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Too many requests. Please try again later."
                },
                headers={"Retry-After": str(retry_after)},
            )

        response = await call_next(request)

    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = "no-store"

    return response