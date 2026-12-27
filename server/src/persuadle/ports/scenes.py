from typing import Protocol

from persuadle.domain.models import Scene


class SceneRepository(Protocol):
    def get(self, scene_id: str) -> Scene:
        """Return one scene. Raises SceneNotFoundError."""
        ...
