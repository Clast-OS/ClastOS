"""DLIS file parsing service — re-exports from the loader."""
from loaders.dlis_parser import describe_dlis_file, parse_dlis_file

__all__ = ['describe_dlis_file', 'parse_dlis_file']
