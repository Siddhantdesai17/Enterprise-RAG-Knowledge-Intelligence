
import networkx as nx
from sqlalchemy import text

from app.database.connection import engine


def load_knowledge_graph() -> nx.MultiDiGraph:

    graph = nx.MultiDiGraph()

    with engine.connect() as connection:

        entities = connection.execute(
            text("""
                SELECT id, entity_key, name, entity_type, description
                FROM kg_entities
            """)
        ).mappings().all()

        relationships = connection.execute(
            text("""
                SELECT
                    r.id,
                    r.source_entity_id,
                    r.target_entity_id,
                    r.relation,
                    r.description,
                    source.name AS source_name,
                    target.name AS target_name
                FROM kg_relationships r
                JOIN kg_entities source
                    ON source.id = r.source_entity_id
                JOIN kg_entities target
                    ON target.id = r.target_entity_id
            """)
        ).mappings().all()

    # Add entities
    for entity in entities:

        graph.add_node(
            entity["id"],
            name=entity["name"],
            entity_key=entity["entity_key"],
            entity_type=entity["entity_type"],
            description=entity["description"],
        )

    # Add relationships
    for relationship in relationships:

        graph.add_edge(
            relationship["source_entity_id"],
            relationship["target_entity_id"],
            key=relationship["id"],
            relation=relationship["relation"],
            description=relationship["description"],
        )

    return graph
