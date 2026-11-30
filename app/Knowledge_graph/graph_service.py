
import networkx as nx

from app.Knowledge_graph.schemas import KnowledgeGraphData


class KnowledgeGraphService:

    def __init__(self):
        self.graph = nx.MultiDiGraph()

    def add_knowledge(self, data: KnowledgeGraphData):

        for entity in data.entities:
            entity_id = self._normalize(entity.name)

            self.graph.add_node(
                entity_id,
                name=entity.name,
                entity_type=entity.entity_type,
                description=entity.description,
            )

        for relationship in data.relationships:
            source_id = self._normalize(relationship.source)
            target_id = self._normalize(relationship.target)

            if (
                source_id not in self.graph
                or target_id not in self.graph
            ):
                continue

            self.graph.add_edge(
                source_id,
                target_id,
                relation=relationship.relation,
                description=relationship.description,
            )

    def search_entity(self, entity_name: str):

        entity_id = self._normalize(entity_name)

        if entity_id not in self.graph:
            return None

        return {
            "entity": self.graph.nodes[entity_id],
            "relationships": self.get_relationships(entity_id),
        }

    def get_relationships(self, entity_id: str):

        relationships = []

        for source, target, data in self.graph.edges(
            entity_id,
            data=True,
        ):
            relationships.append({
                "source": source,
                "target": target,
                "relation": data.get("relation"),
                "description": data.get("description"),
            })

        for source, target, data in self.graph.in_edges(
            entity_id,
            data=True,
        ):
            relationships.append({
                "source": source,
                "target": target,
                "relation": data.get("relation"),
                "description": data.get("description"),
            })

        return relationships

    def get_graph_statistics(self):

        return {
            "total_entities": self.graph.number_of_nodes(),
            "total_relationships": self.graph.number_of_edges(),
        }

    @staticmethod
    def _normalize(name: str) -> str:
        return " ".join(name.strip().lower().split())