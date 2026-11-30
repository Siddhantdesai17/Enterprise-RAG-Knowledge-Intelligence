
import json

from app.Knowledge_graph.schemas import KnowledgeGraphData
from app.llm.service import LLMService


class KnowledgeGraphExtractor:

    def __init__(self):
        self.llm = LLMService()

    def extract(self, text: str) -> KnowledgeGraphData:

        if not text or not text.strip():
            return KnowledgeGraphData()

        prompt = f"""
You are an enterprise knowledge graph extraction system.

Extract entities and relationships from the supplied text.

Entity types can include:
- PERSON
- ORGANIZATION
- DEPARTMENT
- POLICY
- PRODUCT
- LOCATION
- TECHNOLOGY
- DOCUMENT

Return ONLY valid JSON in this structure:

{{
    "entities": [
        {{
            "name": "Entity name",
            "entity_type": "PERSON",
            "description": "Short description"
        }}
    ],
    "relationships": [
        {{
            "source": "Entity A",
            "relation": "WORKS_IN",
            "target": "Entity B",
            "description": "Relationship description"
        }}
    ]
}}

Rules:
1. Extract only information supported by the text.
2. Do not invent entities or relationships.
3. Use consistent entity names.
4. Every relationship source and target must refer to an extracted entity.
5. Return empty arrays if nothing relevant is found.

TEXT:
{text}
"""

        response = self.llm.generate(
            prompt=prompt,
            temperature=0.0,
        )

        try:
            cleaned = response.strip()

            if cleaned.startswith("```"):
                cleaned = cleaned.split("\n", 1)[1]
                cleaned = cleaned.rsplit("```", 1)[0]

            data = json.loads(cleaned)

            return KnowledgeGraphData.model_validate(data)

        except Exception as exc:
            raise ValueError(
                f"Failed to parse knowledge graph extraction response: {exc}"
            ) from exc