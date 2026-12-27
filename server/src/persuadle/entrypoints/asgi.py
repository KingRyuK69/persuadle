from persuadle.config import Settings
from persuadle.entrypoints.api import create_app

app = create_app(Settings())
