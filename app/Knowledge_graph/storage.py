
from sqlalchemy import text

from app.database.connection import engine


def create_knowledge_graph_tables():

    queries = [
        """
        CREATE TABLE IF NOT EXISTS kg_entities (
            id BIGINT AUTO_INCREMENT PRIMARY KEY,
            entity_key VARCHAR(500) NOT NULL UNIQUE,
            name VARCHAR(500) NOT NULL,
            entity_type VARCHAR(100) NOT NULL,
            description TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS kg_relationships (
            id BIGINT AUTO_INCREMENT PRIMARY KEY,
            source_entity_id BIGINT NOT NULL,
            target_entity_id BIGINT NOT NULL,
            relation VARCHAR(200) NOT NULL,
            description TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT fk_kg_source
                FOREIGN KEY (source_entity_id)
                REFERENCES kg_entities(id),
            CONSTRAINT fk_kg_target
                FOREIGN KEY (target_entity_id)
                REFERENCES kg_entities(id),
            UNIQUE KEY uq_kg_relationship (
                source_entity_id,
                target_entity_id,
                relation
            )
        )
        """,
    ]

    with engine.begin() as connection:
        for query in queries:
            connection.execute(text(query))

def save_knowledge_graph(data):

    with engine.begin() as connection:

        entity_ids = {}

        for entity in data.entities:

            entity_key = " ".join(
                entity.name.strip().lower().split()
            )

            connection.execute(
                text("""
                    INSERT INTO kg_entities
                    (entity_key, name, entity_type, description)
                    VALUES (:entity_key, :name, :entity_type, :description)
                    ON DUPLICATE KEY UPDATE
                        name = VALUES(name),
                        entity_type = VALUES(entity_type),
                        description = VALUES(description)
                """),
                {
                    "entity_key": entity_key,
                    "name": entity.name,
                    "entity_type": entity.entity_type,
                    "description": entity.description,
                },
            )

            entity_id = connection.execute(
                text("""
                    SELECT id
                    FROM kg_entities
                    WHERE entity_key = :entity_key
                """),
                {"entity_key": entity_key},
            ).scalar_one()

            entity_ids[entity.name.strip().lower()] = entity_id

        for relationship in data.relationships:

            source_id = entity_ids.get(
                relationship.source.strip().lower()
            )
            target_id = entity_ids.get(
                relationship.target.strip().lower()
            )

            if source_id is None or target_id is None:
                continue

            connection.execute(
                text("""
                    INSERT INTO kg_relationships
                    (
                        source_entity_id,
                        target_entity_id,
                        relation,
                        description
                    )
                    VALUES (
                        :source_id,
                        :target_id,
                        :relation,
                        :description
                    )
                    ON DUPLICATE KEY UPDATE
                        description = VALUES(description)
                """),
                {
                    "source_id": source_id,
                    "target_id": target_id,
                    "relation": relationship.relation,
                    "description": relationship.description,
                },
            )