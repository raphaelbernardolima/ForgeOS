//! ForgeOS Studio Desktop v0.3.0 — Native Rust + wgpu (DX12/Vulkan) + egui CAD & ArchViz Studio.
//! - Hardware 32-bit Depth + 4x MSAA + 2048x2048 PCF Soft Shadows + Day/Sunset/Night + 4x 2700K Point Lights
//! - Split 2D Floorplan + Live 3D View (Sweet Home 3D workflow)
//! - Grouped Catalog Assemblies, Magnetic Corner Snap, Orthogonal Lock (Shift), VCB Exact Length Input
//! - Automatic Door/Window Wall Cutouts, Colored `.GLB` Importer, `.forge.json` Save/Open, 1080p GPU PNG Export

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Arc;

use eframe::egui;
use egui_wgpu::{Callback, CallbackResources, CallbackTrait, ScreenDescriptor};
use forge_kernel::{CadScene, CadSolid, CatalogItem, MaterialPreset, ShapeKind, SolidId};
use forge_math::{
    snap_mm, snap_point_to_corners_and_axes, solid_base_corners_mm, FaceAxis, OrbitalCamera,
    M_TO_MM,
};
use forge_render::{
    build_scene_geometry, render_snapshot_rgba, CadGpuRenderer, LightingMood, TessellatedScene,
};
use glam::{Vec2, Vec3};

