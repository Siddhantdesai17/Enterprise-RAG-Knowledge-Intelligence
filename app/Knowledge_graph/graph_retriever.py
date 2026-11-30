
from typing import Any

import networkx as nx

from app.Knowledge_graph.graph_loader import load_knowledge_graph


class GraphRetriever:

    def __init__(self, graph: nx.MultiDiGraph | None = None):

        self.graph = (
            graph if graph is not None
            else load_knowledge_graph()
        )

    @staticmethod
    def normalize(text: str) -> str:
        return " ".join(text.lower().strip().split())

    def find_entities(self, query: str) -> list[int]:

        normalized_query = self.normalize(query)

        matched_entities = []

        for node_id, attributes in self.graph.nodes(data=True):

            entity_name = self.normalize(
                attributes.get("name", "")
            )

            if entity_name and entity_name in normalized_query:
                matched_entities.append(node_id)

        # Prefer longer entity names when names overlap.
        matched_entities.sort(
            key=lambda node_id: len(
                self.graph.nodes[node_id].get("name", "")
            ),
            reverse=True,
        )

        return matched_entities

    def retrieve(
        self,
        query: str,
        max_hops: int = 2,
    ) -> list[dict[str, Any]]:

        if not query or not query.strip():
            return []

        if max_hops < 1:
            raise ValueError("max_hops must be at least 1.")

        matched_entities = self.find_entities(query)

        if not matched_entities:
            return []

        visited = set(matched_entities)
        current_level = set(matched_entities)

        results = []

        for _ in range(max_hops):

            next_level = set()

            for node_id in current_level:

                # Outgoing relationships
                for _, target_id, edge_data in self.graph.out_edges(
                    node_id,
                    data=True,
                ):

                    results.append(
                        self._format_relationship(
                            node_id,
                            target_id,
                            edge_data,
                        )
                    )

                    if target_id not in visited:
                        next_level.add(target_id)
                        visited.add(target_id)

                # Incoming relationships
                for source_id, _, edge_data in self.graph.in_edges(
                    node_id,
                    data=True,
                ):

                    results.append(
                        self._format_relationship(
                            source_id,
                            node_id,
                            edge_data,
                        )
                    )

                    if source_id not in visited:
                        next_level.add(source_id)
                        visited.add(source_id)

            current_level = next_level

            if not current_level:
                break

        # Remove duplicate facts
        unique_results = []
        seen = set()

        for result in results:

            key = (
                result["source"],
                result["relation"],
                result["target"],
            )

            if key not in seen:
                seen.add(key)
                unique_results.append(result)

        return unique_results

    def _format_relationship(
        self,
        source_id: int,
        target_id: int,
        edge_data: dict,
    ) -> dict:

        source = self.graph.nodes[source_id]
        target = self.graph.nodes[target_id]

        return {
            "source": source.get("name"),
            "source_type": source.get("entity_type"),
            "relation": edge_data.get("relation"),
            "target": target.get("name"),
            "target_type": target.get("entity_type"),
            "description": edge_data.get("description", ""),
        }

    def get_statistics(self) -> dict:

        return {
            "total_entities": self.graph.number_of_nodes(),
            "total_relationships": self.graph.number_of_edges(),
        }
