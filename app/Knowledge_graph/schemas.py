
from pydantic import BaseModel, Field


class Entity(BaseModel):
    name: str
    entity_type: str
    description: str = ""

class Relationship(BaseModel):
    source: str
    relation: str
    target: str
    description: str = ""

class KnowledgeGraphData(BaseModel):
    entities: list[Entity] = Field(default_factory=list)
    relationships: list[Relationship] = Field(default_factory=list)