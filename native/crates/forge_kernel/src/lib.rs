//! ForgeOS Native — Arena-Allocated CAD Scene Kernel (`slotmap`).
//! Zero `Rc<RefCell>` borrow-checker fights, deterministic Undo/Redo,
//! SketchUp-style face Push/Pull, and 3D raycasting.

use forge_math::{Aabb3, FaceAxis, Ray3, MM_TO_M, M_TO_MM};
use glam::Vec3;
use slotmap::{new_key_type, SlotMap};

new_key_type! {
    /// Generational Arena handle for a 3D solid in `CadScene`.
    pub struct SolidId;
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MaterialPreset {
    Concrete,
    PlasterWhite,
    OakWood,
    DarkSteel,
    Travertine,
    ArchGlass,
    PoolWater,
}

impl MaterialPreset {
    pub const ALL: [MaterialPreset; 7] = [
        MaterialPreset::Concrete,
        MaterialPreset::PlasterWhite,
        MaterialPreset::OakWood,
        MaterialPreset::DarkSteel,
        MaterialPreset::Travertine,
        MaterialPreset::ArchGlass,
        MaterialPreset::PoolWater,
    ];

    pub fn label(self) -> &'static str {
        match self {
            MaterialPreset::Concrete => "Concreto Aparente",
            MaterialPreset::PlasterWhite => "Reboco Branco",
            MaterialPreset::OakWood => "Carvalho Natural",
            MaterialPreset::DarkSteel => "Aço Preto Fosco",
            MaterialPreset::Travertine => "Mármore Travertino",
            MaterialPreset::ArchGlass => "Vidro Arquitetônico",
            MaterialPreset::PoolWater => "Água Turquesa",
        }
    }

    /// Returns `(rgba_linear_ish, roughness, metallic)`.
    pub fn pbr(self) -> ([f32; 4], f32, f32) {
        match self {
            MaterialPreset::Concrete => ([0.62, 0.63, 0.61, 1.0], 0.85, 0.02),
            MaterialPreset::PlasterWhite => ([0.92, 0.91, 0.89, 1.0], 0.88, 0.0),
            MaterialPreset::OakWood => ([0.62, 0.42, 0.24, 1.0], 0.68, 0.0),
            MaterialPreset::DarkSteel => ([0.14, 0.16, 0.18, 1.0], 0.35, 0.85),
            MaterialPreset::Travertine => ([0.84, 0.80, 0.72, 1.0], 0.62, 0.0),
            MaterialPreset::ArchGlass => ([0.65, 0.84, 0.94, 0.32], 0.06, 0.12),
            MaterialPreset::PoolWater => ([0.08, 0.62, 0.72, 0.78], 0.08, 0.05),
        }
    }
}

#[derive(Debug, Clone)]
pub struct CadSolid {
    pub name: String,
    /// Center position in millimeters (Y-up).
    pub center_mm: Vec3,
    /// Dimensions `[width_x, height_y, depth_z]` in millimeters.
    pub size_mm: Vec3,
    pub color: [f32; 4],
    pub roughness: f32,
    pub metallic: f32,
    pub material: MaterialPreset,
}

impl CadSolid {
    pub fn new(name: impl Into<String>, center_mm: Vec3, size_mm: Vec3, material: MaterialPreset) -> Self {
        let (color, roughness, metallic) = material.pbr();
        Self {
            name: name.into(),
            center_mm,
            size_mm: size_mm.max(Vec3::splat(20.0)),
            color,
            roughness,
            metallic,
            material,
        }
    }

    pub fn aabb_meters(&self) -> Aabb3 {
        Aabb3::from_center_size(self.center_mm * MM_TO_M, self.size_mm * MM_TO_M)
    }

