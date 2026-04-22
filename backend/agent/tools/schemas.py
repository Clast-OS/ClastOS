from pydantic import BaseModel

from services.petrophysics_operator import VshaleOperatorInput


class WellIdInput(BaseModel):
    well_id: str

__all__ = ["VshaleOperatorInput", "WellIdInput"]
