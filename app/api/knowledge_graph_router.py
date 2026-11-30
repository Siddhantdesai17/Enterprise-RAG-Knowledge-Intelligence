from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import bindparam, text

from app.database.connection import engine

router = APIRouter(
    prefix="/knowledge-graph",
    tags=["Knowledge Graph"],
)


def _entity_record(row):
    return {
        "id": str(row["id"]),
        "name": row["name"],
        "entity_type": row["entity_type"],
        "description": row["description"] or "",
    }


@router.get("/overview")
def get_graph_overview():
    with engine.connect() as connection:
        entity_count = connection.execute(
            text("SELECT COUNT(*) FROM kg_entities")
        ).scalar_one()

        relationship_count = connection.execute(
            text("SELECT COUNT(*) FROM kg_relationships")
        ).scalar_one()

        entity_types = connection.execute(
            text("""
                SELECT entity_type AS name, COUNT(*) AS count
                FROM kg_entities
                GROUP BY entity_type
                ORDER BY count DESC
            """)
        ).mappings().all()

        relationship_types = connection.execute(
            text("""
                SELECT relation AS name, COUNT(*) AS count
                FROM kg_relationships
                GROUP BY relation
                ORDER BY count DESC
                LIMIT 10
            """)
        ).mappings().all()

        most_connected = connection.execute(
            text("""
                SELECT
                    e.id,
                    e.name,
                    e.entity_type,
                    (
                        SELECT COUNT(*)
                        FROM kg_relationships r
                        WHERE r.source_entity_id = e.id
                           OR r.target_entity_id = e.id
                    ) AS degree
                FROM kg_entities e
                ORDER BY degree DESC, e.name ASC
                LIMIT 8
            """)
        ).mappings().all()

    return {
        "total_entities": entity_count,
        "total_relationships": relationship_count,
        "entity_type_distribution": [
            {"name": row["name"], "count": row["count"]}
            for row in entity_types
        ],
        "relationship_type_distribution": [
            {"name": row["name"], "count": row["count"]}
            for row in relationship_types
        ],
        "most_connected_entities": [
            {
                "id": str(row["id"]),
                "name": row["name"],
                "entity_type": row["entity_type"],
                "degree": row["degree"],
            }
            for row in most_connected
        ],
    }


@router.get("/graph")
def get_graph(
    q: str | None = Query(default=None, max_length=200),
    entity_type: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=200, ge=1, le=500),
):
    search = f"%{q.strip()}%" if q and q.strip() else None

    with engine.connect() as connection:
        entity_rows = connection.execute(
            text("""
                SELECT id, name, entity_type, description
                FROM kg_entities
                WHERE (:search IS NULL
                       OR name LIKE :search
                       OR description LIKE :search)
                  AND (:entity_type IS NULL
                       OR entity_type = :entity_type)
                ORDER BY name ASC
                LIMIT :limit
            """),
            {
                "search": search,
                "entity_type": entity_type,
                "limit": limit,
            },
        ).mappings().all()

        entity_ids = [row["id"] for row in entity_rows]

        if not entity_ids:
            return {
                "nodes": [],
                "edges": [],
                "returned_nodes": 0,
                "returned_edges": 0,
                "limit": limit,
            }

        edge_query = text("""
            SELECT
                r.id,
                r.source_entity_id,
                r.target_entity_id,
                r.relation,
                r.description
            FROM kg_relationships r
            WHERE r.source_entity_id IN :entity_ids
              AND r.target_entity_id IN :entity_ids
            ORDER BY r.id
            LIMIT 1000
        """).bindparams(
            bindparam("entity_ids", expanding=True)
        )

        edge_rows = connection.execute(
            edge_query,
            {"entity_ids": entity_ids},
        ).mappings().all()

    nodes = [
        {
            "id": str(row["id"]),
            "type": "entity",
            "data": {
                "name": row["name"],
                "entity_type": row["entity_type"],
                "description": row["description"] or "",
            },
        }
        for row in entity_rows
    ]

    edges = [
        {
            "id": f"relationship-{row['id']}",
            "source": str(row["source_entity_id"]),
            "target": str(row["target_entity_id"]),
            "label": row["relation"],
            "data": {
                "description": row["description"] or "",
                "relation": row["relation"],
            },
        }
        for row in edge_rows
    ]

    return {
        "nodes": nodes,
        "edges": edges,
        "returned_nodes": len(nodes),
        "returned_edges": len(edges),
        "limit": limit,
    }


