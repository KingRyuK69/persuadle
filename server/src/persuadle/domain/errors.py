class PersuadleError(Exception):
    """Base for failures the application expects and handles."""


class ProviderUnavailableError(PersuadleError):
    """A provider timed out or is temporarily down; another one may work."""


class ProviderRejectedError(PersuadleError):
    """A provider refused the request; retrying it will not help until config changes."""


class SceneNotFoundError(PersuadleError):
    """No scene has the requested id."""


class NotSignedInError(PersuadleError):
    """The login is missing, expired or not from our sign-in service."""


class StaleSaveError(PersuadleError):
    """Another device saved first, so this one must load that save before writing."""


class ImpossibleSaveError(PersuadleError):
    """The save claims progress that the game could not have given."""
