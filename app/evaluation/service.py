
import json
import re
from typing import Any

from app.llm.service import LLMService


class RAGEvaluationService:
    """
    Custom RAG evaluation using Groq as an LLM judge.

    Metrics:
    1. Faithfulness
    2. Answer Relevancy
    3. Context Precision
    4. Context Recall
    """

    def __init__(self):
        self.llm = LLMService()

    def _extract_json(self, response: str) -> dict:
        """Extract JSON safely from the LLM response."""

        response = response.strip()

        # Remove Markdown code fences if present
        response = re.sub(r"^```(?:json)?\s*", "", response)
        response = re.sub(r"\s*```$", "", response)

        try:
            return json.loads(response)
        except json.JSONDecodeError:
            match = re.search(r"\{.*\}", response, re.DOTALL)

            if not match:
                raise ValueError(
                    "Groq did not return valid JSON."
                )

            return json.loads(match.group())

    def evaluate(
        self,
        question: str,
        answer: str,
        contexts: list[str],
        reference_answer: str | None = None,
    ) -> dict[str, Any]:
        """
        Evaluate one RAG question-answer pair.

        reference_answer is required for Context Recall.
        """

        if not question.strip():
            raise ValueError("Question cannot be empty.")

        if not answer.strip():
            raise ValueError("Answer cannot be empty.")

        if not contexts:
            raise ValueError("At least one retrieved context is required.")

        context_text = "\n\n".join(
            f"[Context {i + 1}]\n{context}"
            for i, context in enumerate(contexts)
        )

        reference_instruction = (
            f"""
            Expected reference answer:
            {reference_answer}

            Evaluate context recall by checking whether the retrieved
            contexts contain the information needed to support the
            reference answer.
            """
            if reference_answer
            else """
            No reference answer was provided.
            Set context_recall to null and explain that it cannot
            be measured without a reference answer.
            """
        )

        prompt = f"""
You are an expert evaluator of Retrieval-Augmented Generation systems.

Evaluate the following RAG response using the four metrics below.

USER QUESTION:
{question}

RETRIEVED CONTEXTS:
{context_text}

GENERATED ANSWER:
{answer}

{reference_instruction}

METRIC DEFINITIONS:

1. Faithfulness:
Break the generated answer into factual claims.
For each claim, determine whether it is supported by the retrieved
contexts. Score = supported claims / total claims.
If there are no factual claims, use 1.0.

2. Answer Relevancy:
Determine whether the generated answer directly addresses the
user's question. Give a score from 0.0 to 1.0.

3. Context Precision:
Evaluate each retrieved context in its original ranking order.
Mark it relevant if it contributes useful information for answering
the question. Calculate average precision using the binary relevance
labels. If there are no relevant contexts, score 0.0.

4. Context Recall:
When a reference answer is available, break it into factual claims.
Determine how many claims are supported by the retrieved contexts.
Score = supported reference claims / total reference claims.
Otherwise return null.

Return ONLY valid JSON. Do not include Markdown.

Use exactly this structure:
{{
  "faithfulness": {{
    "score": 0.0,
    "reason": "Explanation"
  }},
  "answer_relevancy": {{
    "score": 0.0,
    "reason": "Explanation"
  }},
  "context_precision": {{
    "score": 0.0,
    "reason": "Explanation",
    "relevance_by_context": [true, false]
  }},
  "context_recall": {{
    "score": null,
    "reason": "Explanation"
  }}
}}

Scores must be between 0.0 and 1.0.
"""

        response = self.llm.generate(
            prompt=prompt,
            temperature=0.0,
        )

        result = self._extract_json(response)

        # Validate and normalize scores
        for metric in (
            "faithfulness",
            "answer_relevancy",
            "context_precision",
        ):
            score = float(result[metric]["score"])

            if not 0.0 <= score <= 1.0:
                raise ValueError(f"Invalid {metric} score: {score}")

            result[metric]["score"] = score

        recall_score = result["context_recall"]["score"]

        if recall_score is not None:
            recall_score = float(recall_score)

            if not 0.0 <= recall_score <= 1.0:
                raise ValueError(
                    f"Invalid context recall score: {recall_score}"
                )

            result["context_recall"]["score"] = recall_score

        return result
