"""Static frontend anchor and the library's provenance, shared by register and derived entities."""
from genesis_wp import register_group
from genesis_wp.const import KEY_ADDRESS, KEY_REG_TYPE, REGISTERS
from genesis_wp.provenance import value_origin

ANCHOR_ATTRIBUTES = frozenset({"register", "group", "origin", "reason_code"})


# DHF-REQ: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-240
class ProvenanceAnchor:
    """Frontend anchor, origin and missing-value reason of one entity.

    Capability attributes, because Home Assistant omits ordinary ones while an entity is
    unavailable, which is when the reason matters.
    """

    _unrecorded_attributes = ANCHOR_ATTRIBUTES

    def _anchor(self) -> dict:
        """The static frontend identity: ``register``, and ``group`` for a register."""
        raise NotImplementedError

    def _origin(self) -> str:
        """The origin the library declares."""
        raise NotImplementedError

    def _reason_code(self) -> str | None:
        """The library's reason code while the value is missing."""
        return None

    # DHF-REQ: genesis-wp-ha/requirement-15
    @property
    def capability_attributes(self):
        """Anchor and origin always; a reason only while the plant is read and the library declares one."""
        attributes = {**(super().capability_attributes or {}), **self._anchor(), "origin": self._origin()}
        reason = self._reason_code() if self.coordinator.last_update_success else None
        if reason is not None:
            attributes["reason_code"] = reason
        return attributes


# DHF-REQ: genesis-wp-ha/requirement-18
class RegisterAnchor(ProvenanceAnchor):
    """Expose the library's register identity without recording static metadata."""

    def _anchor(self):
        spec = REGISTERS[self.kind]
        return {
            "register": f"{spec[KEY_REG_TYPE]}_{spec[KEY_ADDRESS]}",
            "group": register_group(self.kind),
        }

    def _origin(self):
        return value_origin(self.coordinator.kind, self.kind)

    def _reason_code(self):
        return self.coordinator.thermia.value_reason(self.kind)
