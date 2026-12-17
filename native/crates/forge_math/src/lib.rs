//! ForgeOS Native — Core 3D CAD Math, Raycasting, Snapping & Orbital Camera.

use glam::{Mat4, Vec2, Vec3, Vec4};

pub const MM_TO_M: f32 = 0.001;
pub const M_TO_MM: f32 = 1000.0;

/// The 6 local faces of an axis-aligned solid (used for SketchUp-style Push/Pull).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum FaceAxis {
    PosX,
    NegX,
    PosY,
    NegY,
    PosZ,
    NegZ,
}

impl FaceAxis {
    pub fn normal(self) -> Vec3 {
        match self {
            FaceAxis::PosX => Vec3::X,
            FaceAxis::NegX => Vec3::NEG_X,
            FaceAxis::PosY => Vec3::Y,
            FaceAxis::NegY => Vec3::NEG_Y,
            FaceAxis::PosZ => Vec3::Z,
            FaceAxis::NegZ => Vec3::NEG_Z,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            FaceAxis::PosX => "+X (Direita)",
            FaceAxis::NegX => "-X (Esquerda)",
            FaceAxis::PosY => "+Y (Topo)",
            FaceAxis::NegY => "-Y (Base)",
            FaceAxis::PosZ => "+Z (Frente)",
            FaceAxis::NegZ => "-Z (Fundo)",
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct Ray3 {
    pub origin: Vec3,
    pub direction: Vec3,
}

impl Ray3 {
    pub fn new(origin: Vec3, direction: Vec3) -> Self {
        Self {
            origin,
            direction: direction.normalize_or_zero(),
        }
    }

    pub fn at(&self, t: f32) -> Vec3 {
        self.origin + self.direction * t
    }

    /// Intersects the ray with a horizontal ground plane `y = plane_y`.
    pub fn intersect_plane_y(&self, plane_y: f32) -> Option<Vec3> {
        if self.direction.y.abs() < 1e-6 {
            return None;
        }
        let t = (plane_y - self.origin.y) / self.direction.y;
        if t < 0.0 {
            return None;
        }
        Some(self.at(t))
    }
}

#[derive(Debug, Clone, Copy)]
pub struct Aabb3 {
    pub min: Vec3,
    pub max: Vec3,
}

impl Aabb3 {
    pub fn from_center_size(center: Vec3, size: Vec3) -> Self {
        let half = size * 0.5;
        Self {
            min: center - half,
            max: center + half,
        }
    }

    pub fn center(&self) -> Vec3 {
        (self.min + self.max) * 0.5
    }

    pub fn size(&self) -> Vec3 {
        self.max - self.min
    }

    pub fn union(&self, other: &Aabb3) -> Aabb3 {
        Aabb3 {
            min: self.min.min(other.min),
            max: self.max.max(other.max),
        }
    }

    /// Slab intersection returning `(distance_t, hit_face_axis)`.
    pub fn intersect_ray(&self, ray: &Ray3) -> Option<(f32, FaceAxis)> {
        let inv = Vec3::new(
            if ray.direction.x.abs() > 1e-8 { 1.0 / ray.direction.x } else { f32::INFINITY },
            if ray.direction.y.abs() > 1e-8 { 1.0 / ray.direction.y } else { f32::INFINITY },
            if ray.direction.z.abs() > 1e-8 { 1.0 / ray.direction.z } else { f32::INFINITY },
        );

        let t1 = (self.min - ray.origin) * inv;
        let t2 = (self.max - ray.origin) * inv;

        let tmin_v = t1.min(t2);
        let tmax_v = t1.max(t2);

        let t_enter = tmin_v.x.max(tmin_v.y).max(tmin_v.z);
        let t_exit = tmax_v.x.min(tmax_v.y).min(tmax_v.z);

        if t_exit < 0.0 || t_enter > t_exit {
            return None;
        }

        let t_hit = if t_enter >= 0.0 { t_enter } else { t_exit };
        let face = if (t_enter - tmin_v.x).abs() < 1e-4 {
            if ray.direction.x > 0.0 { FaceAxis::NegX } else { FaceAxis::PosX }
        } else if (t_enter - tmin_v.y).abs() < 1e-4 {
            if ray.direction.y > 0.0 { FaceAxis::NegY } else { FaceAxis::PosY }
        } else if ray.direction.z > 0.0 {
            FaceAxis::NegZ
        } else {
            FaceAxis::PosZ
        };

        Some((t_hit, face))
    }
}

/// Snaps a value in millimeters to the nearest grid increment.
pub fn snap_mm(value_mm: f32, grid_mm: f32) -> f32 {
    if grid_mm <= 0.0 {
        return value_mm;
    }
    (value_mm / grid_mm).round() * grid_mm
}

/// Smooth CAD orbital camera in meters (right-handed Y-up, wgpu 0..1 depth).
#[derive(Debug, Clone, Copy)]
pub struct OrbitalCamera {
    pub target: Vec3,
    pub yaw: f32,
    pub pitch: f32,
    pub distance: f32,
    pub fov_y_rad: f32,
}

impl Default for OrbitalCamera {
    fn default() -> Self {
        Self {
            target: Vec3::new(0.0, 1.4, 0.0),
            yaw: 0.68,
            pitch: 0.42,
            distance: 14.5,
            fov_y_rad: 40.0_f32.to_radians(),
        }
    }
}

impl OrbitalCamera {
    pub fn eye(&self) -> Vec3 {
        let cos_p = self.pitch.cos();
        let offset = Vec3::new(
            self.distance * cos_p * self.yaw.sin(),
            self.distance * self.pitch.sin(),
            self.distance * cos_p * self.yaw.cos(),
        );
        self.target + offset
    }

    pub fn view_matrix(&self) -> Mat4 {
        Mat4::look_at_rh(self.eye(), self.target, Vec3::Y)
    }

    pub fn proj_matrix(&self, aspect: f32) -> Mat4 {
        Mat4::perspective_rh(self.fov_y_rad, aspect.max(0.1), 0.05, 250.0)
    }

    pub fn view_proj(&self, aspect: f32) -> Mat4 {
        self.proj_matrix(aspect) * self.view_matrix()
    }

    pub fn orbit(&mut self, delta_x: f32, delta_y: f32) {
        self.yaw -= delta_x * 0.007;
        self.pitch = (self.pitch + delta_y * 0.007).clamp(-1.45, 1.48);
    }

    pub fn pan(&mut self, delta_x: f32, delta_y: f32) {
        let forward = (self.target - self.eye()).normalize_or_zero();
        let right = forward.cross(Vec3::Y).normalize_or_zero();
        let up = right.cross(forward).normalize_or_zero();
        let speed = self.distance * 0.0014;
        self.target -= right * (delta_x * speed);
        self.target += up * (delta_y * speed);
    }

    pub fn zoom(&mut self, scroll_delta: f32) {
        let factor = (1.0 - scroll_delta * 0.0015).clamp(0.75, 1.35);
        self.distance = (self.distance * factor).clamp(1.2, 120.0);
    }

    /// Automatically frames a world-space bounding box (in meters) so 100% of the model is visible.
    pub fn fit_bounds(&mut self, bounds_m: Aabb3) {
        self.target = bounds_m.center();
        let radius = (bounds_m.size().length() * 0.5).max(1.5);
        self.distance = (radius / (self.fov_y_rad * 0.5).sin()) * 1.18;
    }

    /// Unprojects a normalized screen coordinate `ndc` (`-1..1`, Y up) into a world-space ray (meters).
    pub fn screen_to_ray(&self, pixel_pos: Vec2, viewport_size: Vec2) -> Ray3 {
        let aspect = (viewport_size.x / viewport_size.y.max(1.0)).max(0.1);
        let ndc_x = (pixel_pos.x / viewport_size.x.max(1.0)) * 2.0 - 1.0;
        let ndc_y = 1.0 - (pixel_pos.y / viewport_size.y.max(1.0)) * 2.0;

        let inv_vp = self.view_proj(aspect).inverse();
        let near_clip = inv_vp * Vec4::new(ndc_x, ndc_y, 0.0, 1.0);
        let far_clip = inv_vp * Vec4::new(ndc_x, ndc_y, 1.0, 1.0);

        let near_world = near_clip.truncate() / near_clip.w;
        let far_world = far_clip.truncate() / far_clip.w;

        Ray3::new(near_world, far_world - near_world)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ray_hits_front_face_of_aabb() {
        let aabb = Aabb3::from_center_size(Vec3::ZERO, Vec3::splat(2.0));
        let ray = Ray3::new(Vec3::new(0.0, 0.0, 5.0), Vec3::NEG_Z);
        let hit = aabb.intersect_ray(&ray).expect("ray should hit box");
        assert!((hit.0 - 4.0).abs() < 1e-4);
        assert_eq!(hit.1, FaceAxis::PosZ);
    }

    #[test]
    fn orbital_camera_fits_large_house_without_clipping() {
        let mut cam = OrbitalCamera::default();
        let house = Aabb3::from_center_size(Vec3::new(0.0, 3.0, 0.0), Vec3::new(12.0, 6.0, 8.0));
        cam.fit_bounds(house);
        assert!(cam.distance > 14.0);
        assert!((cam.target.y - 3.0).abs() < 1e-4);
    }

    #[test]
    fn snap_mm_rounds_to_grid() {
        assert_eq!(snap_mm(123.0, 50.0), 100.0);
        assert_eq!(snap_mm(126.0, 50.0), 150.0);
    }
}