const MSAA_SAMPLES: u16 = 4;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ActiveTool {
    Select,
    Move,
    PushPull,
    DrawWall,
    DrawSlab,
    CreateBox,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum RightTab {
    Properties,
    Catalog,
    Outliner,
}

struct ViewportRenderCallback {
    camera: OrbitalCamera,
    aspect: f32,
    mood: LightingMood,
    sun_elevation_deg: f32,
    sun_azimuth_deg: f32,
    scene_center_m: Vec3,
    scene_radius_m: f32,
    geom: Arc<TessellatedScene>,
}

impl CallbackTrait for ViewportRenderCallback {
    fn prepare(
        &self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        _screen_descriptor: &ScreenDescriptor,
        egui_encoder: &mut wgpu::CommandEncoder,
        resources: &mut CallbackResources,
    ) -> Vec<wgpu::CommandBuffer> {
        if let Some(renderer) = resources.get_mut::<CadGpuRenderer>() {
            renderer.prepare(
                device,
                queue,
                egui_encoder,
                &self.camera,
                self.aspect,
                self.mood,
                self.sun_elevation_deg,
                self.sun_azimuth_deg,
                self.scene_center_m,
                self.scene_radius_m,
                &self.geom,
            );
        }
        Vec::new()
    }

    fn paint(
        &self,
        _info: egui::PaintCallbackInfo,
        render_pass: &mut wgpu::RenderPass<'static>,
        resources: &CallbackResources,
    ) {
        if let Some(renderer) = resources.get::<CadGpuRenderer>() {
            renderer.paint(render_pass);
        }
    }
}

struct ForgeStudioApp {
    scene: CadScene,
    camera: OrbitalCamera,
    gpu_device: Option<Arc<wgpu::Device>>,
    gpu_queue: Option<Arc<wgpu::Queue>>,
    tool: ActiveTool,
    right_tab: RightTab,
    mood: LightingMood,
    split_2d_view: bool,
    plan_2d_pan_mm: Vec2,
    plan_2d_zoom: f32, // pixels per meter
    active_material: MaterialPreset,
    wall_height_mm: f32,
    wall_thickness_mm: f32,
    sun_elevation_deg: f32,
    sun_azimuth_deg: f32,
    hovered_face: Option<(SolidId, FaceAxis)>,
    push_pull_drag: Option<(SolidId, FaceAxis)>,
    move_drag_last_mm: Option<Vec3>,
    draw_anchor_mm: Option<Vec3>,
    hover_ground_mm: Option<Vec3>,
    snapped_to_corner: bool,
    vcb_input: String,
    status_hint: String,
}

impl ForgeStudioApp {
    fn new(cc: &eframe::CreationContext<'_>) -> Self {
        let mut gpu_device = None;
        let mut gpu_queue = None;

        if let Some(render_state) = &cc.wgpu_render_state {
            let gpu_renderer = CadGpuRenderer::new(
                &render_state.device,
                render_state.target_format,
                MSAA_SAMPLES as u32,
            );
            render_state
                .renderer
                .write()
                .callback_resources
                .insert(gpu_renderer);
            gpu_device = Some(render_state.device.clone());
            gpu_queue = Some(render_state.queue.clone());
        }

        let mut visuals = egui::Visuals::light();
        visuals.selection.bg_fill = egui::Color32::from_rgb(15, 61, 62);
        visuals.selection.stroke = egui::Stroke::new(1.0, egui::Color32::WHITE);
        visuals.window_rounding = egui::Rounding::same(10.0);
        cc.egui_ctx.set_visuals(visuals);

        let scene = CadScene::new_architectural_pavilion();
        let mut camera = OrbitalCamera::default();
        camera.set_preset_iso(scene.bounds_meters());

        Self {
            scene,
            camera,
            gpu_device,
            gpu_queue,
            tool: ActiveTool::Select,
            right_tab: RightTab::Properties,
            mood: LightingMood::Day,
            split_2d_view: false,
            plan_2d_pan_mm: Vec2::ZERO,
            plan_2d_zoom: 28.0,
            active_material: MaterialPreset::PlasterWhite,
            wall_height_mm: 2800.0,
            wall_thickness_mm: 180.0,
            sun_elevation_deg: 44.0,
            sun_azimuth_deg: 38.0,
            hovered_face: None,
            push_pull_drag: None,
            move_drag_last_mm: None,
            draw_anchor_mm: None,
            hover_ground_mm: None,
            snapped_to_corner: false,
            vcb_input: String::new(),
            status_hint: "Direito: Orbitar · W: Parede (+Shift trava 90°) · M: Mover Grupo · P: Empurrar/Puxar · Planta 2D+3D no topo".to_string(),
        }
    }

    fn set_tool(&mut self, next: ActiveTool) {
        self.tool = next;
        self.draw_anchor_mm = None;
        self.push_pull_drag = None;
        self.move_drag_last_mm = None;
    }

    fn export_photo_png(&mut self) {
        let (Some(device), Some(queue)) = (&self.gpu_device, &self.gpu_queue) else {
            self.status_hint = "GPU indisponível para exportar foto.".to_string();
            return;
        };
        let Some(path) = rfd::FileDialog::new()
            .set_file_name("forgeos-render-1080p.png")
            .add_filter("Imagem PNG", &["png"])
            .save_file()
        else {
            return;
        };

        let width = 1920u32;
        let height = 1080u32;
        let geom = build_scene_geometry(&self.scene, self.camera.eye(), None, None);
        let bounds = self.scene.bounds_meters();

        match render_snapshot_rgba(
            device,
            queue,
            width,
            height,
            &self.camera,
            self.mood,
            self.sun_elevation_deg,
            self.sun_azimuth_deg,
            bounds.center(),
            (bounds.size().length() * 0.55).max(10.0),
            &geom,
        ) {
            Ok(rgba) => {
                let save_res = (|| -> Result<(), String> {
                    let file = std::fs::File::create(&path).map_err(|e| e.to_string())?;
                    let w = std::io::BufWriter::new(file);
                    let mut encoder = png::Encoder::new(w, width, height);
                    encoder.set_color(png::ColorType::Rgba);
                    encoder.set_depth(png::BitDepth::Eight);
                    let mut writer = encoder.write_header().map_err(|e| e.to_string())?;
                    writer.write_image_data(&rgba).map_err(|e| e.to_string())?;
                    Ok(())
                })();
                match save_res {
                    Ok(()) => {
                        self.status_hint = format!("Foto 1920x1080 salva em {}", path.display());
                    }
                    Err(e) => {
                        self.status_hint = format!("Erro ao gravar PNG: {e}");
                    }
                }
            }
            Err(e) => {
                self.status_hint = format!("Falha no render GPU: {e}");
            }
        }
    }

    fn open_project_dialog(&mut self) {
        if let Some(path) = rfd::FileDialog::new()
            .add_filter("Projeto ForgeOS", &["json"])
            .pick_file()
        {
            match std::fs::read_to_string(&path).and_then(|s| {
                CadScene::from_json(&s)
                    .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))
            }) {
                Ok(loaded) => {
                    self.scene = loaded;
                    self.camera.set_preset_iso(self.scene.bounds_meters());
                    self.status_hint = format!("Projeto aberto: {}", path.display());
                }
                Err(err) => {
                    self.status_hint = format!("Erro ao abrir projeto: {err}");
                }
            }
        }
    }

    fn save_project_dialog(&mut self) {
        if let Some(path) = rfd::FileDialog::new()
            .set_file_name("projeto.forge.json")
            .add_filter("Projeto ForgeOS", &["json"])
            .save_file()
        {
            match self
                .scene
                .to_json()
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))
                .and_then(|json| std::fs::write(&path, json))
            {
                Ok(()) => {
                    self.status_hint = format!("Projeto salvo em {}", path.display());
                }
                Err(err) => {
                    self.status_hint = format!("Erro ao salvar: {err}");
                }
            }
        }
    }

    fn import_glb_dialog(&mut self) {
        if let Some(path) = rfd::FileDialog::new()
            .add_filter("Modelo 3D glTF/GLB", &["glb", "gltf"])
            .pick_file()
        {
            let file_label = path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Modelo 3D")
                .to_string();
            match std::fs::read(&path) {
                Ok(bytes) => {
                    let target = Vec3::new(
                        snap_mm(self.camera.target.x * M_TO_MM, 50.0),
                        0.0,
                        snap_mm(self.camera.target.z * M_TO_MM, 50.0),
                    );
                    match self.scene.import_glb_bytes(
                        &file_label,
                        &bytes,
                        target,
                        1800.0,
                        self.active_material,
                    ) {
                        Ok(_) => {
                            self.status_hint =
                                format!("Modelo 3D '{}' importado com cores reais!", file_label);
                        }
                        Err(e) => {
                            self.status_hint = e;
                        }
                    }
                }
                Err(e) => {
                    self.status_hint = format!("Falha ao ler arquivo: {e}");
                }
            }
        }
    }

    fn submit_vcb(&mut self) {
        let cleaned = self.vcb_input.trim().replace(',', ".");
        let Ok(meters) = cleaned.parse::<f32>() else {
            self.vcb_input.clear();
            return;
        };
        let target_mm = (meters * 1000.0).clamp(100.0, 40000.0);
        if self.tool == ActiveTool::DrawWall {
            if let (Some(a), Some(b)) = (self.draw_anchor_mm, self.hover_ground_mm) {
                let dir = Vec3::new(b.x - a.x, 0.0, b.z - a.z).normalize_or_zero();
                let dir = if dir.length_squared() < 0.01 { Vec3::X } else { dir };
                let end = a + dir * target_mm;
                if self
                    .scene
                    .add_wall_between(
                        a,
                        end,
                        self.wall_height_mm,
                        self.wall_thickness_mm,
                        self.active_material,
                    )
                    .is_some()
                {
                    self.draw_anchor_mm = Some(end);
                    self.status_hint = format!("Parede exata criada: {:.2} m", meters);
                }
            }
        } else if let Some(sel_id) = self.scene.selected {
            if self.scene.solids.contains_key(sel_id) {
                self.scene.push_undo();
                if let Some(s) = self.scene.solids.get_mut(sel_id) {
                    s.size_mm.x = target_mm;
                    self.status_hint = format!("Largura ajustada para {:.2} m", meters);
                }
            }
        }
        self.vcb_input.clear();
    }

    fn build_live_ghost(&self) -> Option<CadSolid> {
        let a = self.draw_anchor_mm?;
        let b = self.hover_ground_mm?;
        match self.tool {
            ActiveTool::DrawWall => {
                let delta = Vec3::new(b.x - a.x, 0.0, b.z - a.z);
                let len = delta.length();
                if len < 60.0 {
                    return None;
                }
                let yaw = (-delta.z).atan2(delta.x);
                let mut g = CadSolid::with_shape(
                    "Preview Parede",
                    Vec3::new((a.x + b.x) * 0.5, a.y + self.wall_height_mm * 0.5, (a.z + b.z) * 0.5),
                    Vec3::new(len, self.wall_height_mm, self.wall_thickness_mm),
                    yaw,
                    ShapeKind::Box,
                    self.active_material,
                );
                g.color[3] = 0.48;
                Some(g)
            }
            ActiveTool::DrawSlab => {
                let w = (b.x - a.x).abs();
                let d = (b.z - a.z).abs();
                if w < 60.0 || d < 60.0 {
                    return None;
                }
                let mut g = CadSolid::new_box(
                    "Preview Laje",
                    Vec3::new((a.x + b.x) * 0.5, a.y + 100.0, (a.z + b.z) * 0.5),
                    Vec3::new(w, 200.0, d),
                    self.active_material,
                );
                g.color[3] = 0.48;
                Some(g)
            }
            _ => None,
        }
    }

    fn draw_floorplan_2d(&mut self, ui: &mut egui::Ui) {
        ui.horizontal(|ui| {
            ui.strong("Planta Baixa 2D");
            ui.label(
                egui::RichText::new("Scroll: Zoom · Direito: Pan · W: Parede · M: Mover")
                    .size(10.0)
                    .color(egui::Color32::GRAY),
            );
        });
        ui.separator();

        let (rect, response) =
            ui.allocate_exact_size(ui.available_size(), egui::Sense::click_and_drag());
        let painter = ui.painter_at(rect);
        painter.rect_filled(rect, 4.0, egui::Color32::from_rgb(248, 250, 252));

        // 2D Pan & Zoom
        if response.dragged_by(egui::PointerButton::Secondary)
            || response.dragged_by(egui::PointerButton::Middle)
        {
            let d = response.drag_delta();
            let mm_per_px = 1000.0 / self.plan_2d_zoom.max(4.0);
            self.plan_2d_pan_mm.x -= d.x * mm_per_px;
            self.plan_2d_pan_mm.y -= d.y * mm_per_px;
        }
        if response.hovered() {
            let scroll = ui.input(|i| i.raw_scroll_delta.y);
            if scroll.abs() > 0.01 {
                self.plan_2d_zoom = (self.plan_2d_zoom * (1.0 + scroll * 0.0015)).clamp(8.0, 120.0);
            }
        }

        let center_px = rect.center();
        let px_per_mm = self.plan_2d_zoom / 1000.0;
        let pan = self.plan_2d_pan_mm;

        let world_to_screen = |wx_mm: f32, wz_mm: f32| -> egui::Pos2 {
            egui::pos2(
                center_px.x + (wx_mm - pan.x) * px_per_mm,
                center_px.y + (wz_mm - pan.y) * px_per_mm,
            )
        };
        let screen_to_world = |pos: egui::Pos2| -> Vec3 {
            Vec3::new(
                pan.x + (pos.x - center_px.x) / px_per_mm,
                0.0,
                pan.y + (pos.y - center_px.y) / px_per_mm,
            )
        };

        // 1m architectural grid
        for i in -20..=20 {
            let m = i as f32 * 1000.0;
            let stroke = if i == 0 {
                egui::Stroke::new(1.2, egui::Color32::from_rgb(148, 163, 184))
            } else if i % 5 == 0 {
                egui::Stroke::new(0.8, egui::Color32::from_rgb(203, 213, 225))
            } else {
                egui::Stroke::new(0.5, egui::Color32::from_rgb(226, 232, 240))
            };
            painter.line_segment(
                [world_to_screen(m, -20000.0), world_to_screen(m, 20000.0)],
                stroke,
            );
            painter.line_segment(
                [world_to_screen(-20000.0, m), world_to_screen(20000.0, m)],
                stroke,
            );
        }

        let selected_group = self.scene.selected_group_ids();

        // Draw every solid top-down footprint + automatic meter labels on walls
        for (id, solid) in &self.scene.solids {
            // Skip very thin ground grass layer so it doesn't obscure furniture
            if solid.material == MaterialPreset::Grass && solid.size_mm.y < 100.0 {
                continue;
            }
            let corners = solid_base_corners_mm(solid.center_mm, solid.size_mm, solid.yaw_rad);
            let pts: Vec<egui::Pos2> = corners
                .iter()
                .map(|c| world_to_screen(c.x, c.z))
                .collect();

            let is_sel = selected_group.contains(&id);
            let r = (solid.color[0] * 255.0) as u8;
            let g = (solid.color[1] * 255.0) as u8;
            let b = (solid.color[2] * 255.0) as u8;
            let fill = egui::Color32::from_rgba_unmultiplied(r, g, b, if solid.size_mm.y < 400.0 { 70 } else { 185 });
            let stroke = if is_sel {
                egui::Stroke::new(2.2, egui::Color32::from_rgb(15, 61, 62))
            } else {
                egui::Stroke::new(1.0, egui::Color32::from_rgb(51, 65, 85))
            };
            painter.add(egui::Shape::convex_polygon(pts, fill, stroke));

            // Show length dimension label on wall-like solids
            if solid.size_mm.y >= 1800.0 && solid.size_mm.x >= 800.0 && solid.size_mm.z <= 450.0 {
                let mid = world_to_screen(solid.center_mm.x, solid.center_mm.z);
                painter.text(
                    mid,
                    egui::Align2::CENTER_CENTER,
                    format!("{:.2}m", solid.size_mm.x * 0.001),
                    egui::FontId::monospace(10.0),
                    egui::Color32::from_rgb(15, 23, 42),
                );
            }
        }

        // Interactive 2D hover, click, wall drawing, and group dragging
        if let Some(pointer) = response.hover_pos() {
            let raw_mm = screen_to_world(pointer);
            let corners = self.scene.all_snap_corners_mm();
            let ortho = ui.input(|i| i.modifiers.shift);
            let (snapped_mm, hit_corner) = snap_point_to_corners_and_axes(
                raw_mm,
                &corners,
                self.draw_anchor_mm,
                ortho,
                50.0,
                260.0,
            );
            self.hover_ground_mm = Some(snapped_mm);
            self.snapped_to_corner = hit_corner;

            // Draw magnetic corner indicator dot in 2D
            if hit_corner {
                painter.circle_filled(
                    world_to_screen(snapped_mm.x, snapped_mm.z),
                    5.5,
                    egui::Color32::from_rgb(16, 185, 129),
                );
            }

            if self.tool == ActiveTool::DrawWall {
                if let Some(a) = self.draw_anchor_mm {
                    let pa = world_to_screen(a.x, a.z);
                    let pb = world_to_screen(snapped_mm.x, snapped_mm.z);
                    painter.line_segment(
                        [pa, pb],
                        egui::Stroke::new(3.0, egui::Color32::from_rgb(15, 61, 62)),
                    );
                    let len_m = (snapped_mm - a).length() * 0.001;
                    painter.text(
                        egui::pos2((pa.x + pb.x) * 0.5, (pa.y + pb.y) * 0.5 - 12.0),
                        egui::Align2::CENTER_CENTER,
                        format!("{:.2} m", len_m),
                        egui::FontId::monospace(11.0),
                        egui::Color32::from_rgb(15, 61, 62),
                    );
                }
                if response.clicked_by(egui::PointerButton::Primary) {
                    if let Some(a) = self.draw_anchor_mm {
                        if self
                            .scene
                            .add_wall_between(
                                a,
                                snapped_mm,
                                self.wall_height_mm,
                                self.wall_thickness_mm,
                                self.active_material,
                            )
                            .is_some()
                        {
                            self.draw_anchor_mm = Some(snapped_mm);
                        }
                    } else {
                        self.draw_anchor_mm = Some(snapped_mm);
                    }
                }
            } else {
                // Click to select closest solid in 2D
                if response.clicked_by(egui::PointerButton::Primary)
                    || response.drag_started_by(egui::PointerButton::Primary)
                {
                    let mut picked = None;
                    let mut best_d = 900.0_f32;
                    for (id, s) in &self.scene.solids {
                        if s.material == MaterialPreset::Grass && s.size_mm.y < 100.0 {
                            continue;
                        }
                        let d = Vec2::new(s.center_mm.x - raw_mm.x, s.center_mm.z - raw_mm.z).length();
                        let reach = (s.size_mm.x.max(s.size_mm.z) * 0.55).max(300.0);
                        if d < reach && d < best_d {
                            best_d = d;
                            picked = Some(id);
                        }
                    }
                    if let Some(pid) = picked {
                        self.scene.selected = Some(pid);
                        if response.drag_started_by(egui::PointerButton::Primary) {
                            self.scene.push_undo();
                            self.move_drag_last_mm = Some(snapped_mm);
                        }
                    }
                }

                if response.dragged_by(egui::PointerButton::Primary) {
                    if let Some(last) = self.move_drag_last_mm {
                        let delta = Vec3::new(snapped_mm.x - last.x, 0.0, snapped_mm.z - last.z);
                        if delta.length_squared() > 1.0 {
                            self.scene.move_selected_delta(delta);
                            self.move_drag_last_mm = Some(snapped_mm);
                        }
                    }
                } else {
                    self.move_drag_last_mm = None;
                }
            }
        }
    }

    fn handle_shortcuts(&mut self, ctx: &egui::Context) {
        if ctx.wants_keyboard_input() {
            return;
        }
        ctx.input(|i| {
            if i.key_pressed(egui::Key::Escape) {
                if self.draw_anchor_mm.is_some() {
                    self.draw_anchor_mm = None;
                    self.status_hint = "Desenho cancelado (Esc)".to_string();
                } else {
                    self.set_tool(ActiveTool::Select);
                }
            }
            if i.modifiers.ctrl && i.key_pressed(egui::Key::Z) && self.scene.undo() {
                self.status_hint = "Desfeito (Ctrl+Z)".to_string();
            }
            if i.modifiers.ctrl && i.key_pressed(egui::Key::Y) && self.scene.redo() {
                self.status_hint = "Refeito (Ctrl+Y)".to_string();
            }
            if i.modifiers.ctrl
                && i.key_pressed(egui::Key::D)
                && self.scene.duplicate_selected().is_some()
            {
                self.status_hint = "Grupo / Peça duplicada (Ctrl+D)".to_string();
            }
            if (i.key_pressed(egui::Key::Delete) || i.key_pressed(egui::Key::Backspace))
                && self.scene.delete_selected()
            {
                self.status_hint = "Removido".to_string();
            }
            if i.key_pressed(egui::Key::V) {
                self.set_tool(ActiveTool::Select);
            }
            if i.key_pressed(egui::Key::M) {
                self.set_tool(ActiveTool::Move);
            }
            if i.key_pressed(egui::Key::P) {
                self.set_tool(ActiveTool::PushPull);
            }
            if i.key_pressed(egui::Key::W) {
                self.set_tool(ActiveTool::DrawWall);
            }
            if i.key_pressed(egui::Key::R) {
                self.set_tool(ActiveTool::DrawSlab);
            }
            if i.key_pressed(egui::Key::B) {
                self.set_tool(ActiveTool::CreateBox);
            }
            if i.key_pressed(egui::Key::F) {
                self.camera.fit_bounds(self.scene.bounds_meters());
                self.status_hint = "Câmera enquadrada 100% (F)".to_string();
            }
        });
    }
}

