"""Service-layer exceptions shared across backend services."""


class ServiceError(Exception):
    """Base class for service errors that routes translate to HTTP."""


class ActiveProjectRequiredError(ServiceError):
    """Raised when an operation requires an active project."""


class CanvasNotFoundError(ServiceError):
    """Raised when a canvas document does not exist in the active project."""


class DatabaseLockError(ServiceError):
    """Raised when a service cannot acquire the project database."""