@router.get("/entities")
def search_entities(
    q: str | None = Query(default=None, max_length=200),
    entity_type: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    search = f"%{q.strip()}%" if q and q.strip() else None

    with engine.connect() as connection:
        total = connection.execute(
            text("""
                SELECT COUNT(*)
                FROM kg_entities
                WHERE (:search IS NULL
                       OR name LIKE :search
                       OR description LIKE :search)
                  AND (:entity_type IS NULL
                       OR entity_type = :entity_type)
            """),
            {
                "search": search,
                "entity_type": entity_type,
            },
        ).scalar_one()

        rows = connection.execute(
            text("""
                SELECT id, name, entity_type, description
                FROM kg_entities
                WHERE (:search IS NULL
                       OR name LIKE :search
                       OR description LIKE :search)
                  AND (:entity_type IS NULL
                       OR entity_type = :entity_type)
                ORDER BY name ASC
                LIMIT :limit OFFSET :offset
            """),
            {
                "search": search,
                "entity_type": entity_type,
                "limit": limit,
                "offset": offset,
            },
        ).mappings().all()

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "entities": [_entity_record(row) for row in rows],
    }


@router.get("/entities/{entity_id}")
def get_entity_details(entity_id: int):
    with engine.connect() as connection:
        entity = connection.execute(
            text("""
                SELECT id, name, entity_type, description
                FROM kg_entities
                WHERE id = :entity_id
            """),
            {"entity_id": entity_id},
        ).mappings().first()

        if entity is None:
            raise HTTPException(
                status_code=404,
                detail="Knowledge graph entity not found.",
            )

        relationships = connection.execute(
            text("""
                SELECT
                    r.id,
                    r.relation,
                    r.description,
                    r.source_entity_id,
                    r.target_entity_id,
                    source.name AS source_name,
                    target.name AS target_name
                FROM kg_relationships r
                JOIN kg_entities source
                    ON source.id = r.source_entity_id
                JOIN kg_entities target
                    ON target.id = r.target_entity_id
                WHERE r.source_entity_id = :entity_id
                   OR r.target_entity_id = :entity_id
                ORDER BY r.id
            """),
            {"entity_id": entity_id},
        ).mappings().all()

    return {
        "entity": _entity_record(entity),
        "relationships": [
            {
                "id": row["id"],
                "source_id": str(row["source_entity_id"]),
                "source": row["source_name"],
                "relation": row["relation"],
                "target_id": str(row["target_entity_id"]),
                "target": row["target_name"],
                "description": row["description"] or "",
                "direction": (
                    "outgoing"
                    if row["source_entity_id"] == entity_id
                    else "incoming"
                ),
            }
            for row in relationships
        ],
    }


@router.get("/entities/{entity_id}/neighbors")
def get_entity_neighbors(entity_id: int):
    with engine.connect() as connection:
        exists = connection.execute(
            text("""
                SELECT id
                FROM kg_entities
                WHERE id = :entity_id
            """),
            {"entity_id": entity_id},
        ).first()

        if exists is None:
            raise HTTPException(
                status_code=404,
                detail="Knowledge graph entity not found.",
            )

        rows = connection.execute(
            text("""
                SELECT DISTINCT
                    e.id,
                    e.name,
                    e.entity_type,
                    e.description
                FROM kg_relationships r
                JOIN kg_entities e
                  ON (
                       (r.source_entity_id = :entity_id
                        AND e.id = r.target_entity_id)
                    OR (r.target_entity_id = :entity_id
                        AND e.id = r.source_entity_id)
                  )
                ORDER BY e.name
            """),
            {"entity_id": entity_id},
        ).mappings().all()

    return {
        "entity_id": str(entity_id),
        "total_neighbors": len(rows),
        "neighbors": [_entity_record(row) for row in rows],
    }
