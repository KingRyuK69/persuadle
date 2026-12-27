from pathlib import Path

from pydantic import TypeAdapter

from persuadle.domain.errors import SceneNotFoundError
from persuadle.domain.models import Scene

_SCENE = TypeAdapter(Scene)


class SceneFiles:
    """Scenes stored as one JSON file each, all read and checked at startup."""

    def __init__(self, directory: Path) -> None:
        scenes = (_SCENE.validate_json(path.read_bytes()) for path in directory.glob("*.json"))
        self._scenes = {scene.id: scene for scene in scenes}

    def get(self, scene_id: str) -> Scene:
        try:
            return self._scenes[scene_id]
        except KeyError as error:
            raise SceneNotFoundError(scene_id) from error