impl eframe::App for ForgeStudioApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        self.handle_shortcuts(ctx);

        // 1. Clean Top Header Bar
        egui::TopBottomPanel::top("forge_topbar")
            .exact_height(46.0)
            .show(ctx, |ui| {
                ui.horizontal_centered(|ui| {
                    ui.strong(
                        egui::RichText::new("ForgeOS Studio")
                            .size(15.5)
                            .color(egui::Color32::from_rgb(15, 61, 62)),
                    );
                    ui.label(
                        egui::RichText::new("v0.3 Native")
                            .size(10.5)
                            .color(egui::Color32::from_gray(110)),
                    );
                    ui.separator();

                    egui::ComboBox::from_id_salt("preset_scene")
                        .selected_text("Projetos")
                        .show_ui(ui, |ui| {
                            if ui.button("Mansão Contemporânea (2 Pav. + Piscina)").clicked() {
                                self.scene = CadScene::new_architectural_pavilion();
                                self.camera.set_preset_iso(self.scene.bounds_meters());
                                ui.close_menu();
                            }
                            if ui.button("Casa Térrea (Telhado 2 Águas + Varanda)").clicked() {
                                self.scene = CadScene::new_gable_cottage();
                                self.camera.set_preset_iso(self.scene.bounds_meters());
                                ui.close_menu();
                            }
                            if ui.button("Terreno Livre (Do Zero)").clicked() {
                                self.scene = CadScene::new_empty();
                                self.camera.set_preset_iso(self.scene.bounds_meters());
                                ui.close_menu();
                            }
                        });

                    if ui.button("Abrir").clicked() {
                        self.open_project_dialog();
                    }
                    if ui.button("Salvar").clicked() {
                        self.save_project_dialog();
                    }
                    if ui.button("Importar .GLB").clicked() {
                        self.import_glb_dialog();
                    }
                    if ui.button("Foto PNG").on_hover_text("Salvar render 1920x1080 sem interface").clicked() {
                        self.export_photo_png();
                    }

                    ui.separator();
                    if ui
                        .selectable_label(self.split_2d_view, "Planta 2D+3D")
                        .clicked()
                    {
                        self.split_2d_view = !self.split_2d_view;
                    }
                    if ui
                        .button(format!("Luz: {}", self.mood.label()))
                        .on_hover_text("Alternar Dia / Pôr do Sol / Noite (com luzes internas 2700K)")
                        .clicked()
                    {
                        self.mood = self.mood.next();
                    }

                    ui.separator();
                    let bounds = self.scene.bounds_meters();
                    if ui.button("Iso").clicked() {
                        self.camera.set_preset_iso(bounds);
                    }
                    if ui.button("Frente").clicked() {
                        self.camera.set_preset_front(bounds);
                    }
                    if ui.button("Topo").clicked() {
                        self.camera.set_preset_top(bounds);
                    }
                    if ui.button("Lateral").clicked() {
                        self.camera.set_preset_right(bounds);
                    }

                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.add(
                            egui::Slider::new(&mut self.sun_azimuth_deg, -180.0..=180.0)
                                .text("Sol °")
                                .max_decimals(0),
                        );
                    });
                });
            });

        // 2. Clean Left Tool Rail
        egui::SidePanel::left("forge_tools")
            .resizable(false)
            .exact_width(152.0)
            .show(ctx, |ui| {
                ui.add_space(8.0);
                ui.label(egui::RichText::new("MODELAR").size(10.0).strong().color(egui::Color32::GRAY));
                ui.add_space(4.0);

                for (t, label) in [
                    (ActiveTool::Select, "Selecionar (V)"),
                    (ActiveTool::Move, "Mover Grupo (M)"),
                    (ActiveTool::PushPull, "Empurrar/Puxar (P)"),
                    (ActiveTool::DrawWall, "Desenhar Parede (W)"),
                    (ActiveTool::DrawSlab, "Desenhar Piso (R)"),
                    (ActiveTool::CreateBox, "Colar Bloco (B)"),
                ] {
                    if ui.selectable_label(self.tool == t, label).clicked() {
                        self.set_tool(t);
                    }
                }

                if self.tool == ActiveTool::DrawWall {
                    ui.add_space(8.0);
                    ui.separator();
                    ui.label(egui::RichText::new("PAREDE").size(10.0).strong().color(egui::Color32::GRAY));
                    ui.horizontal(|ui| {
                        ui.label("Alt.:");
                        ui.add(egui::DragValue::new(&mut self.wall_height_mm).speed(50.0).range(400.0..=9000.0).suffix(" mm"));
                    });
                    ui.horizontal(|ui| {
                        ui.label("Esp.:");
                        ui.add(egui::DragValue::new(&mut self.wall_thickness_mm).speed(10.0).range(60.0..=800.0).suffix(" mm"));
                    });
                }

                if matches!(self.tool, ActiveTool::DrawWall | ActiveTool::DrawSlab | ActiveTool::CreateBox) {
                    ui.add_space(8.0);
                    ui.separator();
                    ui.label(egui::RichText::new("MATERIAL").size(10.0).strong().color(egui::Color32::GRAY));
                    for preset in MaterialPreset::ALL {
                        if ui
                            .selectable_label(self.active_material == preset, preset.label())
                            .clicked()
                        {
                            self.active_material = preset;
                        }
                    }
                }

                ui.add_space(10.0);
                ui.separator();
                if ui.button("↩ Desfazer (Ctrl+Z)").clicked() {
                    self.scene.undo();
                }
                if ui.button("Duplicar (Ctrl+D)").clicked() {
                    self.scene.duplicate_selected();
                }
                if ui.button("Excluir (Delete)").clicked() {
                    self.scene.delete_selected();
                }
            });

        // Optional Split 2D Floorplan Panel (Sweet Home 3D workflow!)
        if self.split_2d_view {
            egui::SidePanel::left("forge_plan_2d")
                .resizable(true)
                .default_width(420.0)
                .min_width(280.0)
                .show(ctx, |ui| {
                    self.draw_floorplan_2d(ui);
                });
        }

        // 3. Clean Right Inspector (Design | Catálogo | Peças)
        egui::SidePanel::right("forge_inspector")
            .resizable(true)
            .default_width(264.0)
            .min_width(230.0)
            .show(ctx, |ui| {
                ui.add_space(6.0);
                ui.horizontal(|ui| {
                    ui.selectable_value(&mut self.right_tab, RightTab::Properties, "Design");
                    ui.selectable_value(&mut self.right_tab, RightTab::Catalog, "Catálogo");
                    ui.selectable_value(
                        &mut self.right_tab,
                        RightTab::Outliner,
                        format!("Peças ({})", self.scene.solids.len()),
                    );
                });
                ui.separator();

                match self.right_tab {
                    RightTab::Properties => {
                        let group_ids = self.scene.selected_group_ids();
                        if let Some(sel_id) = self.scene.selected {
                            let is_grouped = group_ids.len() > 1;
                            let is_cutter = self
                                .scene
                                .solids
                                .get(sel_id)
                                .map(|s| s.is_opening_cutter)
                                .unwrap_or(false);

                            if is_grouped {
                                ui.horizontal(|ui| {
                                    ui.label(
                                        egui::RichText::new(format!("Grupo ({} peças)", group_ids.len()))
                                            .strong()
                                            .color(egui::Color32::from_rgb(15, 61, 62)),
                                    );
                                    if ui.button("Girar +90°").clicked() {
                                        self.scene.rotate_selected_group(std::f32::consts::FRAC_PI_2);
                                    }
                                    if ui.button("Desagrupar").clicked() {
                                        self.scene.ungroup_selected();
                                    }
                                });
                                ui.add_space(4.0);
                            }

                            if is_cutter {
                                if ui
                                    .add_sized(
                                        [ui.available_width(), 30.0],
                                        egui::Button::new("Recortar Vão na Parede"),
                                    )
                                    .clicked()
                                {
                                    if self.scene.cut_opening_with_selected() {
                                        self.status_hint = "Vão aberto automaticamente na parede!".to_string();
                                    } else {
                                        self.status_hint =
                                            "Encoste a porta/janela numa parede antes de recortar.".to_string();
                                    }
                                }
                                ui.add_space(6.0);
                            }

                            if let Some(solid) = self.scene.solids.get_mut(sel_id) {
                                ui.label(egui::RichText::new("Nome").size(11.0).strong());
                                ui.text_edit_singleline(&mut solid.name);

                                ui.add_space(6.0);
                                ui.label(egui::RichText::new("Tamanho (mm)").size(11.0).strong());
                                ui.horizontal(|ui| {
                                    ui.label("L");
                                    ui.add(egui::DragValue::new(&mut solid.size_mm.x).speed(25.0).range(20.0..=50000.0));
                                    ui.label("H");
                                    ui.add(egui::DragValue::new(&mut solid.size_mm.y).speed(25.0).range(20.0..=50000.0));
                                    ui.label("P");
                                    ui.add(egui::DragValue::new(&mut solid.size_mm.z).speed(25.0).range(20.0..=50000.0));
                                });

                                ui.add_space(6.0);
                                egui::CollapsingHeader::new("Posição & Giro")
                                    .default_open(false)
                                    .show(ui, |ui| {
                                        ui.horizontal(|ui| {
                                            ui.label("X");
                                            ui.add(egui::DragValue::new(&mut solid.center_mm.x).speed(25.0));
                                            ui.label("Y");
                                            ui.add(egui::DragValue::new(&mut solid.center_mm.y).speed(25.0));
                                            ui.label("Z");
                                            ui.add(egui::DragValue::new(&mut solid.center_mm.z).speed(25.0));
                                        });
                                        let mut deg = solid.yaw_rad.to_degrees();
                                        ui.horizontal(|ui| {
                                            ui.label("Giro (°):");
                                            if ui.add(egui::DragValue::new(&mut deg).speed(5.0)).changed() {
                                                solid.yaw_rad = deg.to_radians();
                                            }
                                        });
                                    });

                                ui.add_space(8.0);
                                ui.label(egui::RichText::new("Material PBR").size(11.0).strong());
                                for preset in MaterialPreset::ALL {
                                    if ui
                                        .selectable_label(solid.material == preset, preset.label())
                                        .clicked()
                                    {
                                        solid.apply_material(preset);
                                    }
                                }
                            }
                        } else {
                            ui.add_space(12.0);
                            ui.label(
                                egui::RichText::new(
                                    "Clique em qualquer peça (ou grupo) no 3D ou na Planta 2D para editar, ou use a aba 'Catálogo'.",
                                )
                                .size(12.0)
                                .color(egui::Color32::GRAY),
                            );
                        }
                    }
                    RightTab::Catalog => {
                        ui.label(
                            egui::RichText::new("Móveis e esquadrias entram agrupados:")
                                .size(11.0)
                                .color(egui::Color32::GRAY),
                        );
                        ui.add_space(6.0);
                        for item in CatalogItem::ALL {
                            if ui
                                .add_sized([ui.available_width(), 30.0], egui::Button::new(item.label()))
                                .clicked()
                            {
                                let pos = Vec3::new(
                                    snap_mm(self.camera.target.x * M_TO_MM, 100.0),
                                    0.0,
                                    snap_mm(self.camera.target.z * M_TO_MM, 100.0),
                                );
                                self.scene.spawn_catalog(item, pos);
                                self.status_hint = format!(
                                    "Inserido: {} (agrupado — use M para mover inteiro)",
                                    item.label()
                                );
                            }
                            ui.add_space(3.0);
                        }
                        ui.add_space(10.0);
                        ui.separator();
                        if ui
                            .add_sized(
                                [ui.available_width(), 32.0],
                                egui::Button::new("Importar Modelo 3D (.GLB / .GLTF)"),
                            )
                            .clicked()
                        {
                            self.import_glb_dialog();
                        }
                    }
                    RightTab::Outliner => {
                        if ui.button("Limpar Cena Inteira").clicked() {
                            self.scene.push_undo();
                            self.scene.solids.clear();
                            self.scene.selected = None;
                        }
                        ui.add_space(4.0);
                        egui::ScrollArea::vertical().show(ui, |ui| {
                            let items: Vec<(SolidId, String)> = self
                                .scene
                                .solids
                                .iter()
                                .map(|(id, s)| (id, s.name.clone()))
                                .collect();
                            for (id, name) in items {
                                if ui
                                    .selectable_label(self.scene.selected == Some(id), name)
                                    .clicked()
                                {
                                    self.scene.selected = Some(id);
                                }
                            }
                        });
                    }
                }
            });

        // 4. Status Footer + SketchUp VCB (Exact Length Input in meters!)
        egui::TopBottomPanel::bottom("forge_status")
            .exact_height(30.0)
            .show(ctx, |ui| {
                ui.horizontal_centered(|ui| {
                    if self.snapped_to_corner {
                        ui.label(
                            egui::RichText::new("● Ímã Canto")
                                .size(11.0)
                                .strong()
                                .color(egui::Color32::from_rgb(16, 185, 129)),
                        );
                    }
                    ui.label(
                        egui::RichText::new(&self.status_hint)
                            .size(11.0)
                            .color(egui::Color32::from_gray(85)),
                    );
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        let resp = ui.add(
                            egui::TextEdit::singleline(&mut self.vcb_input)
                                .desired_width(68.0)
                                .hint_text("ex: 4.5m"),
                        );
                        if resp.lost_focus() && ui.input(|i| i.key_pressed(egui::Key::Enter)) {
                            self.submit_vcb();
                        }
                        ui.label(egui::RichText::new("Medida (m):").size(11.0).strong());
                    });
                });
            });

        // 5. Native 3D wgpu Viewport
        egui::CentralPanel::default()
            .frame(egui::Frame::none())
            .show(ctx, |ui| {
                let (rect, response) =
                    ui.allocate_exact_size(ui.available_size(), egui::Sense::click_and_drag());
                let viewport_size = Vec2::new(rect.width().max(1.0), rect.height().max(1.0));

                if response.dragged_by(egui::PointerButton::Secondary)
                    || response.dragged_by(egui::PointerButton::Middle)
                {
                    let delta = response.drag_delta();
                    if ui.input(|i| i.modifiers.shift) {
                        self.camera.pan(delta.x, delta.y);
                    } else {
                        self.camera.orbit(delta.x, delta.y);
                    }
                }
                if response.hovered() {
                    let scroll = ui.input(|i| i.raw_scroll_delta.y);
                    if scroll.abs() > 0.01 {
                        self.camera.zoom(scroll);
                    }
                }

                self.hovered_face = None;
                if let Some(pointer_pos) = response.hover_pos() {
                    let local = pointer_pos - rect.min;
                    let ray = self
                        .camera
                        .screen_to_ray(Vec2::new(local.x, local.y), viewport_size);
                    let ortho = ui.input(|i| i.modifiers.shift);
                    let corners = self.scene.all_snap_corners_mm();

                    let ground_pt = ray.intersect_plane_y(0.0).map(|gm| {
                        let raw = Vec3::new(gm.x * M_TO_MM, 0.0, gm.z * M_TO_MM);
                        snap_point_to_corners_and_axes(
                            raw,
                            &corners,
                            self.draw_anchor_mm,
                            ortho,
                            50.0,
                            240.0,
                        )
                    });
                    if let Some((gpt, hit_c)) = ground_pt {
                        self.hover_ground_mm = Some(gpt);
                        self.snapped_to_corner = hit_c;
                    }

                    if matches!(self.tool, ActiveTool::DrawWall | ActiveTool::DrawSlab) {
                        if let Some((gpt, _)) = ground_pt {
                            if let Some(anchor) = self.draw_anchor_mm {
                                let len_m = (gpt - anchor).length() * 0.001;
                                self.status_hint = format!(
                                    "Comprimento: {:.2} m · Clique para confirmar ou digite em 'Medida (m)' · Esc encerra",
                                    len_m
                                );
                            }
                            if response.clicked_by(egui::PointerButton::Primary) {
                                if let Some(anchor) = self.draw_anchor_mm {
                                    if self.tool == ActiveTool::DrawWall {
                                        if self
                                            .scene
                                            .add_wall_between(
                                                anchor,
                                                gpt,
                                                self.wall_height_mm,
                                                self.wall_thickness_mm,
                                                self.active_material,
                                            )
                                            .is_some()
                                        {
                                            self.draw_anchor_mm = Some(gpt);
                                        }
                                    } else if self
                                        .scene
                                        .add_slab_between(anchor, gpt, 200.0, self.active_material)
                                        .is_some()
                                    {
                                        self.draw_anchor_mm = None;
                                    }
                                } else {
                                    self.draw_anchor_mm = Some(gpt);
                                }
                            }
                        }
                    } else if let Some(hit) = self.scene.raycast(&ray) {
                        self.hovered_face = Some((hit.id, hit.face));
                        if response.clicked_by(egui::PointerButton::Primary) {
                            match self.tool {
                                ActiveTool::Select | ActiveTool::Move | ActiveTool::PushPull => {
                                    self.scene.selected = Some(hit.id);
                                    if let Some(s) = self.scene.solids.get(hit.id) {
                                        self.status_hint = format!(
                                            "Selecionado: {} ({:.0}×{:.0}×{:.0} mm)",
                                            s.name, s.size_mm.x, s.size_mm.y, s.size_mm.z
                                        );
                                    }
                                }
                                ActiveTool::CreateBox => {
                                    let size = Vec3::new(1000.0, 1000.0, 1000.0);
                                    let rot_yaw = self
                                        .scene
                                        .solids
                                        .get(hit.id)
                                        .map(|s| s.yaw_rad)
                                        .unwrap_or(0.0);
                                    let n = hit.face.world_normal(rot_yaw);
                                    let center = Vec3::new(
                                        snap_mm(hit.hit_point_mm.x + n.x * 500.0, 50.0),
                                        snap_mm((hit.hit_point_mm.y + n.y * 500.0).max(500.0), 50.0),
                                        snap_mm(hit.hit_point_mm.z + n.z * 500.0, 50.0),
                                    );
                                    self.scene.add_solid(CadSolid::new_box(
                                        format!("Bloco #{}", self.scene.solids.len() + 1),
                                        center,
                                        size,
                                        self.active_material,
                                    ));
                                }
                                _ => {}
                            }
                        }

                        if self.tool == ActiveTool::PushPull
                            && response.drag_started_by(egui::PointerButton::Primary)
                        {
                            self.scene.push_undo();
                            self.scene.selected = Some(hit.id);
                            self.push_pull_drag = Some((hit.id, hit.face));
                        } else if self.tool == ActiveTool::Move
                            && response.drag_started_by(egui::PointerButton::Primary)
                        {
                            self.scene.push_undo();
                            self.scene.selected = Some(hit.id);
                            self.move_drag_last_mm = self.hover_ground_mm;
                        }
                    } else if response.clicked_by(egui::PointerButton::Primary) {
                        if self.tool == ActiveTool::CreateBox {
                            if let Some((gpt, _)) = ground_pt {
                                self.scene.add_solid(CadSolid::new_box(
                                    format!("Bloco #{}", self.scene.solids.len() + 1),
                                    Vec3::new(gpt.x, 500.0, gpt.z),
                                    Vec3::new(1000.0, 1000.0, 1000.0),
                                    self.active_material,
                                ));
                            }
                        } else if self.tool == ActiveTool::Select {
                            self.scene.selected = None;
                        }
                    }
                }

                // Active Face Push/Pull Dragging
                if let Some((drag_id, drag_face)) = self.push_pull_drag {
                    if response.dragged_by(egui::PointerButton::Primary) {
                        let d = response.drag_delta();
                        let delta_mm = (-d.y + d.x * 0.45) * 12.0;
                        self.scene.push_pull_face(drag_id, drag_face, delta_mm);
                        if let Some(s) = self.scene.solids.get(drag_id) {
                            self.status_hint = format!(
                                "Push/Pull {} → {:.0} × {:.0} × {:.0} mm",
                                drag_face.label(),
                                s.size_mm.x,
                                s.size_mm.y,
                                s.size_mm.z
                            );
                        }
                    } else {
                        self.push_pull_drag = None;
                    }
                }

                // Active Grouped Move Dragging in 3D (Horizontal XZ or Alt = Vertical Y)
                if let Some(last_mm) = self.move_drag_last_mm {
                    if response.dragged_by(egui::PointerButton::Primary) {
                        if ui.input(|i| i.modifiers.alt) {
                            let dy = -response.drag_delta().y * 10.0;
                            self.scene.move_selected_delta(Vec3::new(0.0, dy, 0.0));
                        } else if let Some(gpt) = self.hover_ground_mm {
                            let delta = Vec3::new(gpt.x - last_mm.x, 0.0, gpt.z - last_mm.z);
                            if delta.length_squared() > 1.0 {
                                self.scene.move_selected_delta(delta);
                                self.move_drag_last_mm = Some(gpt);
                            }
                        }
                    } else {
                        self.move_drag_last_mm = None;
                    }
                }

                let ghost = self.build_live_ghost();
                let geom = build_scene_geometry(
                    &self.scene,
                    self.camera.eye(),
                    if self.tool == ActiveTool::PushPull {
                        self.hovered_face
                    } else {
                        None
                    },
                    ghost.as_ref(),
                );
                let bounds = self.scene.bounds_meters();
                let callback = Callback::new_paint_callback(
                    rect,
                    ViewportRenderCallback {
                        camera: self.camera,
                        aspect: viewport_size.x / viewport_size.y,
                        mood: self.mood,
                        sun_elevation_deg: self.sun_elevation_deg,
                        sun_azimuth_deg: self.sun_azimuth_deg,
                        scene_center_m: bounds.center(),
                        scene_radius_m: (bounds.size().length() * 0.55).max(10.0),
                        geom: Arc::new(geom),
                    },
                );
                ui.painter().add(callback);
            });
    }
}

fn main() -> eframe::Result<()> {
    env_logger::init();
    let options = eframe::NativeOptions {
        renderer: eframe::Renderer::Wgpu,
        depth_buffer: 32,
        multisampling: MSAA_SAMPLES,
        viewport: egui::ViewportBuilder::default()
            .with_title("ForgeOS Studio v0.3 — Native 3D CAD & ArchViz (Rust + wgpu)")
            .with_inner_size([1420.0, 880.0])
            .with_min_inner_size([1024.0, 640.0]),
        ..Default::default()
    };

    eframe::run_native(
        "ForgeOS Studio",
        options,
        Box::new(|cc| Ok(Box::new(ForgeStudioApp::new(cc)))),
    )
}
