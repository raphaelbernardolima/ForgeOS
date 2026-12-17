//! ForgeOS Native — Arena-Allocated CAD Scene Kernel (`slotmap`).
//! Supports rotated walls, cylinders, gable roofs, real `.glb` triangle meshes,
//! multi-part architectural catalog assemblies, SketchUp Push/Pull, Undo/Redo, and JSON persistence.

use forge_math::{intersect_oriented_box, Aabb3, FaceAxis, Ray3, MM_TO_M, M_TO_MM};
use glam::{Mat4, Vec3};
use serde::{Deserialize, Serialize};
use slotmap::{new_key_type, SlotMap};

new_key_type! {
    /// Generational Arena handle for a 3D solid in `CadScene`.
    pub struct SolidId;
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MaterialPreset {
    Concrete,
    PlasterWhite,
    OakWood,
    DarkSteel,
    Travertine,
    Terracotta,
    FabricWarm,
    Grass,
    ArchGlass,
    PoolWater,
}

impl MaterialPreset {
    pub const ALL: [MaterialPreset; 10] = [
        MaterialPreset::Concrete,
        MaterialPreset::PlasterWhite,
        MaterialPreset::OakWood,
        MaterialPreset::DarkSteel,
        MaterialPreset::Travertine,
        MaterialPreset::Terracotta,
        MaterialPreset::FabricWarm,
        MaterialPreset::Grass,
        MaterialPreset::ArchGlass,
        MaterialPreset::PoolWater,
    ];

    pub fn label(self) -> &'static str {
        match self {
            MaterialPreset::Concrete => "Concreto Aparente",
            MaterialPreset::PlasterWhite => "Alvenaria Branca",
            MaterialPreset::OakWood => "Carvalho Natural",
            MaterialPreset::DarkSteel => "Aço Preto Fosco",
            MaterialPreset::Travertine => "Mármore Travertino",
            MaterialPreset::Terracotta => "Telha / Terracota",
            MaterialPreset::FabricWarm => "Linho Estofado",
            MaterialPreset::Grass => "Grama Paisagismo",
            MaterialPreset::ArchGlass => "Vidro Arquitetônico",
            MaterialPreset::PoolWater => "Água Piscina",
        }
    }

    /// Material ID passed to WGSL for world-space procedural triplanar detail.
    pub fn shader_id(self) -> f32 {
        match self {
            MaterialPreset::Concrete => 1.0,
            MaterialPreset::PlasterWhite => 2.0,
            MaterialPreset::OakWood => 3.0,
            MaterialPreset::DarkSteel => 4.0,
            MaterialPreset::Travertine => 5.0,
            MaterialPreset::Terracotta => 6.0,
            MaterialPreset::FabricWarm => 7.0,
            MaterialPreset::Grass => 8.0,
            MaterialPreset::ArchGlass => 9.0,
            MaterialPreset::PoolWater => 10.0,
        }
    }

    /// Returns `(rgba_linear, roughness, metallic)`.
    pub fn pbr(self) -> ([f32; 4], f32, f32) {
        match self {
            MaterialPreset::Concrete => ([0.58, 0.59, 0.57, 1.0], 0.84, 0.02),
            MaterialPreset::PlasterWhite => ([0.91, 0.90, 0.87, 1.0], 0.86, 0.0),
            MaterialPreset::OakWood => ([0.56, 0.36, 0.19, 1.0], 0.62, 0.0),
            MaterialPreset::DarkSteel => ([0.11, 0.13, 0.15, 1.0], 0.34, 0.86),
            MaterialPreset::Travertine => ([0.82, 0.78, 0.70, 1.0], 0.58, 0.0),
            MaterialPreset::Terracotta => ([0.64, 0.31, 0.21, 1.0], 0.78, 0.0),
            MaterialPreset::FabricWarm => ([0.78, 0.74, 0.68, 1.0], 0.92, 0.0),
            MaterialPreset::Grass => ([0.26, 0.42, 0.21, 1.0], 0.94, 0.0),
            MaterialPreset::ArchGlass => ([0.64, 0.84, 0.95, 0.28], 0.04, 0.10),
            MaterialPreset::PoolWater => ([0.06, 0.58, 0.68, 0.76], 0.05, 0.04),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ShapeKind {
    Box,
    Cylinder,
    GableRoof,
    /// Imported real 3D mesh (`.glb` / `.gltf`), stored normalized in `-0.5..0.5` local unit box.
    CustomMesh {
        positions: Vec<[f32; 3]>,
        normals: Vec<[f32; 3]>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CadSolid {
    pub name: String,
    /// Center position in millimeters (Y-up).
    pub center_mm: Vec3,
    /// Dimensions `[width_x, height_y, depth_z]` in millimeters.
    pub size_mm: Vec3,
    /// Horizontal Y-axis rotation in radians.
    pub yaw_rad: f32,
    pub shape: ShapeKind,
    pub color: [f32; 4],
    pub roughness: f32,
    pub metallic: f32,
    pub material: MaterialPreset,
}

impl CadSolid {
    pub fn new_box(
        name: impl Into<String>,
        center_mm: Vec3,
        size_mm: Vec3,
        material: MaterialPreset,
    ) -> Self {
        Self::with_shape(name, center_mm, size_mm, 0.0, ShapeKind::Box, material)
    }

    pub fn with_shape(
        name: impl Into<String>,
        center_mm: Vec3,
        size_mm: Vec3,
        yaw_rad: f32,
        shape: ShapeKind,
        material: MaterialPreset,
    ) -> Self {
        let (color, roughness, metallic) = material.pbr();
        Self {
            name: name.into(),
            center_mm,
            size_mm: size_mm.max(Vec3::splat(20.0)),
            yaw_rad,
            shape,
            color,
            roughness,
            metallic,
            material,
        }
    }

    pub fn world_bounds_meters(&self) -> Aabb3 {
        let c = self.center_mm * MM_TO_M;
        let s = self.size_mm * MM_TO_M;
        let cos_y = self.yaw_rad.cos().abs();
        let sin_y = self.yaw_rad.sin().abs();
        let rot_size = Vec3::new(s.x * cos_y + s.z * sin_y, s.y, s.x * sin_y + s.z * cos_y);
        Aabb3::from_center_size(c, rot_size)
    }

    pub fn apply_material(&mut self, material: MaterialPreset) {
        let (color, roughness, metallic) = material.pbr();
        self.material = material;
        self.color = color;
        self.roughness = roughness;
        self.metallic = metallic;
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CatalogItem {
    DoorComplete,
    WindowPanoramic,
    ModernSofa,
    DiningTableSet,
    FloatingStair,
    GableRoofModule,
    LandscapeTree,
}

impl CatalogItem {
    pub const ALL: [CatalogItem; 7] = [
        CatalogItem::DoorComplete,
        CatalogItem::WindowPanoramic,
        CatalogItem::ModernSofa,
        CatalogItem::DiningTableSet,
        CatalogItem::FloatingStair,
        CatalogItem::GableRoofModule,
        CatalogItem::LandscapeTree,
    ];

    pub fn label(self) -> &'static str {
        match self {
            CatalogItem::DoorComplete => "Porta Completa Carvalho",
            CatalogItem::WindowPanoramic => "Janela c/ Esquadria",
            CatalogItem::ModernSofa => "Sofá Lounge + Mesa",
            CatalogItem::DiningTableSet => "Mesa Jantar + Bancos",
            CatalogItem::FloatingStair => "Escada Moderna 10 Degraus",
            CatalogItem::GableRoofModule => "Telhado Duas Águas",
            CatalogItem::LandscapeTree => "Árvore Paisagística",
        }
    }
}

#[derive(Debug, Clone)]
pub struct RayHit {
    pub id: SolidId,
    pub face: FaceAxis,
    pub distance_m: f32,
    pub hit_point_mm: Vec3,
}

#[derive(Debug, Clone)]
struct SceneSnapshot {
    solids: SlotMap<SolidId, CadSolid>,
    selected: Option<SolidId>,
}

#[derive(Serialize, Deserialize)]
struct SerializedProject {
    version: u32,
    solids: Vec<CadSolid>,
}

/// Arena-backed CAD document with Undo/Redo, wall/slab drawing, catalog spawning, and `.glb` import.
pub struct CadScene {
    pub solids: SlotMap<SolidId, CadSolid>,
    pub selected: Option<SolidId>,
    undo_stack: Vec<SceneSnapshot>,
    redo_stack: Vec<SceneSnapshot>,
}

impl Default for CadScene {
    fn default() -> Self {
        Self::new_architectural_pavilion()
    }
}

impl CadScene {
    pub fn new_empty() -> Self {
        Self {
            solids: SlotMap::with_key(),
            selected: None,
            undo_stack: Vec::new(),
            redo_stack: Vec::new(),
        }
    }

    /// Detailed contemporary villa with lawn, recessed pool, interior sofa, floating stair, mullions & multi-canopy tree.
    pub fn new_architectural_pavilion() -> Self {
        let mut scene = Self::new_empty();

        // Landscaped garden lawn base
        scene.insert_raw(CadSolid::new_box(
            "Jardim Gramado",
            Vec3::new(0.0, 25.0, 200.0),
            Vec3::new(15600.0, 50.0, 13200.0),
            MaterialPreset::Grass,
        ));
        // Travertine terrace slab
        scene.insert_raw(CadSolid::new_box(
            "Plataforma Travertino",
            Vec3::new(0.0, 135.0, 0.0),
            Vec3::new(10800.0, 220.0, 8000.0),
            MaterialPreset::Travertine,
        ));
        // Oak wood pool deck
        scene.insert_raw(CadSolid::new_box(
            "Deck Carvalho",
            Vec3::new(-2450.0, 275.0, 2350.0),
            Vec3::new(4700.0, 60.0, 2500.0),
            MaterialPreset::OakWood,
        ));
        // Pool recessed floor, marble rim & translucent turquoise water
        scene.insert_raw(CadSolid::new_box(
            "Fundo Piscina",
            Vec3::new(2350.0, 255.0, 2350.0),
            Vec3::new(4600.0, 35.0, 2400.0),
            MaterialPreset::DarkSteel,
        ));
        scene.insert_raw(CadSolid::new_box(
            "Borda Piscina Travertino",
            Vec3::new(2350.0, 285.0, 3610.0),
            Vec3::new(4760.0, 95.0, 150.0),
            MaterialPreset::Travertine,
        ));
        scene.insert_raw(CadSolid::new_box(
            "Água Piscina",
            Vec3::new(2350.0, 295.0, 2350.0),
            Vec3::new(4520.0, 44.0, 2340.0),
            MaterialPreset::PoolWater,
        ));

        // Ground-floor structural walls
        scene.insert_raw(CadSolid::new_box(
            "Parede Concreto Esq.",
            Vec3::new(-4500.0, 1745.0, -750.0),
            Vec3::new(220.0, 3000.0, 4900.0),
            MaterialPreset::Concrete,
        ));
        scene.insert_raw(CadSolid::new_box(
            "Parede Fundo Térreo",
            Vec3::new(0.0, 1745.0, -3100.0),
            Vec3::new(9200.0, 3000.0, 220.0),
            MaterialPreset::PlasterWhite,
        ));

        // Interior Living Sofa + Coffee Table (visible through panoramic glass!)
        scene.spawn_catalog_raw(CatalogItem::ModernSofa, Vec3::new(1100.0, 245.0, -1400.0));

        // Monumental Oak Pivot Door + Brass/Steel Handle
        scene.insert_raw(CadSolid::new_box(
            "Porta Pivotante Carvalho",
            Vec3::new(-3150.0, 1595.0, 750.0),
            Vec3::new(1350.0, 2700.0, 80.0),
            MaterialPreset::OakWood,
        ));
        scene.insert_raw(CadSolid::new_box(
            "Puxador Porta",
            Vec3::new(-2650.0, 1450.0, 815.0),
            Vec3::new(36.0, 950.0, 45.0),
            MaterialPreset::DarkSteel,
        ));

        // Slim Steel Columns & Window Mullions
        for (i, x) in [-1650.0_f32, 250.0, 2150.0, 4150.0].iter().enumerate() {
            let w = if i == 3 { 140.0 } else { 64.0 };
            scene.insert_raw(CadSolid::new_box(
                format!("Esquadria / Pilar #{}", i + 1),
                Vec3::new(*x, 1745.0, 750.0),
                Vec3::new(w, 3000.0, 95.0),
                MaterialPreset::DarkSteel,
            ));
        }

        // Cantilevered Mid-Floor Concrete Slab
        scene.insert_raw(CadSolid::new_box(
            "Laje em Balanço Concreto",
            Vec3::new(200.0, 3385.0, -250.0),
            Vec3::new(10000.0, 280.0, 6000.0),
            MaterialPreset::Concrete,
        ));

        // Upper Master Suite
        scene.insert_raw(CadSolid::new_box(
            "Suíte Superior Alvenaria",
            Vec3::new(-1950.0, 4975.0, -780.0),
            Vec3::new(4300.0, 2900.0, 4500.0),
            MaterialPreset::PlasterWhite,
        ));
        scene.insert_raw(CadSolid::new_box(
            "Empena Concreto Dir.",
            Vec3::new(4750.0, 4975.0, -400.0),
            Vec3::new(220.0, 2900.0, 5200.0),
            MaterialPreset::Concrete,
        ));
        for (i, x) in [1450.0_f32, 3100.0].iter().enumerate() {
            scene.insert_raw(CadSolid::new_box(
                format!("Esquadria Superior #{}", i + 1),
                Vec3::new(*x, 4975.0, 1520.0),
                Vec3::new(56.0, 2900.0, 80.0),
                MaterialPreset::DarkSteel,
            ));
        }
        scene.insert_raw(CadSolid::new_box(
            "Cobertura Platibanda",
            Vec3::new(400.0, 6585.0, -300.0),
            Vec3::new(10000.0, 320.0, 6100.0),
            MaterialPreset::Concrete,
        ));

        // Vertical Oak Brise-Soleil louvers (cast crisp real-time shadow stripes!)
        for i in 0..9 {
            let bx = -3850.0 + (i as f32) * 320.0;
            scene.insert_raw(CadSolid::new_box(
                format!("Brise Carvalho #{}", i + 1),
                Vec3::new(bx, 4975.0, 1540.0),
                Vec3::new(58.0, 2840.0, 160.0),
                MaterialPreset::OakWood,
            ));
        }

        // Balcony handrail
        scene.insert_raw(CadSolid::new_box(
            "Corrimão Metálico Varanda",
            Vec3::new(200.0, 4585.0, 2650.0),
            Vec3::new(9850.0, 45.0, 56.0),
            MaterialPreset::DarkSteel,
        ));

        // Multi-canopy architectural garden tree (cylindrical trunk + layered organic canopies)
        scene.spawn_catalog_raw(CatalogItem::LandscapeTree, Vec3::new(-5900.0, 50.0, 2400.0));

        // Panoramic Glass Facades & Balcony Guardrail
        scene.insert_raw(CadSolid::new_box(
            "Fachada Vidro Térreo",
            Vec3::new(1250.0, 1745.0, 750.0),
            Vec3::new(5700.0, 2880.0, 24.0),
            MaterialPreset::ArchGlass,
        ));
        scene.insert_raw(CadSolid::new_box(
            "Vidraça Suíte Master",
            Vec3::new(2450.0, 4975.0, 1520.0),
            Vec3::new(4550.0, 2840.0, 24.0),
            MaterialPreset::ArchGlass,
        ));
        scene.insert_raw(CadSolid::new_box(
            "Guarda-Corpo Vidro Varanda",
            Vec3::new(200.0, 4045.0, 2650.0),
            Vec3::new(9850.0, 1020.0, 16.0),
            MaterialPreset::ArchGlass,
        ));

        scene
    }

    /// Cozy Gable-Roof Cottage preset (pitched terracotta roof, porch columns, oak door & windows).
    pub fn new_gable_cottage() -> Self {
        let mut scene = Self::new_empty();
        scene.insert_raw(CadSolid::new_box(
            "Jardim Gramado",
            Vec3::new(0.0, 25.0, 0.0),
            Vec3::new(14000.0, 50.0, 12000.0),
            MaterialPreset::Grass,
        ));
        scene.insert_raw(CadSolid::new_box(
            "Base Varanda Pedra",
            Vec3::new(0.0, 140.0, 300.0),
            Vec3::new(8200.0, 180.0, 7400.0),
            MaterialPreset::Travertine,
        ));
        // Main house body
        scene.insert_raw(CadSolid::new_box(
            "Corpo Alvenaria Casa",
            Vec3::new(0.0, 1630.0, -450.0),
            Vec3::new(7200.0, 2800.0, 5200.0),
            MaterialPreset::PlasterWhite,
        ));
        // Pitched gable roof overhanging porch
        scene.insert_raw(CadSolid::with_shape(
            "Telhado Duas Águas Terracota",
            Vec3::new(0.0, 3830.0, 200.0),
            Vec3::new(8000.0, 1600.0, 7200.0),
            0.0,
            ShapeKind::GableRoof,
            MaterialPreset::Terracotta,
        ));
        // Porch wooden columns
        for x in [-3400.0_f32, -1200.0, 1200.0, 3400.0] {
            scene.insert_raw(CadSolid::new_box(
                "Pilar Varanda Madeira",
                Vec3::new(x, 1630.0, 3450.0),
                Vec3::new(160.0, 2800.0, 160.0),
                MaterialPreset::OakWood,
            ));
        }
        scene.spawn_catalog_raw(CatalogItem::DoorComplete, Vec3::new(0.0, 230.0, 2180.0));
        scene.spawn_catalog_raw(CatalogItem::WindowPanoramic, Vec3::new(-2150.0, 1150.0, 2180.0));
        scene.spawn_catalog_raw(CatalogItem::WindowPanoramic, Vec3::new(2150.0, 1150.0, 2180.0));
        scene.spawn_catalog_raw(CatalogItem::LandscapeTree, Vec3::new(-5100.0, 50.0, 2600.0));
        scene
    }

    fn insert_raw(&mut self, solid: CadSolid) -> SolidId {
        self.solids.insert(solid)
    }

    pub fn spawn_catalog(&mut self, item: CatalogItem, base_pos_mm: Vec3) -> SolidId {
        self.push_undo();
        let last = self.spawn_catalog_raw(item, base_pos_mm);
        self.selected = Some(last);
        last
    }

    fn spawn_catalog_raw(&mut self, item: CatalogItem, p: Vec3) -> SolidId {
        match item {
            CatalogItem::DoorComplete => {
                self.insert_raw(CadSolid::new_box(
                    "Batente Porta",
                    p + Vec3::new(0.0, 1100.0, 0.0),
                    Vec3::new(1020.0, 2200.0, 140.0),
                    MaterialPreset::DarkSteel,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Puxador Porta",
                    p + Vec3::new(340.0, 1050.0, 65.0),
                    Vec3::new(28.0, 600.0, 40.0),
                    MaterialPreset::DarkSteel,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Folha Porta Carvalho",
                    p + Vec3::new(0.0, 1080.0, 0.0),
                    Vec3::new(920.0, 2140.0, 60.0),
                    MaterialPreset::OakWood,
                ))
            }
            CatalogItem::WindowPanoramic => {
                self.insert_raw(CadSolid::new_box(
                    "Peitoril / Caixilho Inf.",
                    p + Vec3::new(0.0, 30.0, 0.0),
                    Vec3::new(1800.0, 60.0, 140.0),
                    MaterialPreset::DarkSteel,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Caixilho Sup.",
                    p + Vec3::new(0.0, 1270.0, 0.0),
                    Vec3::new(1800.0, 60.0, 140.0),
                    MaterialPreset::DarkSteel,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Montante Central Janela",
                    p + Vec3::new(0.0, 650.0, 0.0),
                    Vec3::new(48.0, 1240.0, 110.0),
                    MaterialPreset::DarkSteel,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Vidro Janela",
                    p + Vec3::new(0.0, 650.0, 0.0),
                    Vec3::new(1740.0, 1200.0, 24.0),
                    MaterialPreset::ArchGlass,
                ))
            }
            CatalogItem::ModernSofa => {
                self.insert_raw(CadSolid::new_box(
                    "Base Sofá Carvalho",
                    p + Vec3::new(0.0, 90.0, 0.0),
                    Vec3::new(2400.0, 120.0, 950.0),
                    MaterialPreset::OakWood,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Assento Sofá Linho",
                    p + Vec3::new(0.0, 260.0, 40.0),
                    Vec3::new(2200.0, 220.0, 840.0),
                    MaterialPreset::FabricWarm,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Braço Sofá Esq.",
                    p + Vec3::new(-1100.0, 380.0, 0.0),
                    Vec3::new(180.0, 460.0, 920.0),
                    MaterialPreset::FabricWarm,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Braço Sofá Dir.",
                    p + Vec3::new(1100.0, 380.0, 0.0),
                    Vec3::new(180.0, 460.0, 920.0),
                    MaterialPreset::FabricWarm,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Mesa Centro Carvalho",
                    p + Vec3::new(0.0, 170.0, 1050.0),
                    Vec3::new(1200.0, 340.0, 650.0),
                    MaterialPreset::OakWood,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Encosto Sofá Linho",
                    p + Vec3::new(0.0, 520.0, -350.0),
                    Vec3::new(2200.0, 460.0, 220.0),
                    MaterialPreset::FabricWarm,
                ))
            }
            CatalogItem::DiningTableSet => {
                self.insert_raw(CadSolid::new_box(
                    "Base Mesa Jantar",
                    p + Vec3::new(0.0, 360.0, 0.0),
                    Vec3::new(1100.0, 720.0, 420.0),
                    MaterialPreset::DarkSteel,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Banco Jantar Frontal",
                    p + Vec3::new(0.0, 230.0, 780.0),
                    Vec3::new(1800.0, 460.0, 400.0),
                    MaterialPreset::OakWood,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Banco Jantar Traseiro",
                    p + Vec3::new(0.0, 230.0, -780.0),
                    Vec3::new(1800.0, 460.0, 400.0),
                    MaterialPreset::OakWood,
                ));
                self.insert_raw(CadSolid::new_box(
                    "Tampo Mesa Carvalho",
                    p + Vec3::new(0.0, 750.0, 0.0),
                    Vec3::new(2100.0, 60.0, 1000.0),
                    MaterialPreset::OakWood,
                ))
            }
            CatalogItem::FloatingStair => {
                let mut last = self.insert_raw(CadSolid::new_box(
                    "Viga Espinha Escada",
                    p + Vec3::new(1350.0, 1400.0, 0.0),
                    Vec3::new(3000.0, 180.0, 180.0),
                    MaterialPreset::DarkSteel,
                ));
                for i in 0..10 {
                    let fi = i as f32;
                    last = self.insert_raw(CadSolid::new_box(
                        format!("Degrau Carvalho #{}", i + 1),
                        p + Vec3::new(fi * 290.0, 280.0 + fi * 280.0, 0.0),
                        Vec3::new(310.0, 65.0, 1050.0),
                        MaterialPreset::OakWood,
                    ));
                }
                last
            }
            CatalogItem::GableRoofModule => self.insert_raw(CadSolid::with_shape(
                "Telhado Duas Águas",
                p + Vec3::new(0.0, 750.0, 0.0),
                Vec3::new(6000.0, 1500.0, 5000.0),
                0.0,
                ShapeKind::GableRoof,
                MaterialPreset::Terracotta,
            )),
            CatalogItem::LandscapeTree => {
                self.insert_raw(CadSolid::with_shape(
                    "Tronco Árvore",
                    p + Vec3::new(0.0, 1050.0, 0.0),
                    Vec3::new(240.0, 2100.0, 240.0),
                    0.0,
                    ShapeKind::Cylinder,
                    MaterialPreset::OakWood,
                ));
                // Layered organic flat cylindrical/ellipsoidal foliage tiers (architectural maquette style, zero toy sphere)
                self.insert_raw(CadSolid::with_shape(
                    "Copa Inferior",
                    p + Vec3::new(-180.0, 2150.0, 120.0),
                    Vec3::new(2100.0, 620.0, 1950.0),
                    0.0,
                    ShapeKind::Cylinder,
                    MaterialPreset::Grass,
                ));
                self.insert_raw(CadSolid::with_shape(
                    "Copa Média",
                    p + Vec3::new(220.0, 2650.0, -140.0),
                    Vec3::new(1750.0, 580.0, 1680.0),
                    0.0,
                    ShapeKind::Cylinder,
                    MaterialPreset::Grass,
                ));
                self.insert_raw(CadSolid::with_shape(
                    "Copa Topo",
                    p + Vec3::new(-40.0, 3100.0, 40.0),
                    Vec3::new(1250.0, 500.0, 1200.0),
                    0.0,
                    ShapeKind::Cylinder,
                    MaterialPreset::Grass,
                ))
            }
        }
    }

    /// Draws an architectural wall between two 3D floor points (any angle!).
    pub fn add_wall_between(
        &mut self,
        start_mm: Vec3,
        end_mm: Vec3,
        height_mm: f32,
        thickness_mm: f32,
        material: MaterialPreset,
    ) -> Option<SolidId> {
        let delta = Vec3::new(end_mm.x - start_mm.x, 0.0, end_mm.z - start_mm.z);
        let length_mm = delta.length();
        if length_mm < 100.0 {
            return None;
        }
        let yaw_rad = (-delta.z).atan2(delta.x);
        let base_y = start_mm.y.min(end_mm.y);
        let center = Vec3::new(
            (start_mm.x + end_mm.x) * 0.5,
            base_y + height_mm * 0.5,
            (start_mm.z + end_mm.z) * 0.5,
        );
        let wall = CadSolid::with_shape(
            format!("Parede ({:.0} mm)", length_mm),
            center,
            Vec3::new(length_mm, height_mm, thickness_mm),
            yaw_rad,
            ShapeKind::Box,
            material,
        );
        Some(self.add_solid(wall))
    }

    /// Draws a rectangular floor slab or block between two opposite corners.
    pub fn add_slab_between(
        &mut self,
        a_mm: Vec3,
        b_mm: Vec3,
        height_mm: f32,
        material: MaterialPreset,
    ) -> Option<SolidId> {
        let w = (b_mm.x - a_mm.x).abs();
        let d = (b_mm.z - a_mm.z).abs();
        if w < 100.0 || d < 100.0 {
            return None;
        }
        let base_y = a_mm.y.max(0.0);
        let center = Vec3::new((a_mm.x + b_mm.x) * 0.5, base_y + height_mm * 0.5, (a_mm.z + b_mm.z) * 0.5);
        Some(self.add_solid(CadSolid::new_box(
            format!("Laje / Piso ({:.0}×{:.0} mm)", w, d),
            center,
            Vec3::new(w, height_mm, d),
            material,
        )))
    }

    /// Imports a real `.glb` / `.gltf` 3D asset from raw bytes, normalizing it to `target_height_mm`.
    pub fn import_glb_bytes(
        &mut self,
        name: &str,
        bytes: &[u8],
        place_at_mm: Vec3,
        target_height_mm: f32,
        material: MaterialPreset,
    ) -> Result<SolidId, String> {
        let (doc, buffers, _) =
            gltf::import_slice(bytes).map_err(|e| format!("Falha ao ler .GLB/.GLTF: {e}"))?;

        let mut raw_positions: Vec<Vec3> = Vec::new();
        let mut raw_normals: Vec<Vec3> = Vec::new();

        for scene in doc.scenes() {
            for node in scene.nodes() {
                collect_gltf_node(&node, Mat4::IDENTITY, &buffers, &mut raw_positions, &mut raw_normals);
            }
        }

        if raw_positions.len() < 3 {
            return Err("O arquivo .GLB não contém triângulos 3D válidos.".to_string());
        }

        let mut min_v = Vec3::splat(f32::INFINITY);
        let mut max_v = Vec3::splat(f32::NEG_INFINITY);
        for p in &raw_positions {
            min_v = min_v.min(*p);
            max_v = max_v.max(*p);
        }
        let ext = (max_v - min_v).max(Vec3::splat(1e-4));
        let center_src = (min_v + max_v) * 0.5;

        // Normalize vertex positions into `-0.5..0.5` unit cube and compute physical size in mm
        let scale_mm = target_height_mm.max(200.0) / ext.y;
        let size_mm = ext * scale_mm;

        let norm_positions: Vec<[f32; 3]> = raw_positions
            .iter()
            .map(|p| ((*p - center_src) / ext).to_array())
            .collect();
        let norm_normals: Vec<[f32; 3]> = raw_normals
            .iter()
            .map(|n| n.normalize_or_zero().to_array())
            .collect();

        let solid = CadSolid::with_shape(
            name,
            Vec3::new(place_at_mm.x, place_at_mm.y + size_mm.y * 0.5, place_at_mm.z),
            size_mm,
            0.0,
            ShapeKind::CustomMesh {
                positions: norm_positions,
                normals: norm_normals,
            },
            material,
        );
        Ok(self.add_solid(solid))
    }

    pub fn to_json(&self) -> Result<String, String> {
        let project = SerializedProject {
            version: 2,
            solids: self.solids.values().cloned().collect(),
        };
        serde_json::to_string_pretty(&project).map_err(|e| e.to_string())
    }

    pub fn from_json(json: &str) -> Result<Self, String> {
        let project: SerializedProject =
            serde_json::from_str(json).map_err(|e| format!("Arquivo inválido: {e}"))?;
        let mut scene = Self::new_empty();
        for s in project.solids {
            scene.insert_raw(s);
        }
        Ok(scene)
    }

    pub fn push_undo(&mut self) {
        self.undo_stack.push(SceneSnapshot {
            solids: self.solids.clone(),
            selected: self.selected,
        });
        if self.undo_stack.len() > 64 {
            self.undo_stack.remove(0);
        }
        self.redo_stack.clear();
    }

    pub fn undo(&mut self) -> bool {
        if let Some(prev) = self.undo_stack.pop() {
            self.redo_stack.push(SceneSnapshot {
                solids: self.solids.clone(),
                selected: self.selected,
            });
            self.solids = prev.solids;
            self.selected = prev.selected;
            true
        } else {
            false
        }
    }

    pub fn redo(&mut self) -> bool {
        if let Some(next) = self.redo_stack.pop() {
            self.undo_stack.push(SceneSnapshot {
                solids: self.solids.clone(),
                selected: self.selected,
            });
            self.solids = next.solids;
            self.selected = next.selected;
            true
        } else {
            false
        }
    }

    pub fn add_solid(&mut self, solid: CadSolid) -> SolidId {
        self.push_undo();
        let id = self.solids.insert(solid);
        self.selected = Some(id);
        id
    }

    pub fn delete_selected(&mut self) -> bool {
        if let Some(id) = self.selected {
            self.push_undo();
            self.solids.remove(id);
            self.selected = None;
            true
        } else {
            false
        }
    }

    pub fn duplicate_selected(&mut self) -> Option<SolidId> {
        let id = self.selected?;
        let mut clone = self.solids.get(id)?.clone();
        clone.name = format!("{} (Cópia)", clone.name);
        clone.center_mm.x += clone.size_mm.x.max(400.0) + 200.0;
        Some(self.add_solid(clone))
    }

    /// SketchUp-style Face Push/Pull supporting rotated walls & solids!
    pub fn push_pull_face(&mut self, id: SolidId, face: FaceAxis, delta_mm: f32) -> bool {
        let Some(solid) = self.solids.get_mut(id) else {
            return false;
        };
        let min_dim = 40.0;
        let axis_idx = match face {
            FaceAxis::PosX | FaceAxis::NegX => 0,
            FaceAxis::PosY | FaceAxis::NegY => 1,
            FaceAxis::PosZ | FaceAxis::NegZ => 2,
        };

        let old_size = solid.size_mm[axis_idx];
        let new_size = (old_size + delta_mm).max(min_dim);
        let actual_delta = new_size - old_size;
        if actual_delta.abs() < 1e-4 {
            return false;
        }

        solid.size_mm[axis_idx] = new_size;
        let world_dir = face.world_normal(solid.yaw_rad);
        solid.center_mm += world_dir * (actual_delta * 0.5);
        true
    }

    /// Raycasts against every oriented solid in the arena and returns the closest hit.
    pub fn raycast(&self, ray: &Ray3) -> Option<RayHit> {
        let mut best: Option<RayHit> = None;
        for (id, solid) in &self.solids {
            if let Some((dist, face)) = intersect_oriented_box(
                solid.center_mm * MM_TO_M,
                solid.size_mm * MM_TO_M,
                solid.yaw_rad,
                ray,
            ) {
                if best.as_ref().map_or(true, |b| dist < b.distance_m) {
                    best = Some(RayHit {
                        id,
                        face,
                        distance_m: dist,
                        hit_point_mm: ray.at(dist) * M_TO_MM,
                    });
                }
            }
        }
        best
    }

    pub fn bounds_meters(&self) -> Aabb3 {
        let mut iter = self.solids.values();
        let Some(first) = iter.next() else {
            return Aabb3::from_center_size(Vec3::new(0.0, 1.0, 0.0), Vec3::new(8.0, 2.0, 8.0));
        };
        let mut acc = first.world_bounds_meters();
        for solid in iter {
            acc = acc.union(&solid.world_bounds_meters());
        }
        acc
    }
}

fn collect_gltf_node(
    node: &gltf::Node<'_>,
    parent_transform: Mat4,
    buffers: &[gltf::buffer::Data],
    out_positions: &mut Vec<Vec3>,
    out_normals: &mut Vec<Vec3>,
) {
    let local = Mat4::from_cols_array_2d(&node.transform().matrix());
    let world = parent_transform * local;

    if let Some(mesh) = node.mesh() {
        for prim in mesh.primitives() {
            if prim.mode() != gltf::mesh::Mode::Triangles {
                continue;
            }
            let reader = prim.reader(|buffer| Some(&buffers[buffer.index()]));
            let Some(pos_iter) = reader.read_positions() else {
                continue;
            };
            let positions: Vec<Vec3> = pos_iter
                .map(|p| world.transform_point3(Vec3::from_array(p)))
                .collect();
            let normals: Option<Vec<Vec3>> = reader.read_normals().map(|ni| {
                ni.map(|n| world.transform_vector3(Vec3::from_array(n)).normalize_or_zero())
                    .collect()
            });

            let indices: Vec<u32> = if let Some(idx_iter) = reader.read_indices() {
                idx_iter.into_u32().collect()
            } else {
                (0..positions.len() as u32).collect()
            };

            for tri in indices.chunks_exact(3) {
                let (i0, i1, i2) = (tri[0] as usize, tri[1] as usize, tri[2] as usize);
                if i0 >= positions.len() || i1 >= positions.len() || i2 >= positions.len() {
                    continue;
                }
                let (p0, p1, p2) = (positions[i0], positions[i1], positions[i2]);
                let face_n = (p1 - p0).cross(p2 - p0).normalize_or_zero();
                out_positions.extend_from_slice(&[p0, p1, p2]);
                if let Some(ns) = &normals {
                    out_normals.push(*ns.get(i0).unwrap_or(&face_n));
                    out_normals.push(*ns.get(i1).unwrap_or(&face_n));
                    out_normals.push(*ns.get(i2).unwrap_or(&face_n));
                } else {
                    out_normals.extend_from_slice(&[face_n, face_n, face_n]);
                }
            }
        }
    }

    for child in node.children() {
        collect_gltf_node(&child, world, buffers, out_positions, out_normals);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn push_pull_keeps_opposite_face_anchored() {
        let mut scene = CadScene::new_empty();
        let id = scene.add_solid(CadSolid::new_box(
            "Parede",
            Vec3::new(0.0, 1000.0, 0.0),
            Vec3::new(2000.0, 2000.0, 200.0),
            MaterialPreset::Concrete,
        ));
        assert!(scene.push_pull_face(id, FaceAxis::PosY, 500.0));
        let s = scene.solids.get(id).unwrap();
        assert_eq!(s.size_mm.y, 2500.0);
        assert_eq!(s.center_mm.y, 1250.0);
    }

    #[test]
    fn wall_drawing_and_json_roundtrip_work() {
        let mut scene = CadScene::new_empty();
        let wid = scene
            .add_wall_between(
                Vec3::new(0.0, 0.0, 0.0),
                Vec3::new(3000.0, 0.0, 4000.0),
                2800.0,
                180.0,
                MaterialPreset::PlasterWhite,
            )
            .expect("wall should be created");
        let w = scene.solids.get(wid).unwrap();
        assert!((w.size_mm.x - 5000.0).abs() < 1.0);

        let json = scene.to_json().unwrap();
        let loaded = CadScene::from_json(&json).unwrap();
        assert_eq!(loaded.solids.len(), 1);
    }
}
