from importlib import import_module

_EXPORTS = {
    "all_profiles": (".store", "all_profiles"),
    "approval_store": (".approval_store", "approval_store"),
    "cancel_thread": (".chat_loop", "cancel_thread"),
    "connect_profile": (".model_ops", "connect_profile"),
    "delete_profile": (".store", "delete_profile"),
    "get_profile": (".store", "get_profile"),
    "list_models": (".model_ops", "list_models"),
    "manifest": (".manifest", "manifest"),
    "provider_defs": (".providers", "provider_defs"),
    "resume_in_thread": (".chat_loop", "resume_in_thread"),
    "run_in_thread": (".chat_loop", "run_in_thread"),
    "thread_store": (".runtime_store", "thread_store"),
    "upsert_profile": (".store", "upsert_profile"),
}

__all__ = sorted(_EXPORTS)


def __getattr__(name: str):
    module_name, attr_name = _EXPORTS.get(name, (None, None))
    if module_name is None:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    value = getattr(import_module(module_name, __name__), attr_name)
    globals()[name] = value
    return value
