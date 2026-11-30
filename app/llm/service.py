
import logging
import time

from groq import Groq

from app.core.config import settings

logger = logging.getLogger("app.llm")


class LLMService:

    def __init__(self, model: str | None = None):
        self.model = model or settings.LLM_MODEL
        self.client = Groq(api_key=settings.GROQ_API_KEY)

    def generate(
        self,
        prompt: str,
        temperature: float = 0.0,
    ) -> str:

        start_time = time.perf_counter()

        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "user", "content": prompt}
                ],
                temperature=temperature,
            )

            latency_ms = round(
                (time.perf_counter() - start_time) * 1000,
                2,
            )

            content = response.choices[0].message.content

            usage = response.usage

            prompt_tokens = (
                usage.prompt_tokens if usage else 0
            )

            completion_tokens = (
                usage.completion_tokens if usage else 0
            )

            total_tokens = (
                usage.total_tokens if usage else 0
            )

            logger.info(
                "LLM generation completed",
                extra={
                    "model": self.model,
                    "latency_ms": latency_ms,
                    "prompt_tokens": prompt_tokens,
                    "completion_tokens": completion_tokens,
                    "total_tokens": total_tokens,
                },
            )

            return content.strip() if content else ""

        except Exception:
            latency_ms = round(
                (time.perf_counter() - start_time) * 1000,
                2,
            )

            logger.exception(
                "LLM generation failed",
                extra={
                    "model": self.model,
                    "latency_ms": latency_ms,
                },
            )

            raise

    def stream(
        self,
        prompt: str,
        temperature: float = 0.0,
    ):

        start_time = time.perf_counter()
        usage_data = None

        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "user", "content": prompt}
                ],
                temperature=temperature,
                stream=True,
                stream_options={"include_usage": True},
            )

            try:
                for chunk in response:

                    if chunk.usage:
                        usage_data = chunk.usage

                    if not chunk.choices:
                        continue

                    content = chunk.choices[0].delta.content

                    if content:
                        yield content

            finally:
                close_method = getattr(response, "close", None)

                if callable(close_method):
                    close_method()

            latency_ms = round(
                (time.perf_counter() - start_time) * 1000,
                2,
            )

            logger.info(
                "LLM streaming completed",
                extra={
                    "model": self.model,
                    "latency_ms": latency_ms,
                    "prompt_tokens": (
                        usage_data.prompt_tokens
                        if usage_data else 0
                    ),
                    "completion_tokens": (
                        usage_data.completion_tokens
                        if usage_data else 0
                    ),
                    "total_tokens": (
                        usage_data.total_tokens
                        if usage_data else 0
                    ),
                },
            )

        except Exception:
            latency_ms = round(
                (time.perf_counter() - start_time) * 1000,
                2,
            )

            logger.exception(
                "LLM streaming failed",
                extra={
                    "model": self.model,
                    "latency_ms": latency_ms,
                },
            )

            raise
