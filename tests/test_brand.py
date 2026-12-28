"""The integration ships its own brand icon, light and dark (requirement-39)."""

from pathlib import Path

from PIL import Image
from homeassistant.loader import async_get_integration

import custom_components.genesis_wp  # noqa: F401  # resolve the package before Home Assistant's testing config does

BRAND = Path(__file__).parents[1] / "custom_components" / "genesis_wp" / "brand"


# DHF-TEST: genesis-wp-ha/requirement-39 genesis-wp-ha/ac-227
async def test_brand_icons_are_served_from_the_integration(hass, enable_custom_integrations):
    integration = await async_get_integration(hass, "genesis_wp")
    assert integration.has_branding
    for name in ("icon.png", "dark_icon.png"):
        with Image.open(BRAND / name) as image:
            assert image.format == "PNG", name
            assert image.mode == "RGBA", name
            assert image.size == (256, 256), name
            assert image.getpixel((0, 0))[3] == 0, name
            # The tile itself is opaque.
            assert image.getpixel((128, 30))[3] == 255, name
