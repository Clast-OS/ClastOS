"""Resolver identity rules that the measurement inventory depends on.

Two things are locked in here:

* **Neutron porosity is neutron porosity.** A neutron tool channel must carry
  ``neutron_porosity``, never the vaguer ``porosity``. The generic PWLS
  ``porosity`` property wins the vendor company-code ordering, so the bridge
  promotes a property carrying an approved reviewed alias over one that only
  has a seed row.
* **Porosity means different things in different contexts.** Core/lab porosity
  and interpreted total porosity are genuinely ``porosity`` and must not be
  swept into ``neutron_porosity`` by that promotion.

Also locked in: resolution is deterministic. The inventory layer persists these
rows as the audit record of what a file contained, so a mnemonic that resolves
one way must never resolve differently on a later run.
"""
import duckdb
import pytest

from database.schema import init_schema
from services.semantic_catalog import resolve_semantic


@pytest.fixture(scope="module")
def conn():
    connection = duckdb.connect(":memory:")
    init_schema(connection, lightweight=False)
    yield connection
    connection.close()


NEUTRON_POROSITY = ["NPHI", "NPHU", "TNPH", "NP", "PHIN", "CNCF", "CNC", "CALC"]

# PWLS carries a real neutron-porosity property for these, so they resolve
# without needing the channel description.
HEADER_ONLY_NEUTRON = ["NPHI", "NPHU", "TNPH", "CNCF", "CNC"]

# These are named in the catalogue as neutron porosity but PWLS gives them no
# usable property, so they lean on the description+unit step. Without a
# description they fall through to the native-PWLS slug, which for these yields
# the generic "amount" property — a known gap in that fallback, tracked
# separately from this fix.
DESCRIPTION_DEPENDENT = ["NP", "PHIN", "CALC"]


@pytest.mark.parametrize("mnemonic", NEUTRON_POROSITY)
def test_neutron_porosity_carries_the_neutron_code(conn, mnemonic):
    """NPHI is both a generic "porosity" and a "thermal neutron porosity" in PWLS.

    The generic property sorts first, so without the reviewed-alias promotion
    these all resolved to the vague `porosity` code and an inventory asking for
    neutron porosity matched nothing.
    """
    resolved = resolve_semantic(conn, mnemonic, dataset_type="las", unit="V/V",
                               description="Neutron Porosity")
    assert resolved["measurement"] == "neutron_porosity", resolved


@pytest.mark.parametrize("mnemonic", HEADER_ONLY_NEUTRON)
def test_neutron_porosity_resolves_from_the_header_alone(conn, mnemonic):
    """Header-only archives have no channel description to fall back on."""
    resolved = resolve_semantic(conn, mnemonic, dataset_type="las")
    assert resolved["measurement"] == "neutron_porosity", resolved


@pytest.mark.parametrize("mnemonic", DESCRIPTION_DEPENDENT)
def test_description_dependent_neutron_mnemonics_still_resolve(conn, mnemonic):
    resolved = resolve_semantic(conn, mnemonic, dataset_type="las", unit="V/V",
                               description="Neutron Porosity")
    assert resolved["measurement"] == "neutron_porosity", resolved


@pytest.mark.parametrize("mnemonic, expected", [
    ("PHIT", "porosity"),        # interpreted total porosity
    ("PHITC", "porosity"),       # compaction-corrected total porosity
])
def test_interpreted_total_porosity_is_not_neutron(conn, mnemonic, expected):
    resolved = resolve_semantic(conn, mnemonic, dataset_type="las", unit="V/V",
                               description="Total Porosity")
    assert resolved["measurement"] == expected, resolved


def test_effective_porosity_keeps_its_own_code(conn):
    resolved = resolve_semantic(conn, "PHIE", dataset_type="las", unit="V/V",
                               description="Effective Porosity")
    assert resolved["measurement"] == "effective_porosity", resolved


def test_core_lab_porosity_is_not_neutron(conn):
    """Core porosity resolves through the lab alias table, before the bridge."""
    resolved = resolve_semantic(conn, "Porosity", dataset_type="rca", unit="fraction",
                               description="Core porosity, helium")
    assert resolved["measurement"] == "porosity", resolved


def test_reviewed_alias_beats_generic_seed_property(conn):
    """The specific reviewed property must win over the generic seeded one."""
    generic = conn.execute(
        "SELECT a.company_code FROM pwls_curve_aliases a "
        "WHERE a.mnemonic_norm = 'nphi' AND LOWER(a.property_name) = 'porosity'"
    ).fetchone()
    reviewed = conn.execute(
        "SELECT a.company_code FROM pwls_curve_aliases a "
        "WHERE a.mnemonic_norm = 'nphi' AND LOWER(a.property_name) = 'thermal neutron porosity'"
    ).fetchone()
    # The generic property really does sort first, which is why the promotion
    # below is load-bearing rather than defensive.
    assert generic and reviewed
    assert generic[0] < reviewed[0]
    assert resolve_semantic(conn, "NPHI", dataset_type="las")["measurement"] == "neutron_porosity"


def test_recently_wrong_mappings_are_now_correct(conn):
    """Mappings that were plainly wrong before the promotion."""
    expected = {
        "CCL": "casing_collar_locator",   # was electric_potential
        "LLD": "resistivity_deep",         # was ratio
        "LLS": "resistivity_shallow",      # was the generic resistivity
        "ILM": "resistivity_medium",       # was the generic resistivity
        "BIT": "caliper",                  # was length
        "RHOF": "bulk_density",            # was amount
        "MSI": "vshale",                   # was amount
    }
    for mnemonic, measurement in expected.items():
        resolved = resolve_semantic(conn, mnemonic, dataset_type="las")
        assert resolved["measurement"] == measurement, (mnemonic, resolved)


def test_resolution_is_deterministic_across_repeated_reads(conn):
    """The same mnemonic must resolve identically every time.

    Vendor company codes tie, so a candidate query without an explicit
    tiebreaker can hand back a different property per run, which would make the
    inventory's persisted semantics an unreliable audit record.
    """
    mnemonics = [row[0] for row in conn.execute(
        "SELECT DISTINCT mnemonic_norm FROM pwls_curve_aliases "
        "ORDER BY mnemonic_norm LIMIT 400"
    ).fetchall()]
    first = {m: resolve_semantic(conn, m, dataset_type="las").get("measurement") for m in mnemonics}
    second = {m: resolve_semantic(conn, m, dataset_type="las").get("measurement") for m in mnemonics}
    third = {m: resolve_semantic(conn, m, dataset_type="las").get("measurement") for m in mnemonics}
    assert first == second == third