    pub fn apply_material(&mut self, material: MaterialPreset) {
        let (color, roughness, metallic) = material.pbr();
        self.material = material;
        self.color = color;
        self.roughness = roughness;
        self.metallic = metallic;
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

/// Arena-backed CAD document with Undo/Redo and SketchUp Push/Pull operations.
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

    /// Clean, realistic contemporary pavilion starter scene (zero "Roblox" spheres).
    pub fn new_architectural_pavilion() -> Self {
        let mut scene = Self::new_empty();
        // Travertine terrace slab
        scene.insert_raw(CadSolid::new(
            "Plataforma Travertino",
            Vec3::new(0.0, 110.0, 0.0),
            Vec3::new(10400.0, 220.0, 7600.0),
            MaterialPreset::Travertine,
        ));
        // Oak wood pool deck
        scene.insert_raw(CadSolid::new(
            "Deck Carvalho",
            Vec3::new(-2400.0, 250.0, 2250.0),
            Vec3::new(4600.0, 60.0, 2400.0),
            MaterialPreset::OakWood,
        ));
        // Pool recessed floor + water
        scene.insert_raw(CadSolid::new(
            "Fundo Piscina",
            Vec3::new(2300.0, 235.0, 2250.0),
            Vec3::new(4500.0, 30.0, 2300.0),
            MaterialPreset::DarkSteel,
        ));
        scene.insert_raw(CadSolid::new(
            "Espelho d'Água Piscina",
            Vec3::new(2300.0, 272.0, 2250.0),
            Vec3::new(4440.0, 44.0, 2240.0),
            MaterialPreset::PoolWater,
        ));
        // Ground-floor concrete left wall & white back wall
        scene.insert_raw(CadSolid::new(
            "Parede Concreto Esq.",
            Vec3::new(-4400.0, 1720.0, -700.0),
            Vec3::new(220.0, 3000.0, 4800.0),
            MaterialPreset::Concrete,
        ));
        scene.insert_raw(CadSolid::new(
            "Parede Fundo Térreo",
            Vec3::new(0.0, 1720.0, -3000.0),
            Vec3::new(9000.0, 3000.0, 220.0),
            MaterialPreset::PlasterWhite,
        ));
        // Monumental Oak Pivot Entry Door
        scene.insert_raw(CadSolid::new(
            "Porta Pivotante Carvalho",
            Vec3::new(-3100.0, 1570.0, 750.0),
            Vec3::new(1350.0, 2700.0, 80.0),
            MaterialPreset::OakWood,
        ));
        // Structural dark steel columns + glass mullions
        for (i, x) in [-1600.0_f32, 1200.0, 4100.0].iter().enumerate() {
            scene.insert_raw(CadSolid::new(
                format!("Pilar Metálico #{}", i + 1),
                Vec3::new(*x, 1720.0, 750.0),
                Vec3::new(140.0, 3000.0, 140.0),
                MaterialPreset::DarkSteel,
            ));
        }
        // Cantilevered Concrete Roof / Mid Slab
        scene.insert_raw(CadSolid::new(
            "Laje em Balanço Concreto",
            Vec3::new(200.0, 3360.0, -250.0),
            Vec3::new(9800.0, 280.0, 5800.0),
            MaterialPreset::Concrete,
        ));
        // Upper suite volume
        scene.insert_raw(CadSolid::new(
            "Volume Superior Alvenaria",
            Vec3::new(-1900.0, 4950.0, -750.0),
            Vec3::new(4200.0, 2900.0, 4400.0),
            MaterialPreset::PlasterWhite,
        ));
        scene.insert_raw(CadSolid::new(
            "Empena Concreto Dir.",
            Vec3::new(4700.0, 4950.0, -400.0),
            Vec3::new(220.0, 2900.0, 5100.0),
            MaterialPreset::Concrete,
        ));
        scene.insert_raw(CadSolid::new(
            "Cobertura Platibanda",
            Vec3::new(400.0, 6560.0, -300.0),
            Vec3::new(9800.0, 320.0, 5900.0),
            MaterialPreset::Concrete,
        ));
        // Vertical Oak Brise-Soleil louvers
        for i in 0..8 {
            let bx = -3700.0 + (i as f32) * 340.0;
            scene.insert_raw(CadSolid::new(
                format!("Brise Carvalho #{}", i + 1),
                Vec3::new(bx, 4950.0, 1520.0),
                Vec3::new(60.0, 2840.0, 160.0),
                MaterialPreset::OakWood,
            ));
        }
        // Balcony steel handrail
        scene.insert_raw(CadSolid::new(
            "Corrimão Metálico Varanda",
            Vec3::new(200.0, 4560.0, 2560.0),
            Vec3::new(9700.0, 45.0, 55.0),
            MaterialPreset::DarkSteel,
        ));
        // Panoramic Glass Facades + Smoked Balcony Guardrail (rendered last for clean alpha)
        scene.insert_raw(CadSolid::new(
            "Fachada Vidro Térreo",
            Vec3::new(1250.0, 1720.0, 750.0),
            Vec3::new(5600.0, 2860.0, 24.0),
            MaterialPreset::ArchGlass,
        ));
        scene.insert_raw(CadSolid::new(
            "Vidraça Suíte Master",
            Vec3::new(2400.0, 4950.0, 1520.0),
            Vec3::new(4500.0, 2820.0, 24.0),
            MaterialPreset::ArchGlass,
        ));
        scene.insert_raw(CadSolid::new(
            "Guarda-Corpo Vidro Varanda",
            Vec3::new(200.0, 4020.0, 2560.0),
            Vec3::new(9700.0, 1020.0, 16.0),
            MaterialPreset::ArchGlass,
        ));
        scene
    }

    fn insert_raw(&mut self, solid: CadSolid) -> SolidId {
        self.solids.insert(solid)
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

    /// SketchUp-style Face Push/Pull: moves ONLY the chosen face by `delta_mm` while keeping the opposite face anchored.
    pub fn push_pull_face(&mut self, id: SolidId, face: FaceAxis, delta_mm: f32) -> bool {
        let Some(solid) = self.solids.get_mut(id) else {
            return false;
        };
        let min_dim = 40.0;
        let (axis_idx, sign) = match face {
            FaceAxis::PosX => (0, 1.0_f32),
            FaceAxis::NegX => (0, -1.0_f32),
            FaceAxis::PosY => (1, 1.0_f32),
            FaceAxis::NegY => (1, -1.0_f32),
            FaceAxis::PosZ => (2, 1.0_f32),
            FaceAxis::NegZ => (2, -1.0_f32),
        };

        let old_size = solid.size_mm[axis_idx];
        let new_size = (old_size + delta_mm).max(min_dim);
        let actual_delta = new_size - old_size;
        if actual_delta.abs() < 1e-4 {
            return false;
        }

        solid.size_mm[axis_idx] = new_size;
        solid.center_mm[axis_idx] += sign * (actual_delta * 0.5);
        true
    }

    /// Raycasts against every solid in the arena and returns the closest hit.
    pub fn raycast(&self, ray: &Ray3) -> Option<RayHit> {
        let mut best: Option<RayHit> = None;
        for (id, solid) in &self.solids {
            let aabb = solid.aabb_meters();
            if let Some((dist, face)) = aabb.intersect_ray(ray) {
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

    /// Computes world-space bounding box in meters for Auto-Fit camera framing.
    pub fn bounds_meters(&self) -> Aabb3 {
        let mut iter = self.solids.values();
        let Some(first) = iter.next() else {
            return Aabb3::from_center_size(Vec3::new(0.0, 1.0, 0.0), Vec3::new(6.0, 2.0, 6.0));
        };
        let mut acc = first.aabb_meters();
        for solid in iter {
            acc = acc.union(&solid.aabb_meters());
        }
        acc
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn push_pull_keeps_opposite_face_anchored() {
        let mut scene = CadScene::new_empty();
        let id = scene.add_solid(CadSolid::new(
            "Parede",
            Vec3::new(0.0, 1000.0, 0.0),
            Vec3::new(2000.0, 2000.0, 200.0),
            MaterialPreset::Concrete,
        ));
        // Pull +Y top face up by +500mm -> bottom stays at Y=0, height becomes 2500, center Y becomes 1250
        assert!(scene.push_pull_face(id, FaceAxis::PosY, 500.0));
        let s = scene.solids.get(id).unwrap();
        assert_eq!(s.size_mm.y, 2500.0);
        assert_eq!(s.center_mm.y, 1250.0);
    }

    #[test]
    fn undo_and_redo_restore_deleted_solid() {
        let mut scene = CadScene::new_empty();
        let id = scene.add_solid(CadSolid::new(
            "Bloco",
            Vec3::new(0.0, 500.0, 0.0),
            Vec3::splat(1000.0),
            MaterialPreset::OakWood,
        ));
        assert_eq!(scene.solids.len(), 1);
        assert!(scene.delete_selected());
        assert_eq!(scene.solids.len(), 0);
        assert!(scene.undo());
        assert_eq!(scene.solids.len(), 1);
        assert_eq!(scene.selected, Some(id));
        assert!(scene.redo());
        assert_eq!(scene.solids.len(), 0);
    }
}
