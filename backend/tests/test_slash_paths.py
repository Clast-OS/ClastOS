"""Absolute file paths must not hijack chat into the slash-command path."""

from agent.slash_parse import has_slash_command


def test_absolute_posix_path_is_not_a_slash_command():
    assert not has_slash_command(
        "load_files_from_folder with folder_path = "
        "/Users/evaristo_ariza/Side_Projects/PINN/las_files, dry_run = true."
    )


def test_bare_path_only_is_not_a_slash_command():
    assert not has_slash_command("/Users/evaristo_ariza/Side_Projects/PINN/las_files")


def test_real_commands_still_detected():
    assert has_slash_command("/wells")
    assert has_slash_command("please run /wells now")
    assert has_slash_command("/well CRAIGs")
    assert has_slash_command("run /big-archive-intake on the archive")
