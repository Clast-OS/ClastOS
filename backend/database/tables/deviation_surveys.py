"""Deviation survey tables."""


def create_deviation_surveys_table(conn):
    """Create deviation_surveys table."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS deviation_surveys (
            survey_id TEXT PRIMARY KEY,
            well_id TEXT NOT NULL REFERENCES wells(well_id),
            survey_name TEXT NOT NULL,
            survey_type TEXT NOT NULL,
            survey_date DATE,
            is_primary BOOLEAN NOT NULL DEFAULT FALSE,
            source_file_id TEXT
        )
    """)


def create_deviation_survey_data_table(conn):
    """Create deviation_survey_data table."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS deviation_survey_data (
            survey_id TEXT NOT NULL REFERENCES deviation_surveys(survey_id),
            md DOUBLE NOT NULL,
            md_original DOUBLE NOT NULL,
            inclination DOUBLE NOT NULL,
            azimuth DOUBLE NOT NULL,
            tvd DOUBLE NOT NULL,
            tvd_original DOUBLE NOT NULL,
            northing DOUBLE NOT NULL,
            easting DOUBLE NOT NULL,
            unit_original TEXT NOT NULL
        )
    """)
