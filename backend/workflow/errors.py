class WorkflowSpecError(ValueError):
    pass


class NodeRuntimeError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message
