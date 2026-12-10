"""Shared building specification. Every module reads this object."""

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class MaterialSelection(BaseModel):
    model_config = ConfigDict(extra="ignore")

    cement: str = "ppc"
    blocks: str = "aac_block"
    steel: str = "recycled_steel"
    insulation: str = "mineral_wool"
    roofing: str = "reflective_membrane"
    glass: str = "double_glazed"


class RoomSpec(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = "room"
    name: str = "Room"
    floor: int = Field(1, ge=1, le=3)
    type: str = "living"
    x: float = 0.0
    z: float = 0.0
    widthM: float = Field(4.0, ge=1.2, le=20.0)
    depthM: float = Field(4.0, ge=1.2, le=20.0)
    doors: list[dict[str, Any]] = Field(default_factory=list)
    windows: list[dict[str, Any]] = Field(default_factory=list)
    furniture: list[str] = Field(default_factory=list)


class WingSpec(BaseModel):
    model_config = ConfigDict(extra="ignore")

    x: float = 0.0
    z: float = 0.0
    widthM: float = Field(8.0, ge=3.0, le=30.0)
    depthM: float = Field(6.0, ge=3.0, le=24.0)
    floors: int = Field(1, ge=1, le=3)
    roofType: str = "Flat Slab"


class BuildingSpec(BaseModel):
    """Validated design parameters. Costs and carbon are never fields of this model."""

    model_config = ConfigDict(extra="ignore")

    name: str = "Untitled design"
    description: str = ""
    building_type: Literal["residential", "mixed_use"] = "residential"
    floors: int = Field(2, ge=1, le=3)
    length: float = Field(10, ge=6, le=30)
    width: float = Field(8, ge=5, le=24)
    floor_height: float = Field(3.0, ge=2.7, le=4.2)
    bedrooms: int = Field(2, ge=1, le=8)
    bathrooms: int = Field(2, ge=1, le=8)
    balcony: bool = False
    balcony_count: int = Field(0, ge=0, le=6)
    rooftop_garden: bool = False
    front_garden: bool = False
    has_central_courtyard: bool = False
    courtyard: dict[str, float] | None = None
    footprintShape: Literal["rectangle", "L-shape", "U-shape", "T-shape", "courtyard"] = "rectangle"
    wings: list[WingSpec] = Field(default_factory=list)
    vaastuZones: dict[str, str] = Field(default_factory=dict)
    vaastuScore: int | None = Field(default=None, ge=0, le=100)
    vaastuNotes: list[str] = Field(default_factory=list)
    climateAdvice: list[str] = Field(default_factory=list)
    rainwater_harvesting: bool = True
    solar_pv: bool = True
    interior_notes: str = ""
    interior_theme: Literal["terracotta_cane", "kota_lime", "chettinad_athangudi", "bamboo_terrazzo"] = "terracotta_cane"
    interior_priority: Literal["budget", "balanced", "max_green"] = "balanced"
    interior_floor_override: str | None = None
    interior_wall_override: str | None = None
    interior_joinery_override: str | None = None
    water_smart: bool = True
    bldc_fans: bool = False
    style: Literal["modern", "traditional", "minimal"] = "modern"
    typology: Literal["modern", "courtyard", "katcha", "aframe"] = "modern"
    architectural_style: str = "Modern"
    roof_type: str = "Flat Slab"
    rooms: list[RoomSpec] = Field(default_factory=list)
    sustainability_features: list[str] = Field(default_factory=list)
    budget: float = Field(3_500_000, gt=0, le=500_000_000)
    materials: MaterialSelection = Field(default_factory=MaterialSelection)
    priority: Literal["balanced", "cost", "carbon", "thermal", "waste"] = "balanced"
    delta_t: float = Field(8.0, ge=1, le=25)
    labour_percent: float = Field(0.40, ge=0, le=2.5)
    contingency_percent: float = Field(0.08, ge=0, le=0.3)
    locks: dict[str, bool] = Field(default_factory=dict)

    @model_validator(mode="after")
    def sync_fields(self) -> "BuildingSpec":
        if self.balcony_count > 0:
            self.balcony = True
        elif self.balcony:
            self.balcony_count = min(self.floors, 6)
        if self.balcony_count > 6:
            self.balcony_count = 6
        if self.has_central_courtyard:
            self.typology = "courtyard"
            if self.footprintShape == "rectangle":
                self.footprintShape = "courtyard"
            if self.courtyard is None:
                self.courtyard = {
                    "x": 0.0,
                    "z": -0.2,
                    "widthM": round(min(4.2, self.length * 0.28), 2),
                    "depthM": round(min(3.6, self.width * 0.28), 2),
                }
        return self


class ParseRequest(BaseModel):
    brief: str = Field(min_length=3, max_length=3000)
    current_spec: BuildingSpec | None = None
    floorplan_json: dict[str, Any] | None = None


class FloorplanParseRequest(BaseModel):
    image_base64: str = Field(min_length=16)
    mime_type: str = "image/png"
    brief: str = ""


class ProjectIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = Field(min_length=1, max_length=120)
    spec: BuildingSpec
    analysis: dict | None = None
    optimisation: dict | None = None
    baseline_carbon: float | None = None
    current_carbon: float | None = None


class ProjectRename(BaseModel):
    name: str = Field(min_length=1, max_length=120)
