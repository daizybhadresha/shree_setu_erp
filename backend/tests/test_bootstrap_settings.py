from app.bootstrap import BootstrapSettings


def test_bootstrap_settings_loads_one_time_values_from_env_file(tmp_path) -> None:
    env_file = tmp_path / "bootstrap.env"
    env_file.write_text(
        "\n".join(
            [
                "ORG_NAME=Example Enterprise",
                "ORG_SLUG=example-enterprise",
                "ADMIN_EMAIL=admin@example.com",
                "ADMIN_NAME=Workspace Admin",
                "ADMIN_PASSWORD=one-time-password",
            ]
        ),
        encoding="utf-8",
    )

    settings = BootstrapSettings(_env_file=env_file)

    assert settings.org_name == "Example Enterprise"
    assert settings.org_slug == "example-enterprise"
    assert settings.admin_email == "admin@example.com"
    assert settings.admin_password.get_secret_value() == "one-time-password"
