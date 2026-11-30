
def build_graph_context(
    relationships: list[dict],
) -> str:

    if not relationships:
        return ""

    context_parts = []

    for index, item in enumerate(relationships, start=1):

        source = item.get("source", "Unknown")
        relation = item.get("relation", "RELATED_TO")
        target = item.get("target", "Unknown")
        description = item.get("description", "")

        fact = (
            f"[Graph Fact {index}] "
            f"{source} --{relation}--> {target}"
        )

        if description:
            fact += f"\nDescription: {description}"

        context_parts.append(fact)

    return "\n\n".join(context_parts)
